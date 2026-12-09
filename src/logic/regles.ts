import { B, BI, RES, RL, CATS, JAUGES, UNIQUES, nomBat, type Batiment, type ResKey, type CatKey, type JaugeKey } from '../data/catalogue'
import {
  PRIX, PRIX_QUALITE, BOISSONS, BOISSONS_CHAI, DE_BOISSON, estBoisson, qualiteDuJet, COMMERCE, METIERS, MILITAIRES, GRADES, NAISSANCE_TOUS, desGisement,
  DORTOIRS, PAR_DORTOIR, REGLES_TABLEUR, EFFETS_TABLEUR, VERSION_TABLEUR, AJOUTS_TABLEUR, RETRAITS_TABLEUR, EFFETS_MAJ,
  PRECIEUX, LOGEMENTS, LOGEMENTS_AP, type Filon,
  type Boisson, type Grade, type Recette, type Religieux,
} from '../data/economie'
import { saisonDe, dateMin, SAISONS, ORDRE_SAISONS, type Saison } from './calendrier'
import { calculerPlan, placesLibres, memePlace, figerPlan, type Place } from './plan'

/** Bâtiment payé dont la construction se termine au passage du cycle `fin`. */
/** place : case du plan où le bâtiment apparaîtra (voir plan.ts) */
export interface Chantier { id: string; fin: number; cout: Partial<Record<ResKey, number>>; gisement?: string; place?: Place }
/** Gisement prospecté ; une Mine construite dessus le fait produire chaque mois. */
export interface Gisement { id: string; res: ResKey; qualite: number; mine: boolean }
export interface Etat {
  /** numéro du cycle en cours : un cycle = un mois (voir calendrier.ts) */
  jour: number
  stocks: Record<string, number>
  bat: Record<string, number>
  ordre: string[]
  /** population civile, artisans compris (null : pas encore renseignée, la main-d'œuvre n'est alors pas vérifiée) */
  villageois: number | null
  /** ancien champ, plus utilisé : la main-d'œuvre se calcule (voir mainOeuvre) */
  mo: number | null
  empl: string[]
  chantiers?: Chantier[]
  artisans?: Record<string, number>
  armee?: Partial<Record<Grade, number>>
  /** moines et nonnes, si le MJ en a noté moins que les dortoirs n'en logent (voir nbReligieux) */
  religieux?: Partial<Record<Religieux, number>>
  gisements?: Gisement[]
  qualites?: Partial<Record<Boisson, number>>
  /** boisson que le chai fait vieillir (voir chaiDe) */
  chai?: Boisson
  /** place choisie pour chaque exemplaire (clé « id:n », voir cleInstance) ; les autres sont placés automatiquement */
  places?: Record<string, Place>
  /** version du plan des places : celles d'une ancienne carte sont oubliées (voir VERSION_PLAN) */
  versionPlan?: number
  /** bonus ou malus de jauges décidés par le MJ (événements) */
  ajustJauges?: Partial<Record<JaugeKey, number>>
  /** villageois partis vivre à l'avant-poste minier (ils restent comptés dans villageois) */
  avantPoste?: number
}
/** pause : saisons pendant lesquelles la règle ne s'applique pas (champs enneigés l'hiver…) ; faces : dé utilisé (100 par défaut) */
export interface Regle { id: string; bat: string; res: ResKey; sens: 1 | -1; mode: 'de' | 'fixe'; n: number | null; faces?: number; pause?: Saison[]; libelle?: string }
/** unit 'palier' : −val si le coût dépasse val, sinon −val/2 (scierie, maçonnerie) */
export interface Effet {
  id: string; bat: string; type: 'cout' | 'note'
  sens: 1 | -1; val: number | null; unit: 'fixe' | '%' | 'palier'; res: ResKey
  cible: string            // 'tous' | 'cat:<cat>' | <id bâtiment>
  note: string
}
/**
 * durees : mois de chantier par bâtiment, quand ils diffèrent de DUREE_CHANTIER
 * prix : prix en PO qui remplacent ceux du tableur (null = pas d'échange)
 * metiers : bâtiment qui demande chaque métier d'artisan ('' = aucun), quand il diffère du tableur
 */
export interface Regles {
  regles: Regle[]; effets: Effet[]; durees?: Record<string, number>
  prix?: Partial<Record<ResKey, number | null>>
  metiers?: Record<string, string>
  /** version du tableur dont viennent les règles (voir completerRegles) */
  versionTableur?: number
}
export interface Village { id: number; etat: Etat; regles: Regles; version: number; updated_at: string; updated_by: string | null }
/** don, probleme, info : événements notés par le MJ, juste pour information */
export type TypeLigne = 'jour' | 'constr' | 'mj' | 'don' | 'probleme' | 'info'
export interface LogEntry { type: TypeLigne; texte: string }

