-- ============================================================
-- 0055 · Entscheidungs- und Prognosegedaechtnis (v8-485) — VORBEREITET, nicht eingespielt
-- ------------------------------------------------------------
-- WOFUER. Dauerhafte Grundlage der Selbstueberpruefung: was ORVIA vorhergesagt und empfohlen hat, worauf es sich stuetzte und was danach
-- wirklich passierte. Geschrieben wird vom Client (js/evidence-store.js), gerechnet in js/engine/evidence-core.js.
--   * evidence_states   Eingabezustaende (kompakte Messwerte einer Aktivitaet), Schluessel = Pruefsumme des Inhalts
--   * evidence_entries  Eintraege: decision | forecast | outcome | choice | correction | finding
--   * evidence_resets   Loeschmarken: verhindert, dass ein anderes Geraet geloeschte Eintraege wieder hochlaedt
--
-- UNVERAENDERLICH. Es gibt nur Anfuegen. UPDATE ist fuer jede Rolle gesperrt (Trigger, auch service_role), einzelnes DELETE hat keine Richtlinie.
-- Eine Korrektur ist ein NEUER Eintrag mit Verweis (prev). received_at setzt immer der Server: damit ist belegbar, dass eine Vorhersage vor dem
-- Ergebnis da war. made_at kommt vom Geraet und ist nur so verlaesslich wie dessen Uhr.
-- LOESCHBAR. orvia_evidence_delete(bis) loescht die eigenen Eintraege ganz oder bis zu einem Tag und setzt die Loeschmarke. Die Kontoloeschung
-- (auth.users) nimmt alles mit (on delete cascade).
-- DATENSPARSAM. Keine Namen, Orte, Strecken, Notizen; Groessengrenzen je Zeile. Datenminimierung und Auswahl: evidence-core.compactActivity.
-- Ohne diese Migration laeuft die App unveraendert weiter und sammelt auf dem Geraet.
-- Haengt von keiner anderen neuen Migration ab (nicht von 0051–0054). Idempotent. Rueckweg: migrations_rollback/0055_evidence_log_rollback.sql
-- ============================================================
begin;

create table if not exists public.evidence_states (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id           text not null,
  made_at      timestamptz not null,
  body         jsonb not null,
  received_at  timestamptz not null default now(),
  primary key (user_id, id),
  constraint evs_id_chk check (id ~ '^[0-9a-f]{32}$'),
  constraint evs_size_chk check (octet_length(body::text) <= 131072)
);

create table if not exists public.evidence_entries (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id           text not null,
  kind         text not null,
  key          text not null,
  day          date not null,
  due          date,
  made_at      timestamptz not null,
  build        text not null,
  prev         text,
  body         jsonb not null,
  received_at  timestamptz not null default now(),
  primary key (user_id, id),
  constraint eve_id_chk check (id ~ '^[0-9a-f]{32}$'),
  constraint eve_prev_chk check (prev is null or prev ~ '^[0-9a-f]{32}$'),
  constraint eve_kind_chk check (kind in ('decision', 'forecast', 'outcome', 'choice', 'correction', 'finding')),
  constraint eve_key_chk check (char_length(key) between 1 and 120),
  constraint eve_build_chk check (char_length(build) <= 40),
  constraint eve_size_chk check (octet_length(body::text) <= 32768)
);
create index if not exists eve_pull_idx on public.evidence_entries (user_id, received_at, id);
create index if not exists evs_pull_idx on public.evidence_states (user_id, received_at, id);

create table if not exists public.evidence_resets (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  up_to    timestamptz not null,          -- alles, was bis dahin entstand, ist geloescht
  at       timestamptz not null default now()
);

-- Einfuegen: Serverzeit erzwingen, Geloeschtes nicht wieder annehmen
create or replace function public.orvia_evidence_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.received_at := now();
  new.made_at := least(new.made_at, now());   -- vorgehende Geraeteuhr: nie in der Zukunft
  if exists (select 1 from public.evidence_resets r where r.user_id = new.user_id and new.made_at <= r.up_to) then return null; end if;
  return new;
end $$;
create or replace function public.orvia_evidence_no_update() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'evidence: Eintraege sind unveraenderlich' using errcode = '42501'; end $$;

do $$
declare t text;
begin
  foreach t in array array['evidence_states', 'evidence_entries'] loop
    execute format('drop trigger if exists evidence_insert on public.%I', t);
    execute format('create trigger evidence_insert before insert on public.%I for each row execute function public.orvia_evidence_insert()', t);
    execute format('drop trigger if exists evidence_no_update on public.%I', t);
    execute format('create trigger evidence_no_update before update on public.%I for each row execute function public.orvia_evidence_no_update()', t);
  end loop;
  foreach t in array array['evidence_states', 'evidence_entries', 'evidence_resets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_read', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['evidence_states', 'evidence_entries'] loop
    execute format('drop policy if exists %I on public.%I', t || '_add', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_add', t);
    execute format('grant insert on public.%I to authenticated', t);
  end loop;
end $$;

-- Eigene Eintraege loeschen. p_up_to = null: alles. Gibt die Zahl der geloeschten Eintraege zurueck.
create or replace function public.orvia_evidence_delete(p_up_to timestamptz default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); t timestamptz := least(coalesce(p_up_to, now()), now()); n integer;
begin
  if u is null then raise exception 'evidence: keine Sitzung' using errcode = '42501'; end if;
  insert into public.evidence_resets (user_id, up_to) values (u, t)
    on conflict (user_id) do update set up_to = greatest(public.evidence_resets.up_to, excluded.up_to), at = now();
  delete from public.evidence_entries where user_id = u and (p_up_to is null or made_at <= t);
  get diagnostics n = row_count;
  -- Zustaende nur entfernen, wenn kein verbliebener Eintrag sie braucht
  delete from public.evidence_states s where s.user_id = u and not exists (
    select 1 from public.evidence_entries e where e.user_id = u and e.body -> 'state' -> 'acts' ? s.id);
  return n;
end $$;
revoke all on function public.orvia_evidence_delete(timestamptz) from public, anon;
grant execute on function public.orvia_evidence_delete(timestamptz) to authenticated;
revoke all on function public.orvia_evidence_insert() from public, anon, authenticated;
revoke all on function public.orvia_evidence_no_update() from public, anon, authenticated;

commit;
