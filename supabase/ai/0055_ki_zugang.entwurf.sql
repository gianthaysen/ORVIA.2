-- ============================================================
-- ENTWURF 0055 · KI-Zugang: Einwilligung und Tageslimit
-- STATUS: ENTWURF, NICHT ANWENDEN. Wandert nach supabase/migrations/, sobald der App-Teil (Einwilligung, Export,
-- Schema-Abgleich) fertig ist. Keine Inhalte: gespeichert werden nur Zustimmung und Anzahl der Aufrufe.
-- ============================================================
begin;
create table if not exists public.ai_consents (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  version    text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default (now() at time zone 'utc')::date,
  task    text not null check (task in ('intake','explain')),
  calls   integer not null default 0 check (calls >= 0),
  primary key (user_id, day, task)
);
alter table public.ai_consents enable row level security;
alter table public.ai_usage    enable row level security;
revoke all on public.ai_consents, public.ai_usage from anon, authenticated;
grant select, insert, update on public.ai_consents to authenticated;
grant select on public.ai_usage to authenticated;
grant all on public.ai_consents, public.ai_usage to service_role;
drop policy if exists ai_consents_own on public.ai_consents;
create policy ai_consents_own on public.ai_consents for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ai_usage_own_read on public.ai_usage;
create policy ai_usage_own_read on public.ai_usage for select to authenticated using (user_id = auth.uid());

-- Zaehlt einen Aufruf und sagt, ob er noch erlaubt ist. Eine Anweisung, damit zwei gleichzeitige Aufrufe das Limit nicht umgehen.
create or replace function public.orvia_ai_take(p_user uuid, p_task text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_user is null or p_limit is null or p_limit <= 0 then return false; end if;
  insert into public.ai_usage as a (user_id, task, calls) values (p_user, p_task, 1)
  on conflict (user_id, day, task) do update set calls = a.calls + 1 where a.calls < p_limit
  returning calls into n;
  return n is not null;
end $$;
revoke all on function public.orvia_ai_take(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.orvia_ai_take(uuid, text, integer) to service_role;
commit;