/**
 * Village enregistré avec une version plus ancienne du tableur : on ajoute les règles des nouveaux bâtiments et on
 * retire celles des bâtiments supprimés, sans toucher au reste de ce que le MJ a réglé. (Le résultat est écrit dans la
 * base la prochaine fois que le MJ modifie les règles.)
 */
export function completerRegles(r: Regles): Regles {
  const v = r.versionTableur ?? 1
  if (v >= VERSION_TABLEUR) return r
  const depuis = (t: Record<number, string[]>) => new Set(Object.entries(t).filter(([n]) => Number(n) > v).flatMap(([, ids]) => ids))
  const nouvelles = depuis(AJOUTS_TABLEUR), retirees = depuis(RETRAITS_TABLEUR)
  const gardees = (r.regles || []).filter(x => !retirees.has(x.id))
  const la = new Set(gardees.map(x => x.id))
  const ajout = REGLES_TABLEUR.filter(x => nouvelles.has(x.id) && !la.has(x.id)).map(x => ({ ...x }))
  const maj = depuis(EFFETS_MAJ)
  const effets = (r.effets || []).map(x => maj.has(x.id) ? { ...(EFFETS_TABLEUR.find(y => y.id === x.id) ?? x) } : x)
  return { ...r, regles: [...gardees, ...ajout], effets, versionTableur: VERSION_TABLEUR }
}

export const D100_MOYENNE = 50.5
export const moyenneDe = (faces: number) => (faces + 1) / 2
export const facesDe = (g: Regle) => g.faces || 100
export const lancer = (faces: number) => 1 + Math.floor(Math.random() * faces)

export const cnt = (e: Etat, id: string) => e.bat?.[id] || 0
/** La règle s'applique-t-elle pendant ce cycle ? */
export const actif = (g: Regle, cycle: number) => !g.pause?.includes(saisonDe(cycle))
export const nomRegle = (g: Regle) => g.libelle ?? nomBat(g.bat)

/* ── Nombres : l'or se compte au centième ── */
export const arrondi = (n: number) => Math.round(n * 100) / 100
export const nbTxt = (n: number) => String(arrondi(n)).replace('.', ',')

/* ── Chantiers ── */
export const DUREE_CHANTIER = 1
export const dureeChantier = (r: Regles, id: string) => r.durees?.[id] ?? DUREE_CHANTIER
export const chantiers = (e: Etat) => e.chantiers || []
const enCours = (e: Etat, id: string) => chantiers(e).filter(c => c.id === id).length

/* ── Gisements ── */
export const gisements = (e: Etat) => e.gisements || []
export const estPrecieux = (res: ResKey) => PRECIEUX.includes(res)
export const filonDe = (g: Gisement): Filon | null => estPrecieux(g.res) ? 'precieux' : g.res === 'fer' || g.res === 'charbon' ? g.res : null
/** Gisements sans mine ni chantier de mine ; precieux : seulement ceux de l'avant-poste (true) ou de la vallée (false) */
export const gisementsLibres = (e: Etat, precieux?: boolean) => gisements(e).filter(g => !g.mine && !chantiers(e).some(c => c.gisement === g.id)
  && (precieux == null || estPrecieux(g.res) === precieux))
/** la mine d'un bâtiment : la Mine exploite la vallée, la Mine d'or le gisement précieux de l'avant-poste */
const minePrecieuse = (b: Batiment) => b.req.some(g => g.includes('@precieux'))
export const gisementsPour = (e: Etat, b: Batiment) => gisementsLibres(e, minePrecieuse(b))
/** l'avant-poste est ouvert dès qu'un de ses bâtiments est construit */
export const avantPosteOuvert = (e: Etat) => B.some(b => b.cat === 'avant_poste' && cnt(e, b.id) > 0)
/** filon déjà prospecté (un seul de chaque) */
export const filonTrouve = (e: Etat, f: Filon) => gisements(e).some(g => filonDe(g) === f)

/* ── Plan du village (plan.ts, sur la carte du MJ de carte.ts) ── */
/** 2 : carte du MJ ; 3 : tailles du tableur (un bâtiment peut prendre plusieurs cases) ;
 * les places enregistrées avec une version précédente ne valent plus */
export const VERSION_PLAN = 3
const planAJour = (e: Etat) => e.versionPlan === VERSION_PLAN
export const planDe = (e: Etat) => calculerPlan(normOrdre(e), planAJour(e) ? e.places : {},
  planAJour(e) ? chantiers(e) : chantiers(e).map(c => ({ ...c, place: undefined })), gisements(e))
