/* ============================================================
   ORVIA · orvia-ai/handler — Serverteil KI Stufe 1 (STATUS: VORBEREITET, nicht ausgeliefert)
   Reihenfolge, jede Stufe bricht ab: Notschalter → Sitzung → Konto aktiv und Rolle frei → Eingabe → Einwilligung →
   Tageslimit → Anbieter. Erst danach verlaesst Text den Server.
   Der Schluessel kommt nur aus den Function-Secrets. Protokolliert werden Aufgabe, Ergebniscode und Dauer — nie Text,
   E-Mail, Nutzerkennung oder Antwort. Faellt etwas aus, zeigt die App ihren eigenen Text; die Regel-Engine bleibt bindend.
   Reines ESM ohne Imports von aussen: laeuft unter Deno und im Test. deps: { admin, env(name), fetch, log, now }
   ============================================================ */
import { run, AiError, MAX_INPUT } from './core.mjs';

export const CONSENT_VERSION = 'ki-1';
export const DEFAULT_MODEL = 'gpt-6.2-sol';   /* Vorgabe aus der Pruefung vom 17.12.2026; umstellbar ueber ORVIA_AI_MODEL */
const LIMIT = { intake: 20, explain: 10 }, MAX_FACTS = 4000;
const MSG = {
  disabled: 'Die KI ist gerade ausgeschaltet.', no_session: 'Bitte melde dich an.', not_allowed: 'Die KI ist für dein Konto nicht freigeschaltet.',
  consent_required: 'Bitte stimme zuerst der Verarbeitung durch die KI zu.', daily_limit: 'Das Tageslimit ist erreicht. Morgen geht es weiter.',
  bad_input: 'Diese Eingabe kann nicht gelesen werden.', unavailable: 'Die KI ist gerade nicht erreichbar.'
};

export async function handleAi(req, deps) {
  const { admin, env, log = console } = deps, t0 = (deps.now || Date.now)();
  const origin = env('ORVIA_AI_ORIGIN') || 'https://gianthaysen.github.io';
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
  let task = null;
  const out = (status, body) => { try { log.info('[orvia-ai]', JSON.stringify({ task, code: body.ok ? 'ok' : body.code, ms: (deps.now || Date.now)() - t0 })); } catch (_) { /* Protokoll ist nie ein Grund zu scheitern */ } return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } }); };
  const no = (status, code, msg) => out(status, { ok: false, code, message: MSG[msg || code] || MSG.unavailable });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return no(405, 'method_not_allowed', 'bad_input');
  try {
    if (env('ORVIA_AI_ENABLED') !== 'true') return no(503, 'disabled');
    const provider = env('ORVIA_AI_PROVIDER') || 'openai', key = env(provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY');
    if (!admin || !key) return no(500, 'misconfigured', 'unavailable');

    const auth = req.headers.get('Authorization') || '', token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (!token) return no(401, 'no_session');
    const { data: u, error: ue } = await admin.auth.getUser(token), uid = !ue && u && u.user && u.user.id;
    if (!uid) return no(401, 'no_session');

    const { data: p, error: pe } = await admin.from('profiles').select('role,is_active').eq('user_id', uid).maybeSingle();
    const roles = String(env('ORVIA_AI_ROLES') || 'owner').split(',').map(s => s.trim()).filter(Boolean);
    if (pe) return no(503, 'unavailable');
    if (!p || p.is_active !== true || !roles.includes(p.role)) return no(403, 'not_allowed');

    const body = await req.json().catch(() => null); task = body && Object.prototype.hasOwnProperty.call(LIMIT, body.task) ? body.task : null;
    if (!task) return no(400, 'bad_input');
    const input = body.input;
    if (task === 'intake' ? (typeof input !== 'string' || !input.trim() || input.length > MAX_INPUT) : (!input || typeof input !== 'object' || Array.isArray(input) || JSON.stringify(input).length > MAX_FACTS)) return no(400, 'bad_input');

    const { data: c, error: ce } = await admin.from('ai_consents').select('version,revoked_at').eq('user_id', uid).maybeSingle();
    if (ce) return no(503, 'unavailable');
    if (!c || c.revoked_at || c.version !== CONSENT_VERSION) return no(403, 'consent_required');

    const lim = parseInt(env('ORVIA_AI_LIMIT_' + task.toUpperCase()) || '', 10), { data: taken, error: te } = await admin.rpc('orvia_ai_take', { p_user: uid, p_task: task, p_limit: lim >= 0 ? lim : LIMIT[task] });
    if (te) return no(503, 'unavailable');
    if (taken !== true) return no(429, 'daily_limit');

    const r = await run({ task, input, provider, model: env('ORVIA_AI_MODEL') || DEFAULT_MODEL, key, fetch: deps.fetch, timeoutMs: 15000 });
    if (!r.ok) return no(502, r.code, 'unavailable');
    return out(200, { ok: true, task, value: r.value });   /* Rohantwort, Verbrauch und Modellname bleiben auf dem Server */
  } catch (e) {
    return no(e instanceof AiError && e.code === 'timeout' ? 504 : 502, e instanceof AiError ? e.code : 'server_error', 'unavailable');
  }
}
