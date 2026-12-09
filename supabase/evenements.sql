-- ════════════════════════════════════════════════════════════════
--  Morena — événements du MJ dans le journal (don, problème, information)
--  À coller une fois dans Supabase > SQL Editor > New query > Run.
--  Le journal accepte trois nouveaux types de ligne : « don » (en vert), « probleme » (en rouge)
--  et « info » (en bleu). Rien d'autre ne change ; on peut relancer le script sans risque.
-- ════════════════════════════════════════════════════════════════
alter table public.journal drop constraint if exists journal_type_check;
alter table public.journal add constraint journal_type_check
  check (type in ('jour', 'constr', 'mj', 'don', 'probleme', 'info'));