/** Enregistre la case de chaque bâtiment et chantier ; renvoie ceux qui ont dû changer de case. */
export function figer(e: Etat): string[] {
  if (!planAJour(e)) {
    // première fois sur la carte du MJ : tout le village s'y installe, sans le noter bâtiment par bâtiment
    e.places = {}
    for (const c of chantiers(e)) delete c.place
    e.versionPlan = VERSION_PLAN
    figerPlan(normOrdre(e), e.places, chantiers(e), gisements(e))
    return []
  }
  return figerPlan(normOrdre(e), e.places ||= {}, chantiers(e), gisements(e))
}

/** Paye b et ouvre son chantier ; le bâtiment n'existe qu'une fois le chantier terminé. */
/** repousses reçoit les bâtiments qui ont dû changer de case pour respecter la carte */
export function lancerChantier(e: Etat, r: Regles, b: Batiment, gisement?: string, place?: Place, repousses: string[] = []): Chantier {
  const cout = effCost(e, r, b)
  for (const [k, n] of Object.entries(cout) as [ResKey, number][]) e.stocks[k] = (e.stocks[k] || 0) - n
  const c: Chantier = { id: b.id, fin: e.jour + dureeChantier(r, b.id), cout }
  if (b.req.some(g => g.includes('@gisement') || g.includes('@precieux'))) c.gisement = gisement ?? gisementsPour(e, b)[0]?.id
  // la case est fixée dès le lancement, comme celles de tout le village : plus rien ne bouge ensuite
  repousses.push(...figer(e))
  const avant = planDe(e)
  ;(e.chantiers ||= []).push(c)
  if (place && placesLibres(avant, b.id).some(x => memePlace(place, x))) c.place = place
  else {
    const p = planDe(e).chantiers, x = p[p.length - 1]
    c.place = x?.c ? (x.o ? [x.c[0], x.c[1], 1] : [x.c[0], x.c[1]]) : undefined
  }
  if (!c.place) delete c.place
  repousses.push(...figer(e))
  return c
}
/** Ajoute au village les chantiers arrivés à terme (à appeler après avoir avancé le cycle). */
export function terminerChantiers(e: Etat, tous = false): string[] {
  const finis = chantiers(e).filter(c => tous || c.fin <= e.jour)
  if (!finis.length) return []
  e.chantiers = chantiers(e).filter(c => !finis.includes(c))
  for (const c of finis) {
    e.bat[c.id] = (e.bat[c.id] || 0) + 1
    const g = gisements(e).find(x => x.id === c.gisement)
    if (g) g.mine = true
    e.ordre = normOrdre(e)
    // le nouvel exemplaire est le dernier de l'ordre : il garde la case de son chantier
    if (c.place) (e.places ||= {})[`${c.id}:${e.bat[c.id] - 1}`] = c.place
  }
  return finis.map(c => c.id)
}
/** Bière, vin ou spiritueux : tire la qualité au d20 au premier brasseur, vignoble ou distillerie. Renvoie le texte pour le journal. */
export function tirerQualite(e: Etat, b: Batiment, d20: number): string {
  const k = BOISSONS[b.id]
  if (!k || e.qualites?.[k]) return ''
  const q = qualiteDuJet(d20)
  ;(e.qualites ||= {})[k] = q
  return ` Qualité ${DE_BOISSON[k]} : niveau ${q} (d20 : ${d20}).`
}
/** Boisson que le chai fait vieillir (la bière ou le vin, un seul à la fois), ou null sans chai. */
export function chaiDe(e: Etat): Boisson | null {
  if (!cnt(e, 'chai')) return null
  if (e.chai && BOISSONS_CHAI.includes(e.chai)) return e.chai
  return cnt(e, 'brasseur') || !cnt(e, 'vignoble') ? 'biere' : 'vin'
}
/** Qualité d'une boisson (1 à 4), avec le cran que gagne celle du chai. */
export const qualiteDe = (e: Etat, k: Boisson) => Math.min(4, (e.qualites?.[k] || 1) + (chaiDe(e) === k ? 1 : 0))

/* ── Main-d'œuvre, artisans et armée ── */
export const estDefense = (b: Batiment) => b.cat === 'defense'
export const nbArmee = (e: Etat) => GRADES.reduce((s, g) => s + (e.armee?.[g] || 0), 0)
export const nbArtisans = (e: Etat) => Object.values(e.artisans || {}).reduce((s, n) => s + n, 0)
/* Moines et nonnes : ils comptent dans la population, mais pas dans la main-d'œuvre ni dans la nourriture du village.
 * Ils tiennent le monastère ; les villageois n'y prennent que les postes qui restent. */
