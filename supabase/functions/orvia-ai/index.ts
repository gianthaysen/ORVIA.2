import { createClient } from "npm:@supabase/supabase-js@2";
import { handleAi } from "./handler.mjs";

/* ORVIA · orvia-ai — duenner Deno-Wrapper. Logik und Pruefungen: handler.mjs, core.mjs (Tests: ai_handler_test, ai_core_test).
   STATUS: VORBEREITET, nicht ausgeliefert. Secrets (nur hier, nie im Client): OPENAI_API_KEY, ORVIA_AI_ENABLED=true.
   Optional: ORVIA_AI_MODEL, ORVIA_AI_ROLES, ORVIA_AI_LIMIT_INTAKE, ORVIA_AI_LIMIT_EXPLAIN, ORVIA_AI_ORIGIN. */
Deno.serve((req: Request) => {
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const admin = url && service ? createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return handleAi(req, { admin, env: (n: string) => Deno.env.get(n), fetch, log: console });
});
