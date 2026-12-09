-- ════════════════════════════════════════════════════════════════
--  Morena — retour au vrai village après les tests, d'après la sauvegarde téléchargée
--  À coller dans Supabase > SQL Editor > New query > Run.
--
--  1. Ouvrez le fichier de sauvegarde (morena-an….json) avec le Bloc-notes, copiez TOUT son contenu.
--  2. Collez-le à la place de la ligne COLLER_ICI ci-dessous (entre les deux $sauvegarde$).
--  3. Run.
--
--  • Remet le village (bâtiments, emplacements, chantiers, stocks, date, artisans, armée…)
--    et les règles du MJ tels qu'ils étaient au moment de la sauvegarde.
--  • Efface du journal toutes les lignes écrites depuis « Début du test… » : les lignes d'avant
--    le test n'ont jamais été effacées, le journal redevient donc complet.
--  • Les membres ne changent pas.
--  Si COLLER_ICI est encore là, le script s'arrête sur une erreur sans rien modifier.
-- ════════════════════════════════════════════════════════════════
with
fichier as (
  select $sauvegarde$
COLLER_ICI
$sauvegarde$::jsonb as j
),
maj as (
  update public.village v set
    etat = f.j->'village'->'etat',
    regles = f.j->'village'->'regles'
  from fichier f
  where v.id = 1
    and jsonb_typeof(f.j->'village'->'etat') = 'object'
    and jsonb_typeof(f.j->'village'->'regles') = 'object'
  returning v.etat
),
debut as (
  select min(created_at) as t from public.journal, fichier f
  where texte like 'Début du test%' and created_at > (f.j->>'exporte_le')::timestamptz
),
efface as (
  delete from public.journal
  where created_at >= (select t from debut) and exists (select 1 from maj)
  returning 1
)
insert into public.journal (jour, type, texte, user_id)
select (maj.etat->>'jour')::int, 'mj',
  'Fin du test : retour au vrai village, d''après la sauvegarde du '
  || to_char((f.j->>'exporte_le')::timestamptz at time zone 'Europe/Paris', 'DD/MM/YYYY à HH24"h"MI') || '.',
  null
from maj, fichier f;