export const estMonastere = (b: Batiment) => b.cat === 'monastere'
/** places dans les dortoirs */
export const placesReligieux = (e: Etat, k: Religieux) => cnt(e, DORTOIRS[k]) * PAR_DORTOIR
/** les dortoirs se remplissent dès qu'ils sont construits, sauf si le MJ a noté moins de monde */
export const nbReligieux = (e: Etat, k: Religieux) => Math.min(placesReligieux(e, k), e.religieux?.[k] ?? Infinity)
export const tousReligieux = (e: Etat) => nbReligieux(e, 'moines') + nbReligieux(e, 'nonnes')
export interface MainOeuvre {
  villageois: number; artisans: number; occupes: number; libres: number
  armee: number; occupesArmee: number; libresArmee: number
  religieux: number; libresReligieux: number
}
/** null tant que le MJ n'a pas indiqué le nombre de villageois */
export function mainOeuvre(e: Etat): MainOeuvre | null {
  if (e.villageois == null) return null
  let postes = 0, postesArmee = 0, postesMonastere = 0
  const compter = (id: string, n: number) => {
    const b = BI[id]; if (!b) return
    if (estDefense(b)) postesArmee += b.mo * n
    else if (estMonastere(b)) postesMonastere += b.mo * n
    else postes += b.mo * n
  }
  for (const [id, n] of Object.entries(e.bat || {})) compter(id, n)
  for (const c of chantiers(e)) compter(c.id, 1)
  const artisans = nbArtisans(e), armee = nbArmee(e), religieux = tousReligieux(e)
  const occupes = postes + Math.max(0, postesMonastere - religieux)
  return {
    villageois: e.villageois, artisans, occupes, libres: e.villageois - artisans - occupes,
    armee, occupesArmee: postesArmee, libresArmee: armee - postesArmee,
    religieux, libresReligieux: Math.max(0, religieux - postesMonastere),
  }
}
/** Bras disponibles pour ce bâtiment : militaires pour une défense ; moines, nonnes et villageois pour le monastère. */
export const disponibles = (m: MainOeuvre, b: Batiment) =>
  estDefense(b) ? m.libresArmee : estMonastere(b) ? Math.max(0, m.libres) + m.libresReligieux : m.libres
export function moOk(e: Etat, b: Batiment) {
  const m = mainOeuvre(e)
  return !m || !b.mo || disponibles(m, b) >= b.mo
}
/** Bâtiment → métier d'artisan qu'il demande */
export function metierDe(r: Regles, id: string): string | null {
  for (const [m, d] of Object.entries(METIERS)) if ((r.metiers?.[m] ?? d.bat) === id) return m
  return null
}
export const batDuMetier = (r: Regles, m: string) => r.metiers?.[m] ?? METIERS[m]?.bat ?? ''
/** Artisans de ce métier qui ne travaillent pas encore dans un bâtiment */
export function artisansLibres(e: Etat, r: Regles, m: string) {
  const id = batDuMetier(r, m)
  return (e.artisans?.[m] || 0) - (id ? cnt(e, id) + enCours(e, id) : 0)
}
export function artisanOk(e: Etat, r: Regles, b: Batiment) {
  const m = metierDe(r, b.id)
  return !m || artisansLibres(e, r, m) > 0
}

/* ── Constructibilité ── */
const groupeOk = (e: Etat, g: string[]) => g.some(id => id === '@gisement' ? gisementsLibres(e, false).length > 0
  : id === '@precieux' ? gisementsLibres(e, true).length > 0 : cnt(e, id) > 0)
/** bâtiment unique déjà construit ou en chantier */
export const dejaUnique = (e: Etat, b: Batiment) => UNIQUES.has(b.id) && cnt(e, b.id) + enCours(e, b.id) > 0
export function reqOk(e: Etat, b: Batiment) { return b.req.every(g => groupeOk(e, g)) }
export const reqsDe = (e: Etat, b: Batiment) => b.req.map(g => ({ ok: groupeOk(e, g), txt: g.map(nomBat).join(' ou ') }))
export function emplOk(e: Etat, b: Batiment) {
  if (b.empl === 'T') return true
  const em = e.empl || []
  if (b.empl === 'PE') return em.includes('P') || em.includes('E')
  return em.includes(b.empl)
}

function targetOk(cible: string, b: Batiment) { return !cible || cible === 'tous' || cible === 'cat:' + b.cat || cible === b.id }

/** Coût réel après effets spéciaux des bâtiments construits. */
export function effCost(e: Etat, r: Regles, b: Batiment): Partial<Record<ResKey, number>> {
  if (!b.cost) return {}
  const c: Partial<Record<ResKey, number>> = { ...b.cost }
  for (const ef of r.effets || []) {
    if (ef.type !== 'cout' || !cnt(e, ef.bat) || ef.val == null || !(ef.res in c) || !targetOk(ef.cible, b)) continue
    const cur = c[ef.res] as number
    const v = ef.unit === '%' ? Math.round(cur * (1 + ef.sens * ef.val / 100))
      : ef.unit === 'palier' ? cur + ef.sens * (cur > ef.val ? ef.val : Math.round(ef.val / 2))
      : cur + ef.sens * ef.val
    c[ef.res] = Math.max(0, v)
  }
  for (const k of Object.keys(c) as ResKey[]) if (!c[k]) delete c[k]
  return c
}

