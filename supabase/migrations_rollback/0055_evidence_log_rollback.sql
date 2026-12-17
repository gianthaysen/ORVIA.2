-- ============================================================
-- Rueckweg 0055 · Entscheidungs- und Prognosegedaechtnis
-- ACHTUNG: entfernt die Aufzeichnung auf dem Server unwiderruflich. Sie ist NICHT aus anderen Daten neu berechenbar.
-- Vorher sichern: Profil → Daten → Cloud-Export, oder app/tools/backup.sh. Alle anderen Tabellen bleiben unberuehrt.
-- ============================================================
begin;
drop function if exists public.orvia_evidence_delete(timestamptz);
drop table if exists public.evidence_entries;
drop table if exists public.evidence_states;
drop table if exists public.evidence_resets;
drop function if exists public.orvia_evidence_insert();
drop function if exists public.orvia_evidence_no_update();
commit;
