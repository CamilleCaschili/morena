-- ════════════════════════════════════════════════════════════════
--  Morena — village remis d'après la liste du MJ (tours 1 à 9)
--  À coller dans Supabase > SQL Editor > New query > Run.
--  • Bâtiments : exactement ceux de la liste. Ceux qui manquent sont ajoutés, ceux qui
--    n'y sont pas sont retirés (avec leur emplacement) ; ceux qui sont déjà là gardent le leur.
--  • Stocks du MJ : Nourriture 299, Métal (fer forgé) 47, Bois 14, Pierre 4, Tissu 14,
--    Charbon 122, Fer (minerai de fer) 64. Les autres ressources (or, pierre taillée, cuir,
--    boissons, équipement…) gardent leur valeur.
--  • Chantiers en cours : annulés. Leur coût n'est remboursé que dans les ressources qui ne sont
--    pas dans les stocks du MJ (l'or, par exemple) : les chiffres du MJ sont déjà les bons.
--  • « milice x20 miliciens » : 20 miliciens. Le brasseur, le tonnelier et le tailleur de pierre
--    ont leur artisan (sans écraser un nombre déjà saisi).
--  Le reste (date, gisements, emplacements choisis, règles…) ne change pas.
--  Le journal note ce qui a été ajouté, retiré, annulé ou remboursé. On peut relancer le script sans risque.
-- ════════════════════════════════════════════════════════════════
with
liste as (
  select
    '{"conseil": 1, "puits": 1, "carriere": 1, "bucherons": 1, "champs": 1, "chasseurs": 1, "mine_fer": 1, "forge": 1, "elevage": 1, "tissage": 1, "entrepot": 1, "maison_pierre": 3, "medecin": 1, "herboristerie": 1, "vignoble": 1, "fosse": 2, "palissade": 2, "scierie": 1, "cimetiere": 1, "maison_bois": 4, "ecole": 1, "theatre": 1, "route": 1, "comptoir": 1, "chapelle": 1, "tonnelier": 1, "apiculteur": 1, "brasseur": 1, "tailleur": 1, "auberge": 1, "carriere_ind": 1}'::jsonb as bat,
    '["conseil", "puits", "carriere", "bucherons", "champs", "chasseurs", "mine_fer", "forge", "elevage", "tissage", "entrepot", "maison_pierre", "maison_pierre", "maison_pierre", "medecin", "herboristerie", "vignoble", "fosse", "fosse", "palissade", "palissade", "scierie", "cimetiere", "maison_bois", "maison_bois", "maison_bois", "maison_bois", "ecole", "theatre", "route", "comptoir", "chapelle", "tonnelier", "apiculteur", "brasseur", "tailleur", "auberge", "carriere_ind"]'::jsonb as ordre,
    -- stocks du MJ (« Métal » = fer forgé, « Fer » = minerai de fer)
    '{"nourriture": 299, "metal": 47, "bois": 14, "pierre": 4, "tissu": 14, "charbon": 122, "fer": 64}'::jsonb as stocks,
    -- noms du catalogue, pour le journal
    '{"puits": "Puits", "conseil": "Maison commune / conseil", "maison_bois": "Maison individuelle en bois", "maison_pierre": "Maison individuelle en pierre", "entrepot": "Entrepôt", "grenier": "Grenier", "cimetiere": "Cimetière / mémorial", "route": "Route pavée reliant les quartiers", "chapelle": "Chapelle / lieu de culte", "ecole": "École / lieu de transmission", "ecuries": "Écuries", "medecin": "Médecin", "etal": "Étal de marché", "auberge": "Auberge", "comptoir": "Comptoir commercial", "banque": "Banque / maison de change", "guilde": "Guilde des artisans", "cordonnier": "Cordonnier", "menuisier": "Menuisier", "teinturier": "Teinturier", "ceinturier": "Maître-ceinturier", "boulangerie": "Boulangerie", "parfumerie": "Parfumerie", "herboristerie": "Herboristerie / apothicaire", "alchimiste": "Atelier d''alchimiste", "forge": "Forge", "charbonniere": "Charbonnière", "moulin": "Moulin", "tannerie": "Tannerie", "tissage": "Atelier de tissage", "maconnerie": "Maçonnerie", "armurerie": "Armurerie", "forge_maitre": "Forge de maître", "marechal": "Maréchal-ferrant", "tonnelier": "Tonnelier", "brasseur": "Brasseur", "scierie": "Scierie", "bucherons": "Camp de bûcherons", "carriere": "Carrière de pierre", "tailleur": "Tailleur de pierre", "verrerie": "Verrerie", "poterie": "Atelier de poterie", "chandelle": "Fabrique de chandelles", "mine": "Mine", "fromagerie": "Fromagerie", "champs": "Champs cultivés", "verger": "Verger", "elevage": "Ferme d''élevage", "horticulteur": "Horticulteur", "apiculteur": "Apiculteur", "vignoble": "Vignoble", "chasseurs": "Cabane de chasseurs / rôdeurs", "cuisines": "Cuisines communes", "boucher": "Boucher-charcutier", "cuisines_chateau": "Cuisines de château", "chapelle_mon": "Chapelle monastique", "dortoir_moines": "Dortoir des moines", "dortoir_nonnes": "Dortoir des nonnes", "scriptorium": "Scriptorium", "cloitre": "Cloître", "abbatiale": "Église abbatiale", "tresorerie": "Trésorerie", "ermitage": "Ermitage", "enclos_mon": "Enclos monastique", "ferme_baies": "Ferme à baies", "ferme_herbes": "Ferme à herbes médicinales", "champ_chou": "Champ de chou", "champ_navet": "Champ de navets", "grange_mon": "Grange monastique", "cuisine_mon": "Cuisine monastique", "refectoire": "Réfectoire", "hospice": "Hospice", "distillerie": "Distillerie", "chai": "Chai", "palissade": "Palissade simple", "muraille": "Muraille en pierre", "tour_guet": "Tour de guet", "caserne": "Caserne / milice", "fosse": "Fossé défensif", "portes": "Portes fortifiées", "bastion": "Bastion fortifié", "place": "Place centrale / fontaine", "taverne": "Taverne", "arene": "Arène / terrain d''entraînement", "theatre": "Théâtre / conteurs itinérants", "bains": "Bains publics", "barbier": "Barbier-chirurgien", "bibliotheque": "Bibliothèque", "silos": "Silos géants", "elevage_ext": "Élevage extensif", "moulin_vent": "Moulin à vent", "orfevrerie": "Orfèvrerie", "bastion_roc": "Bastion rocheux", "carriere_ind": "Carrière industrielle", "grand_marche": "Grand marché couvert", "relais": "Relais de poste", "peage": "Poste de péage", "port": "Port / quai", "chantier_naval": "Chantier naval", "phare": "Phare", "route_com": "Route commerciale officielle", "garnison": "Garnison alliée", "antenne": "Antenne diplomatique", "scierie_ind": "Scierie industrielle", "trappeurs": "Cabane de trappeurs", "sanctuaire": "Sanctuaire druidique", "moulin_eau": "Moulin à eau", "mine_fer": "Mine de fer", "mine_precieuse": "Mine précieuse"}'::jsonb as noms,
    '{"or": "Or (PO)", "nourriture": "Nourriture", "bois": "Bois", "pierre": "Pierre", "pt": "Pierre taillée", "tissu": "Tissu", "charbon": "Charbon", "cuir": "Cuir", "fer": "Minerai de fer", "cuivre": "Minerai de cuivre", "argent": "Minerai d''argent", "minerai_or": "Minerai d''or", "titane": "Titane", "gres": "Grès rouge", "granit": "Granit blanc", "jade": "Jade", "soufre": "Soufre", "diamant": "Diamant", "metal": "Fer forgé", "acier": "Lingot d''acier", "lingot_or": "Lingot d''or", "biere": "Bière", "vin": "Vin", "spiritueux": "Spiritueux", "chou": "Chou", "navet": "Navet", "herbes": "Herbes médicinales", "repas": "Nourriture monastique", "arme_fer": "Arme en fer", "arme_acier": "Arme en acier", "armure_cuir": "Armure en cuir", "armure_fer": "Armure en fer", "armure_acier": "Armure en acier"}'::jsonb as libelles
),
-- état avant le script (toutes les parties de la requête voient celui-ci)
avant as (select etat from public.village where id = 1),
-- les bâtiments déjà là gardent leur rang (donc leur emplacement) ; ceux qui manquent viennent après, dans l'ordre de la liste
ordre_garde as (
  select o.id, o.n
  from avant, jsonb_array_elements_text(coalesce(avant.etat->'ordre', '[]'::jsonb)) with ordinality o(id, n)
),
ordre_rang as (
  select id, n, row_number() over (partition by id order by n) as r from ordre_garde
),
liste_rang as (
  select l.id, l.n, row_number() over (partition by l.id order by l.n) as r
  from liste, jsonb_array_elements_text(liste.ordre) with ordinality l(id, n)
),
nouvel_ordre as (
  select coalesce(jsonb_agg(l.id order by (a.n is null), coalesce(a.n, l.n)), '[]'::jsonb) as ordre
  from liste_rang l left join ordre_rang a on a.id = l.id and a.r = l.r
),
-- chantiers en cours et coût à rembourser, ressource par ressource
annules as (
  select c from avant, jsonb_array_elements(coalesce(avant.etat->'chantiers', '[]'::jsonb)) c
),
rembourse as (
  select x.k, sum(x.v::numeric) as total
  from annules, jsonb_each_text(coalesce(annules.c->'cout', '{}'::jsonb)) x(k, v)
  group by x.k
),
-- remboursement des ressources que le MJ n'a pas chiffrées
rembourse_hors_liste as (
  select r.k, r.total from rembourse r, liste where not (liste.stocks ? r.k) and r.total <> 0
),
stocks as (
  select coalesce(avant.etat->'stocks', '{}'::jsonb) || coalesce((
    select jsonb_object_agg(r.k, coalesce((avant.etat->'stocks'->>r.k)::numeric, 0) + r.total) from rembourse_hors_liste r
  ), '{}'::jsonb) || liste.stocks as s
  from avant, liste
),
-- emplacements choisis (clé « id:n », n-ième exemplaire) : on oublie ceux des exemplaires retirés
places as (
  select case when avant.etat ? 'places' then coalesce((
    select jsonb_object_agg(p.k, p.v)
    from jsonb_each(avant.etat->'places') p(k, v)
    where split_part(p.k, ':', 2) ~ '^[0-9]+$'
      and split_part(p.k, ':', 2)::int < coalesce((liste.bat->>split_part(p.k, ':', 1))::int, 0)
  ), '{}'::jsonb) end as p
  from avant, liste
),
-- différence de bâtiments, pour le journal
cles as (
  select jsonb_object_keys(bat) as k from liste
  union select jsonb_object_keys(coalesce(etat->'bat', '{}'::jsonb)) from avant
),
ecart as (
  select cles.k, coalesce(liste.noms->>cles.k, cles.k) as nom,
         coalesce((liste.bat->>cles.k)::int, 0) - coalesce((avant.etat->'bat'->>cles.k)::int, 0) as d
  from cles, liste, avant
),
maj as (
  update public.village v set etat = v.etat || (jsonb_build_object(
    'bat', liste.bat,
    'ordre', nouvel_ordre.ordre,
    'chantiers', '[]'::jsonb,
    'stocks', stocks.s,
    'places', places.p,
    'armee', coalesce(v.etat->'armee', '{}'::jsonb) || '{"milicien": 20}'::jsonb,
    'artisans', '{"brasseur": 1, "tonnelier": 1, "tailleur": 1}'::jsonb || coalesce(v.etat->'artisans', '{}'::jsonb)
  ) - case when places.p is null then 'places' else '' end)
  from liste, nouvel_ordre, stocks, places
  where v.id = 1
  returning v.etat
)
-- une ligne au journal seulement si quelque chose a changé
insert into public.journal (jour, type, texte, user_id)
select (maj.etat->>'jour')::int, 'mj',
  'Village remis d''après la liste du MJ (tours 1 à 9) : 38 bâtiments, 20 miliciens.'
  || coalesce(' Ajoutés : ' || (select string_agg(nom || case when d > 1 then ' ×' || d else '' end, ', ' order by nom) from ecart where d > 0) || '.', '')
  || coalesce(' Retirés : ' || (select string_agg(nom || case when d < -1 then ' ×' || -d else '' end, ', ' order by nom) from ecart where d < 0) || '.', '')
  || ' Stocks du MJ : nourriture 299, fer forgé 47, bois 14, pierre 4, tissu 14, charbon 122, minerai de fer 64.'
  || coalesce(' Chantiers annulés : ' || (select string_agg(coalesce(liste.noms->>(annules.c->>'id'), annules.c->>'id'), ', ') from annules, liste) || '.', '')
  || coalesce(' Remboursé : ' || (select string_agg(replace(trim_scale(r.total)::text, '.', ',') || ' ' || case when r.k = 'or' then 'PO' else lower(coalesce(liste.libelles->>r.k, r.k)) end, ', ' order by r.k) from rembourse_hors_liste r, liste) || '.', ''),
  null
from maj, avant
where maj.etat is distinct from avant.etat;