export function costOk(e: Etat, r: Regles, b: Batiment) {
  if (!b.cost) return false
  return Object.entries(effCost(e, r, b)).every(([k, v]) => (e.stocks[k] || 0) >= (v as number))
}

export type Statut = 'ok' | 'cost' | 'mo' | 'artisan' | 'req' | 'empl' | 'unique' | 'special'
export function statut(e: Etat, r: Regles, b: Batiment): Statut {
  if (!b.cost) return 'special'
  if (dejaUnique(e, b)) return 'unique'
  if (!emplOk(e, b)) return 'empl'
  if (!reqOk(e, b)) return 'req'
  if (!artisanOk(e, r, b)) return 'artisan'
  if (!moOk(e, b)) return 'mo'
  if (!costOk(e, r, b)) return 'cost'
  return 'ok'
}

/* ── Jauges : chaque exemplaire construit apporte ses points ── */
export function jauges(e: Etat): Record<JaugeKey, { total: number; detail: string[] }> {
  const out = Object.fromEntries((Object.keys(JAUGES) as JaugeKey[]).map(k => [k, { total: 0, detail: [] as string[] }])) as Record<JaugeKey, { total: number; detail: string[] }>
  for (const [id, n] of Object.entries(e.bat || {})) {
    const b = BI[id]; if (!b || !n) continue
    for (const k of Object.keys(out) as JaugeKey[]) if (b.jauges[k]) {
      out[k].total += b.jauges[k] * n
      out[k].detail.push(`${b.nom}${n > 1 ? ' ×' + n : ''} : ${fmt(b.jauges[k] * n)}`)
    }
  }
  for (const k of Object.keys(out) as JaugeKey[]) {
    const a = e.ajustJauges?.[k]
    if (a) { out[k].total += a; out[k].detail.push(`Ajustement du MJ : ${fmt(a)}`) }
  }
  return out
}

/* ── Logement ── */
export interface Logement {
  maisons: { id: string; nom: string; places: number; habitants: number; charbon: number }[]
  /** villageois restés au village, sans place dans une maison */
  sansLogis: number
  village: number; avantPoste: number; placesAvantPoste: number
}
export const placesAvantPoste = (e: Etat) => Object.entries(LOGEMENTS_AP).reduce((s, [id, n]) => s + cnt(e, id) * n, 0)
/** villageois de l'avant-poste (jamais plus que de villageois) */
export const nbAvantPoste = (e: Etat) => Math.max(0, Math.min(e.avantPoste || 0, e.villageois || 0))
/** Les villageois du village remplissent les maisons en pierre, puis en bois, puis la maison commune ; le charbon
 * de l'hiver se compte maison par maison, arrondi au-dessus (une maison en bois de 3 habitants : 2 charbons). */
export function logement(e: Etat): Logement {
  const avantPoste = nbAvantPoste(e)
  let reste = Math.max(0, (e.villageois || 0) - avantPoste)
  const village = reste
  const maisons = LOGEMENTS.map(x => {
    const n = cnt(e, x.id), places = n * x.places, habitants = Math.min(reste, places)
    reste -= habitants
    let charbon = 0
    for (let k = 0, h = habitants; k < n && h > 0; k++, h -= x.places) charbon += Math.ceil(Math.min(h, x.places) / x.parCharbon)
    return { id: x.id, nom: x.nom, places, habitants, charbon }
  })
  return { maisons, sansLogis: reste, village, avantPoste, placesAvantPoste: placesAvantPoste(e) }
}

