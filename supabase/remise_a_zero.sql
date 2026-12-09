-- ════════════════════════════════════════════════════════════════
--  Morena — village remis à zéro, pour tester le jeu depuis le début
--  À coller dans Supabase > SQL Editor > New query > Run.
--
--  ⚠ AVANT : dans l'appli, connecté (pas en mode démo), menu de votre pseudo (en haut à droite) > « Télécharger une sauvegarde ».
--    Gardez le fichier : supabase/retour_vrai_village.sql s'en sert pour revenir au vrai village.
--
--  • Effacés : bâtiments et leurs emplacements, chantiers, artisans, armée, villageois de l'avant-poste, moines et nonnes,
--    qualité des boissons et chai, bonus et malus de jauges.
--  • Départ : janvier de l'an 1, 50 villageois ; stocks : bois 50, pierre 50, nourriture 100, or 50
--    (toutes les autres ressources à 0).
--  • Gardés : les règles et les prix du MJ, les emplacements spéciaux du village, les gisements
--    (sans mine dessus, puisqu'il n'y a plus de bâtiments), les membres et tout le journal.
--  • Le journal reçoit la ligne « Début du test… » : le script de retour efface tout ce qui suit.
-- ════════════════════════════════════════════════════════════════
with
maj as (
  update public.village v set etat =
    (v.etat - 'religieux' - 'qualites' - 'chai' - 'places' - 'ajustJauges')
    || jsonb_build_object(
      'jour', 1,
      'stocks', '{"bois": 50, "pierre": 50, "nourriture": 100, "or": 50}'::jsonb,
      'bat', '{}'::jsonb,
      'ordre', '[]'::jsonb,
      'villageois', 50,
      'mo', null,
      'chantiers', '[]'::jsonb,
      'artisans', '{}'::jsonb,
      'armee', '{}'::jsonb,
      'avantPoste', 0,
      'gisements', coalesce(
        (select jsonb_agg(g || '{"mine": false}'::jsonb) from jsonb_array_elements(coalesce(v.etat->'gisements', '[]'::jsonb)) g),
        '[]'::jsonb)
    )
  where v.id = 1
  returning v.etat
)
insert into public.journal (jour, type, texte, user_id)
select 1, 'mj',
  'Début du test : village remis à zéro (janvier an 1, 50 villageois ; bois 50, pierre 50, nourriture 100, or 50).',
  null
from maj;