/* ── Production ── */
export interface GroupeJour { regle: Regle; nb: number }
/** Règles du MJ et règles automatiques (mines sur gisement, entretien de l'armée), sans tenir compte de la saison. */
export function toutesRegles(e: Etat, r: Regles): GroupeJour[] {
  const out: GroupeJour[] = (r.regles || []).map(g => ({ regle: g, nb: cnt(e, g.bat) })).filter(x => x.nb > 0)
  for (const g of gisements(e)) if (g.mine) {
    const faces = desGisement(g.res, g.qualite)
    out.push({ regle: { id: 'gis_' + g.id, bat: 'mine', res: g.res, sens: 1, mode: faces > 1 ? 'de' : 'fixe', n: 1, faces, libelle: `Mine (${RL[g.res].toLowerCase()}, qualité ${g.qualite})` }, nb: 1 })
  }
  let nour = 0, boisson = 0, or = 0
  for (const k of GRADES) { const n = e.armee?.[k] || 0; nour += n * MILITAIRES[k].nourriture; boisson += n * MILITAIRES[k].boisson; or += n * MILITAIRES[k].or }
  const auto = (id: string, res: ResKey, n: number, libelle: string, pause?: Saison[]) => { if (n) out.push({ regle: { id, bat: '', res, sens: -1, mode: 'fixe', n, libelle, ...(pause ? { pause } : {}) }, nb: 1 }) }
  auto('armee_n', 'nourriture', nour, 'Armée (nourriture)')
  auto('armee_b', 'biere', boisson, 'Armée (bière, sinon vin ou spiritueux)')
  auto('armee_o', 'or', or, 'Solde des chevaliers')
  // moines et nonnes mangent ce que fait leur cuisine (leurs repas ne sont pas comptés tant qu'elle n'existe pas)
  if (cnt(e, 'cuisine_mon')) auto('religieux_r', 'repas', tousReligieux(e), 'Moines et nonnes')
  // chauffage des maisons, l'hiver seulement ; les villageois de l'avant-poste, toute l'année
  const l = logement(e), horsHiver: Saison[] = ['printemps', 'ete', 'automne']
  for (const x of l.maisons) auto('chauffage_' + x.id, 'charbon', x.charbon, `Chauffage : ${x.nom.toLowerCase()} (${x.habitants} hab.)`, horsHiver)
  auto('chauffage_dehors', 'charbon', l.sansLogis, `Chauffage : villageois sans logement (${l.sansLogis})`, horsHiver)
  auto('ap_nourriture', 'nourriture', l.avantPoste, `Villageois de l’avant-poste : 1 de plus chacun (${l.avantPoste})`)
  auto('ap_charbon', 'charbon', l.avantPoste, `Villageois de l’avant-poste (${l.avantPoste})`)
  return out
}

/** des : nombre de dés par taille (100 → 2 signifie 2d100) */
export interface Prevision { fixe: number; des: Record<number, number>; undef: boolean; attendu: number }
export const desTxt = (d: Record<number, number>) => Object.entries(d).filter(([, n]) => n).sort((a, b) => Number(b[0]) - Number(a[0])).map(([f, n]) => `${n}d${f}`).join(' + ')
/** Production attendue pendant le cycle `cycle` (par défaut le cycle en cours). */
export function prevision(e: Etat, r: Regles, cycle = e.jour): Record<ResKey, Prevision> {
  const f = Object.fromEntries(RES.map(x => [x.k, { fixe: 0, des: {}, undef: false, attendu: 0 }])) as Record<ResKey, Prevision>
  const moy: Partial<Record<ResKey, number>> = {}
  for (const { regle: g, nb: c } of toutesRegles(e, r)) {
    if (!f[g.res] || !actif(g, cycle)) continue
    if (g.n == null) { f[g.res].undef = true; continue }
    if (g.mode === 'de') {
      const fa = facesDe(g)
      if (g.sens > 0) { f[g.res].des[fa] = (f[g.res].des[fa] || 0) + c * g.n; moy[g.res] = (moy[g.res] || 0) + c * g.n * moyenneDe(fa) }
      else f[g.res].fixe -= Math.round(c * g.n * moyenneDe(fa))
    } else f[g.res].fixe += g.sens * c * g.n
  }
  if (e.villageois) f.nourriture.fixe -= e.villageois
  for (const k of Object.keys(f) as ResKey[]) f[k].attendu = f[k].fixe + (moy[k] || 0)
  return f
}

/** D'où vient la prévision de chaque ressource : une ligne par bâtiment ou par consommation
 * (« Ferme d'élevage : +1d100 », « Auberge : à préciser », « Champs cultivés : +1d100 (à l'arrêt en hiver) »). */
export function detailProduction(e: Etat, r: Regles): Partial<Record<ResKey, string[]>> {
  const out: Partial<Record<ResKey, string[]>> = {}
  for (const { regle: x, nb: c } of toutesRegles(e, r)) {
    const arret = actif(x, e.jour) ? '' : ` (à l’arrêt en ${SAISONS[saisonDe(e.jour)].toLowerCase()})`
    ;(out[x.res] ||= []).push(`${nomRegle(x)}${c > 1 ? ' ×' + c : ''} : ${quantiteTxt(x, c)}${arret}`)
  }
  if (e.villageois) (out.nourriture ||= []).push(`Villageois : −${e.villageois}`)
  return out
}

/** Production attendue pour chaque saison : la base des estimations sur plusieurs mois. */
export function previsionSaisons(e: Etat, r: Regles): Record<Saison, Record<ResKey, Prevision>> {
  // un cycle représentatif de chaque saison : avril, juillet, octobre, janvier
  const rep: Record<Saison, number> = { printemps: 4, ete: 7, automne: 10, hiver: 1 }
  return Object.fromEntries(ORDRE_SAISONS.map(s => [s, prevision(e, r, rep[s])])) as Record<Saison, Record<ResKey, Prevision>>
}

/** Mois d'attente moyens avant de pouvoir payer b, saisons comprises (Infinity si une ressource n'est pas produite). */
export function attente(e: Etat, r: Regles, b: Batiment, fs = previsionSaisons(e, r)): number {
  const cout = Object.entries(effCost(e, r, b)) as [ResKey, number][]
  const manque = cout.map(([k, v]) => [k, v - (e.stocks[k] || 0)] as const).filter(([, m]) => m > 0)
  if (!manque.length) return 0
  if (manque.some(([k]) => ORDRE_SAISONS.every(s => fs[s][k].attendu <= 0))) return Infinity
  const cumul = Object.fromEntries(manque.map(([k]) => [k, 0])) as Record<string, number>
  for (let m = 1; m <= 600; m++) {
    const f = fs[saisonDe(e.jour + m - 1)]
    let ok = true
    for (const [k, besoin] of manque) { cumul[k] += f[k].attendu; if (cumul[k] < besoin) ok = false }
    if (ok) return m
  }
  return Infinity
}

/** Ordre d'apparition des bâtiments sur la carte, cohérent avec les quantités. */
export function normOrdre(e: Etat): string[] {
  const want: Record<string, number> = { ...e.bat }
  const out: string[] = []
  for (const id of e.ordre || []) if (want[id] > 0 && BI[id]) { out.push(id); want[id]-- }
  for (const id of Object.keys(want)) for (let i = 0; i < want[id]; i++) if (BI[id]) out.push(id)
  return out
}

function cibleLabel(c: string) {
  if (!c || c === 'tous') return 'de toutes les constructions'
  if (c.startsWith('cat:')) return `des bâtiments « ${CATS[c.slice(4) as CatKey] ?? c.slice(4)} »`
  return `de « ${BI[c]?.nom ?? c} »`
}
export function decrireEffet(ef: Effet) {
  if (ef.type === 'note') return ef.note || 'Effet à décrire'
  if (ef.val == null) return `Coût en ${RL[ef.res]?.toLowerCase() ?? '?'} modifié (valeur à préciser)`
  const signe = ef.sens < 0 ? '−' : '+'
  if (ef.unit === 'palier') return `${signe}${ef.val} ${RL[ef.res].toLowerCase()} sur le coût ${cibleLabel(ef.cible)} (${signe}${Math.round(ef.val / 2)} si le coût est de ${ef.val} ou moins)` + (ef.note ? ` (${ef.note})` : '')
  return `${signe}${ef.val}${ef.unit === '%' ? ' %' : ''} ${RL[ef.res].toLowerCase()} sur le coût ${cibleLabel(ef.cible)}` + (ef.note ? ` (${ef.note})` : '')
}
export const effetsDe = (r: Regles, id: string) => (r.effets || []).filter(x => x.bat === id)

export const decrirePause = (g: Regle) => g.pause?.length ? `à l'arrêt : ${g.pause.map(s => SAISONS[s].toLowerCase()).join(', ')}` : ''
export const quantiteTxt = (g: Regle, nb = 1) => g.n == null ? 'à préciser'
  : `${g.sens > 0 ? '+' : '−'}${g.mode === 'de' ? `${nb * g.n}d${facesDe(g)}` : nb * g.n}`
export function decrireProduction(r: Regles, id: string): string[] {
  return (r.regles || []).filter(x => x.bat === id).map(x =>
    (x.n == null ? `${RL[x.res]} : à préciser` : `${quantiteTxt(x)} ${RL[x.res].toLowerCase()} / mois`) + (x.pause?.length ? ` (${decrirePause(x)})` : ''))
}

/* ── Passage d'un cycle (un mois) ── */
export function groupesJour(e: Etat, r: Regles): GroupeJour[] {
  return toutesRegles(e, r).filter(x => actif(x.regle, e.jour))
}
/** Règles de bâtiments construits qui ne s'appliquent pas ce mois-ci à cause de la saison. */
export function enPause(e: Etat, r: Regles): Regle[] {
  return (r.regles || []).filter(g => cnt(e, g.bat) > 0 && !actif(g, e.jour))
}
export const libelleChantier = (c: Chantier) => `${BI[c.id]?.nom ?? c.id}, terminé en ${dateMin(c.fin)}`
/** Ce passage de mois amène-t-il des naissances ? (un mois sur deux) */
export const naissanceDue = (e: Etat) => (e.villageois || 0) > 0 && e.jour % NAISSANCE_TOUS === 0
export const naissances = (e: Etat, d10: number) => Math.round((e.villageois || 0) * d10 / 100)
export interface CalculJour {
  delta: Record<ResKey, number>
  lignes: { regle: Regle; v: number | null; detail: string }[]
  ignorees: Regle[]
  pret: boolean
}
/** jets : clé `${regle.id}_${i}` → valeur du dé */
export function calculJour(e: Etat, r: Regles, jets: Record<string, number>): CalculJour {
  const delta = Object.fromEntries(RES.map(x => [x.k, 0])) as Record<ResKey, number>
  const lignes: CalculJour['lignes'] = []
  const ignorees: Regle[] = []
  for (const { regle: g, nb } of groupesJour(e, r)) {
    if (g.n == null) { ignorees.push(g); continue }
    if (g.mode === 'de') {
      const vals: number[] = []
      for (let i = 0; i < nb * g.n; i++) { const v = jets[g.id + '_' + i]; if (v == null) break; vals.push(v) }
      if (vals.length < nb * g.n) { lignes.push({ regle: g, v: null, detail: '' }); continue }
      const v = vals.reduce((a, b) => a + b, 0)
      delta[g.res] += g.sens * v
      lignes.push({ regle: g, v: g.sens * v, detail: `d${facesDe(g)} : ${vals.join(' + ')}` })
    } else {
      const v = nb * g.n
      delta[g.res] += g.sens * v
      lignes.push({ regle: g, v: g.sens * v, detail: '' })
    }
  }
  if (e.villageois) delta.nourriture -= e.villageois
  // l'armée boit du vin quand la bière manque, puis des spiritueux ; s'il n'y a plus rien, le manque reste compté en bière
  if (lignes.some(l => l.regle.id === 'armee_b')) for (const k of ['vin', 'spiritueux'] as const) {
    const manque = -((e.stocks.biere || 0) + delta.biere)
    const n = Math.min(Math.max(0, manque), Math.max(0, (e.stocks[k] || 0) + delta[k]))
    delta.biere += n; delta[k] -= n
  }
  return { delta, lignes, ignorees, pret: lignes.every(l => l.v != null) }
}

/* ── Marché ── */
export function prixDe(e: Etat, r: Regles, k: ResKey): number | null {
  const p = r.prix?.[k]
  if (p !== undefined) return p
  if (estBoisson(k)) return PRIX_QUALITE[k][qualiteDe(e, k) - 1]
  return PRIX[k] ?? null
}
export const commerceOuvert = (e: Etat) => COMMERCE.some(id => cnt(e, id) > 0)
/** n > 0 : achat, n < 0 : vente. Renvoie le texte du journal, ou une erreur. */
export function echanger(e: Etat, r: Regles, k: ResKey, n: number): { ok: true; texte: string } | { ok: false; erreur: string } {
  const p = prixDe(e, r, k)
  if (p == null) return { ok: false, erreur: `${RL[k]} n’a pas de prix.` }
  const total = arrondi(p * Math.abs(n))
  if (n > 0 && (e.stocks.or || 0) < total) return { ok: false, erreur: `Il faut ${nbTxt(total)} PO.` }
  if (n < 0 && (e.stocks[k] || 0) < -n) return { ok: false, erreur: `Il n’y a que ${e.stocks[k] || 0} ${RL[k].toLowerCase()}.` }
  e.stocks[k] = (e.stocks[k] || 0) + n
  e.stocks.or = arrondi((e.stocks.or || 0) - Math.sign(n) * total)
  return { ok: true, texte: `${n > 0 ? 'Achat' : 'Vente'} : ${Math.abs(n)} ${RL[k].toLowerCase()} pour ${nbTxt(total)} PO.` }
}

/* ── Fabrication ── */
export const atelierOk = (e: Etat, x: Recette) => x.bat.some(id => cnt(e, id) > 0)
export function maxFabrication(e: Etat, x: Recette) {
  return Math.min(...(Object.entries(x.entrees) as [ResKey, number][]).map(([k, n]) => Math.floor((e.stocks[k] || 0) / n)))
}
export function fabriquer(e: Etat, x: Recette, n: number): string | false {
  if (n < 1 || !atelierOk(e, x) || maxFabrication(e, x) < n) return false
  for (const [k, q] of Object.entries(x.entrees) as [ResKey, number][]) e.stocks[k] = (e.stocks[k] || 0) - q * n
  for (const [k, q] of Object.entries(x.sorties) as [ResKey, number][]) e.stocks[k] = (e.stocks[k] || 0) + q * n
  const liste = (o: Partial<Record<ResKey, number>>) => (Object.entries(o) as [ResKey, number][]).map(([k, q]) => `${q * n} ${RL[k].toLowerCase()}`).join(', ')
  return `Fabrication : ${liste(x.sorties)} (avec ${liste(x.entrees)}).`
}

/** « Pour respecter la carte : Champs cultivés a changé de place. » */
export const texteRepousses = (ids: string[]) => ids.length ? ` Pour respecter la carte : ${[...new Set(ids)].map(nomBat).join(', ')} ${ids.length > 1 ? 'ont changé' : 'a changé'} de place.` : ''

export const fmt = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + nbTxt(Math.abs(n))
export const res = (k: ResKey) => RL[k].toLowerCase()
export { B, BI, RES, RL }
