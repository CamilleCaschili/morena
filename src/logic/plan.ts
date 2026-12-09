/*
 * Plan du village sur la carte du MJ (carte.ts) : une grille de cases (i, j), i vers l'est, j vers le sud.
 * Chaque bâtiment a la taille du tableur du MJ (largeur × longueur, en unités : 1 = une maison) ;
 * une case fait 2 × 2 unités :
 * - 1 × 1 (maisons, puits, étal…) : un quart de case, jusqu'à 4 par case ;
 * - 1 × 2 ou 2 × 1 (médecin, herboristerie…) : une moitié de case, 2 par case ;
 * - décorations (½ × ½ ou moins : bancs, pots, topiaires…) : un seizième de case, jusqu'à 16 par case, en petit jardin ;
 * - plus grand : un bloc de plusieurs cases (arrondi à la case), sans rue au milieu, tourné ou non d'un quart de tour.
 * Le cœur (maisons, ateliers, commerces) occupe les rangées entre les deux palissades, autour de la place ;
 * la production a chacune son coin : vignes au vignoble, cultures et bêtes aux champs du sud-ouest,
 * mines et carrières creusées dans la montagne, bois et pierre au nord.
 * Le monastère a son domaine au sud-est, dessiné comme une vraie abbaye (voir ABBATIAL) ;
 * l'avant-poste minier a sa clairière dans la montagne, au nord-est, au gisement d'or (voir CAMP).
 * La place choisie par les joueurs est gardée dans l'état du village (places, ou chantier.place).
 */
import { BI, type Shape } from '../data/catalogue'
import { caseCoeur, caseDehors, caseVignoble, casePiedMont, caseRiviere, caseMonastere, caseGardee, caseAvantPoste, dansAbbaye, CASE_ERMITAGE, CENTRE_AVANT_POSTE, horsVallee, PALISSADES, SITES, FORET_BUCHERONS, type P } from './carte'

export type Case = [number, number]
/** place enregistrée : case du bâtiment (coin nord-ouest de son bloc) et, en 3e, 1 s'il est tourné d'un quart de tour */
export type Place = [number, number] | [number, number, number]

/** formes qui dessinent l'enceinte au lieu d'occuper une case */
export const ENCEINTE: Shape[] = ['palissade', 'mur', 'fosse', 'porte']
const FORMES_EXT: Shape[] = ['champ', 'verger', 'vigne', 'ruches', 'camp', 'mine', 'carriere']
const IDS_EXT = ['elevage', 'elevage_ext', 'silos', 'charbonniere', 'scierie', 'scierie_ind', 'tannerie']

export const dansEnceinte = (id: string) => !!BI[id] && ENCEINTE.includes(BI[id].shape)
/** emplacements imposés (carte.ts) : la carrière contre la paroi ouest, la carrière industrielle au fond de la vallée,
 * la scierie au bord du ruisseau, le camp de bûcherons contre la forêt du nord-est ; ils ne se déplacent pas */
export const FIXES: Record<string, P> = { carriere: [-4, -18], carriere_ind: [-7, -18], scierie: [-3.2, -10.2], bucherons: FORET_BUCHERONS }
/** ne se déplace pas : emplacement imposé, ou mine creusée sur son gisement */
export const fixe = (id: string) => id in FIXES || BI[id]?.shape === 'mine' || id === 'mine_or'
export const monastique = (id: string) => BI[id]?.cat === 'monastere'
export const avantPoste = (id: string) => BI[id]?.cat === 'avant_poste'
export const exterieur = (id: string) => { const b = BI[id]; return !!b && (monastique(id) || avantPoste(id) || FORMES_EXT.includes(b.shape) || IDS_EXT.includes(b.id)) }
/** mines et carrières : creusées dans la montagne, au pied des pentes */
export const dansLaRoche = (id: string) => BI[id]?.shape === 'mine' || BI[id]?.shape === 'carriere'
/** pas de place sur le plan : l'enceinte (des lignes d'une montagne à l'autre) et les routes (ce sont les rues elles-mêmes) */
export const horsPlan = (id: string) => !BI[id] || dansEnceinte(id) || !BI[id].taille

/* ── Emprise d'un bâtiment, d'après sa taille ── */
export type Genre = 'deco' | 'quart' | 'demi' | 'bloc'
export interface Emprise {
  genre: Genre
  /** taille du tableur, en unités : W le long de la façade, L en profondeur */
  W: number; L: number
  /** bloc : nombre de cases le long de la façade (cw) et en profondeur (cl) */
  cw: number; cl: number
}
export function empriseDe(id: string): Emprise | null {
  if (horsPlan(id)) return null
  const [W, L] = BI[id].taille!
  if (W <= 0.5 && L <= 0.5) return { genre: 'deco', W, L, cw: 1, cl: 1 }
  if (W * L <= 1) return { genre: 'quart', W, L, cw: 1, cl: 1 }
  if (W * L <= 2) return { genre: 'demi', W, L, cw: 1, cl: 1 }
  return { genre: 'bloc', W, L, cw: Math.ceil(W / 2), cl: Math.ceil(L / 2) }
}
/** bâtiments par case partagée */
const CAP: Record<Genre, number> = { deco: 16, quart: 4, demi: 2, bloc: 1 }
export const estDeco = (id: string) => empriseDe(id)?.genre === 'deco'
/** jardin de décorations : place (colonne, rangée) de la n-ième dans sa case, en grille 4 × 4 ;
 * les premières au milieu, puis le tour, les coins en dernier */
const JARDIN: [number, number][] = [[1, 1], [2, 2], [2, 1], [1, 2], [1, 0], [2, 3], [0, 1], [3, 2], [2, 0], [1, 3], [3, 1], [0, 2], [0, 0], [3, 3], [3, 0], [0, 3]]

export const anneau = ([i, j]: Case) => Math.max(Math.abs(i), Math.abs(j))
export const cleCase = ([i, j]: Case) => i + ',' + j
/** identifiant stable d'un exemplaire : « champs:1 » est le deuxième champ dans l'ordre du village */
export const cleInstance = (ordre: string[], k: number) => `${ordre[k]}:${ordre.slice(0, k).filter(x => x === ordre[k]).length}`

/** étendue d'un bloc sur la carte, en cases : le long de x, le long de z (o = 1 : tourné d'un quart de tour) */
export const etendue = (e: Emprise, o: number): [number, number] => o ? [e.cl, e.cw] : [e.cw, e.cl]
function rectangle([i, j]: Case, [nx, nz]: [number, number]): Case[] {
  const out: Case[] = []
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) out.push([i + a, j + b])
  return out
}
/** sens de la vallée depuis une case du pied des montagnes : ±1 en x et en z */
function versValleeCase([i, j]: Case): [number, number] {
  const gx = horsVallee([i + 0.5, j]) - horsVallee([i - 0.5, j]), gz = horsVallee([i, j + 0.5]) - horsVallee([i, j - 0.5])
  return [gx > 0 ? -1 : 1, gz > 0 ? -1 : 1]
}
/** mine ou carrière : la case où elle s'ouvre dans la montagne, et les cases devant elle côté vallée (son bloc) */
function casesRoche(e: Emprise, c: Case): Case[] {
  const [sx, sz] = versValleeCase(c)
  return rectangle([sx > 0 ? c[0] : c[0] - e.cw + 1, sz > 0 ? c[1] : c[1] - e.cl + 1], [e.cw, e.cl])
}
/** cases couvertes par un bâtiment placé */
export function casesDe(x: { id: string; c: Case | null; o: number }): Case[] {
  const e = empriseDe(x.id)
  if (!e || !x.c) return []
  if (dansLaRoche(x.id)) return casesRoche(e, x.c)
  return e.genre === 'bloc' ? rectangle(x.c, etendue(e, x.o)) : [x.c]
}

/** où chaque bâtiment de production préfère s'installer ; res : minerai du gisement d'une mine */
function attrait(id: string, res?: string): { p: P; vigne?: boolean } {
  if (avantPoste(id)) return { p: CAMP_PREFERE[id] ?? CENTRE_AVANT_POSTE }
  if (FIXES[id]) return { p: FIXES[id] }
  const s = BI[id]?.shape
  if (s === 'vigne' || s === 'verger') return { p: [-7.2, 0.6], vigne: true }
  if (id === 'elevage' || id === 'elevage_ext') return { p: [-7, 12] }
  if (s === 'champ' || id === 'silos') return { p: [-3.5, 9.5] }
  if (s === 'ruches') return { p: [-8, 7.5] }
  if (id === 'tannerie') return { p: [0, 14] }
  if (s === 'mine') return { p: SITES[id === 'mine_fer' ? 'fer' : id === 'mine_precieuse' ? 'minerai_or' : res ?? ''] ?? [-8.5, -9] }
  if (s === 'carriere') return { p: [-8.5, -8] }
  if (id === 'chasseurs' || id === 'trappeurs') return { p: [6, -9] }
  if (s === 'camp' || ['charbonniere', 'scierie', 'scierie_ind'].includes(id)) return { p: [-5, -12] }
  return { p: [-4, 10] }
}

/* ── Plan de l'avant-poste minier ──
 *          7    8    9   10   11   12   13
 *  −29         champ.  mine      outils
 *  −28   tentes        mine      dépôt
 *  −27   tentes                  dépôt
 *  −26   maisons      feu   auberge   réserve
 *  −25   maisons            auberge   chasse
 *  −24        tour      puits infirm. infirm.
 * La mine s'adosse à la pente nord, au gisement ; on entre au sud, par la gorge. */
/** blocs des grands bâtiments (coin nord-ouest) : les autres évitent de s'y mettre tant qu'ils ne sont pas bâtis */
const CAMP_BLOCS: Record<string, Case> = { mine_or: [10, -29], campement: [7, -28], depot_ap: [12, -28], auberge_ap: [11, -26] }
/** point visé par chaque bâtiment du camp (les grands : le milieu de leur bloc) */
const CAMP_PREFERE: Record<string, P> = {
  mine_or: [10.5, -28.5], campement: [7.5, -27.5], depot_ap: [12.5, -27.5], auberge_ap: [11.5, -25.5],
  ferme_champignons: [9, -29], outils_minage: [12, -29], reserve_vivres: [13, -26], camp_chasse: [13, -25],
  infirmerie_ap: [12, -24], puits_source: [10, -24], tour_ap: [8, -24], feu_camp: CENTRE_AVANT_POSTE, maison_ap: [8, -25.5],
}

/* ── Plan de l'abbaye ──
 * Comme une vraie abbaye : l'église regarde l'ouest, le cloître s'appuie sur son flanc sud, avec autour le dortoir des
 * moines, le réfectoire, la cuisine et le chai ; les nonnes, le scriptorium et la trésorerie sont au nord de l'église.
 * L'hospice et la chapelle bordent le parvis, derrière la porterie. Les terres sont hors des murs, l'ermitage à l'écart.
 *        3   4   5   6   7   8   9 | 10  11  12
 *   7  hospice   nonnes  script. tré. | enclos
 *   8  hospice   église               | enclos
 *   9  parvis    église               | enclos
 *  10  chapelle  église               | baies
 *  11  chapelle  cloître dor. herbes  | baies              ermitage (14, 12)
 *  12  chapelle  cloître dor. herbes  |
 *  13  chai      réfect. cui. distil. |
 *  14  chai      réfect. cui. distil. |
 *  15  grange    choux       navets
 */
const ABBATIAL: Record<string, { c: Case; o: number }> = {
  hospice: { c: [3, 7], o: 0 }, dortoir_nonnes: { c: [5, 7], o: 1 }, scriptorium: { c: [7, 7], o: 1 }, tresorerie: { c: [9, 7], o: 0 },
  abbatiale: { c: [5, 8], o: 1 }, chapelle_mon: { c: [3, 10], o: 0 },
  cloitre: { c: [5, 11], o: 0 }, dortoir_moines: { c: [7, 11], o: 0 }, ferme_herbes: { c: [8, 11], o: 0 },
  chai: { c: [3, 13], o: 0 }, refectoire: { c: [5, 13], o: 0 }, cuisine_mon: { c: [7, 13], o: 0 }, distillerie: { c: [8, 13], o: 0 },
  enclos_mon: { c: [10, 7], o: 0 }, ferme_baies: { c: [10, 10], o: 0 },
  grange_mon: { c: [3, 15], o: 0 }, champ_chou: { c: [5, 15], o: 0 }, champ_navet: { c: [8, 15], o: 0 },
  ermitage: { c: CASE_ERMITAGE, o: 0 },
}
/** milieu du parvis : les bâtiments du monastère lui tournent leur façade */
const MILIEU_PARVIS: P = [4.2, 9]

/* ── Zones de la carte ── */
const ZONE: Case[] = []
for (let i = -26; i <= 26; i++) for (let j = -26; j <= 26; j++) ZONE.push([i, j])
// le cœur se remplit en partant de la place, rangée par rangée
const SPIRALE = ZONE.filter(c => caseCoeur(c)).sort((a, b) => anneau(a) - anneau(b) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
const COEUR = new Set(SPIRALE.map(cleCase))
const DEHORS = ZONE.filter(c => caseDehors(c))
const DEHORS_S = new Set(DEHORS.map(cleCase))
const VIGNE_S = new Set(ZONE.filter(c => caseVignoble(c)).map(cleCase))
const PIED = ZONE.filter(c => casePiedMont(c))
const PIED_S = new Set(PIED.map(cleCase))
/** case hors des murs pour un bâtiment du cœur qui n'y trouve plus de place */
const DEHORS_LIBRE = DEHORS.filter(c => !VIGNE_S.has(cleCase(c))).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
const DEHORS_LIBRE_S = new Set(DEHORS_LIBRE.map(cleCase))
/** domaine du monastère ; les autres bâtiments ne s'y installent plus (ceux qui y sont déjà y restent) */
const MONASTERE: Case[] = [...ZONE.filter(c => caseMonastere(c)), CASE_ERMITAGE]
const MONASTERE_S = new Set(MONASTERE.map(cleCase))
const GARDEE_S = new Set(ZONE.filter(c => caseGardee(c)).map(cleCase))
/** clairière de l'avant-poste minier, dans la montagne (hors de la zone du village) */
const CAMP: Case[] = []
for (let i = 4; i <= 16; i++) for (let j = -33; j <= -19; j++) if (caseAvantPoste([i, j])) CAMP.push([i, j])
const CAMP_S = new Set(CAMP.map(cleCase))
const estPente = (c: Case) => c[0] === CASE_ERMITAGE[0] && c[1] === CASE_ERMITAGE[1]

/** La carte permet-elle ce bâtiment sur cette case ? (pour une mine ou une carrière : la case de son entrée) */
export function casePermise(id: string, c: Case) {
  const k = cleCase(c)
  if (avantPoste(id)) return CAMP_S.has(k)
  if (monastique(id)) return MONASTERE_S.has(k) && (id === 'ermitage' || !estPente(c))
  if (dansLaRoche(id)) return PIED_S.has(k)
  if (exterieur(id)) return DEHORS_S.has(k) && (!VIGNE_S.has(k) || attrait(id).vigne === true)
  return COEUR.has(k)
}
// colonne à l'ouest de la rue de chaque porte
const COL_NORD = Math.round(PALISSADES.nord.porte - 0.5), COL_SUD = Math.round(PALISSADES.sud.porte - 0.5)
/** le bloc enjamberait-il la grande rue (entre les rangées 0 et 1) ou la rue d'une porte ? */
function coupeRue(cs: Case[]) {
  const k = new Set(cs.map(cleCase))
  return cs.some(([i, j]) => (j === 0 && k.has(cleCase([i, 1])))
    || (i === COL_NORD && j <= 0 && k.has(cleCase([i + 1, j])))
    || (i === COL_SUD && j >= 1 && k.has(cleCase([i + 1, j]))))
}

/** s : rang dans une case partagée ; o : 1 si le bloc est tourné ; coeur : entre les palissades */
interface Cible { k: number; id: string; c: Case | null; o: number; s: number; coeur: boolean }
export interface Plan {
  /** k : index dans l'ordre du village */
  bat: (Cible & { c: Case })[]
  /** k : index du chantier ; c : null pour un chantier de l'enceinte */
  chantiers: Cible[]
  /** ce qu'il y a dans chaque case occupée : genre (case partagée ou bloc) et nombre de bâtiments */
  contenu: Map<string, { g: Genre; n: number }>
}
type Contenu = Plan['contenu']
interface Regle {
  /** cases permises (pour une mine ou une carrière : la case de l'entrée) */
  permise: (c: Case) => boolean
  /** cœur du village : le bloc ne doit pas enjamber les rues fixes */
  rues: boolean
  /** entrées des autres mines et carrières : on garde une case d'écart */
  roche: Case[]
}
/** nouveau : place à trouver (le domaine du monastère est gardé pour lui) ; sinon, place déjà enregistrée à vérifier */
function regleDe(id: string, roche: Case[] = [], nouveau = false): Regle {
  // (une mine sans place au pied des montagnes, ou un bâtiment du monastère sans place dans son domaine,
  // a pu être mis sur un terrain ordinaire : sa place reste valable)
  const ailleurs = !nouveau && (dansLaRoche(id) || monastique(id) || avantPoste(id))
  return {
    permise: c => (casePermise(id, c) && !(nouveau && !monastique(id) && GARDEE_S.has(cleCase(c)))) || (ailleurs && DEHORS_LIBRE_S.has(cleCase(c))),
    rues: !exterieur(id), roche,
  }
}
const regleDehors: Regle = { permise: c => DEHORS_LIBRE_S.has(cleCase(c)) && !GARDEE_S.has(cleCase(c)), rues: false, roche: [] }
/** bâtiment du cœur déjà installé hors des murs, faute de place : il y reste */
const regleInstalle: Regle = { permise: c => DEHORS_LIBRE_S.has(cleCase(c)), rues: false, roche: [] }

/** cases que prendrait le bâtiment id placé en c (orientation o), ou null si la carte ou les voisins ne le permettent pas */
function essai(contenu: Contenu, id: string, c: Case, o: number, r: Regle): Case[] | null {
  const e = empriseDe(id)
  if (!e || !r.permise(c)) return null
  if (dansLaRoche(id)) {
    if (r.roche.some(x => anneau([x[0] - c[0], x[1] - c[1]]) < 2)) return null
    const cs = casesRoche(e, c)
    return cs.every(x => !contenu.has(cleCase(x)) && !COEUR.has(cleCase(x)) && !caseRiviere(x)) ? cs : null
  }
  if (e.genre !== 'bloc') {
    const x = contenu.get(cleCase(c))
    return !x || (x.g === e.genre && x.n < CAP[e.genre] && !estPente(c)) ? [c] : null
  }
  const cs = rectangle(c, etendue(e, o))
  if (cs.some(x => contenu.has(cleCase(x)) || !r.permise(x))) return null
  // un bâtiment du monastère est dans l'enceinte de l'abbaye ou dehors, pas à cheval sur le mur
  if (monastique(id) && cs.some(x => dansAbbaye(x) !== dansAbbaye(c))) return null
  return r.rues && coupeRue(cs) ? null : cs
}
const orientations = (id: string) => {
  const e = empriseDe(id)
  return e && e.genre === 'bloc' && e.cw !== e.cl && !dansLaRoche(id) ? [0, 1] : [0]
}
const centre = (cs: Case[]): P => [cs.reduce((t, c) => t + c[0], 0) / cs.length, cs.reduce((t, c) => t + c[1], 0) / cs.length]

/**
 * Meilleure place parmi les cases candidates (coins nord-ouest des blocs), au plus près du point visé ;
 * bonus : ajouté au score (plus petit = mieux).
 */
function chercher(contenu: Contenu, id: string, candidats: Case[], vise: P, r: Regle, bonus?: (cs: Case[]) => number): { c: Case; o: number } | null {
  let best: { c: Case; o: number } | null = null, score = Infinity
  for (const c of candidats) for (const o of orientations(id)) {
    const cs = essai(contenu, id, c, o, r)
    if (!cs) continue
    const [mx, mz] = centre(cs), s = Math.hypot(mx - vise[0], mz - vise[1]) + (bonus?.(cs) ?? 0)
    if (s < score - 1e-9) { score = s; best = { c, o } }
  }
  return best
}

/**
 * Place d'un bâtiment du monastère : la sienne sur le plan de l'abbaye, ou la plus proche dans le domaine
 * si elle est prise (deuxième dortoir…), de préférence sans occuper celle d'un bâtiment qui n'est pas encore posé.
 */
function placeAbbaye(contenu: Contenu, id: string, poses: Set<string>): { c: Case; o: number } | null {
  const a = ABBATIAL[id], r = regleDe(id, [], true), e = empriseDe(id)!
  if (a && essai(contenu, id, a.c, a.o, r)) return a
  const prevues = new Set(Object.entries(ABBATIAL).filter(([k]) => !poses.has(k)).flatMap(([k, x]) => casesDe({ id: k, ...x }).map(cleCase)))
  const vise = a ? centre(rectangle(a.c, etendue(e, a.o))) : MILIEU_PARVIS
  return chercher(contenu, id, MONASTERE, vise, r, cs => 30 * cs.filter(c => prevues.has(cleCase(c))).length)
}

/** Place d'un bâtiment de l'avant-poste : au plus près de son point, en laissant libres les blocs des grands bâtiments à venir. */
function placeCamp(contenu: Contenu, id: string, poses: Set<string>): { c: Case; o: number } | null {
  const prevues = new Set(Object.entries(CAMP_BLOCS).filter(([k]) => k !== id && !poses.has(k)).flatMap(([k, c]) => casesDe({ id: k, c, o: 0 }).map(cleCase)))
  return chercher(contenu, id, CAMP, attrait(id).p, regleDe(id, [], true), cs => 30 * cs.filter(c => prevues.has(cleCase(c))).length)
}

function prendre(contenu: Contenu, x: Cible, c: Case, o: number) {
  const e = empriseDe(x.id)!
  x.c = c; x.o = orientations(x.id).includes(o) ? o : 0; x.coeur = COEUR.has(cleCase(c))
  if (e.genre === 'bloc') {
    x.s = 0
    for (const k of casesDe(x)) contenu.set(cleCase(k), { g: 'bloc', n: 1 })
    return
  }
  const k = cleCase(c), y = contenu.get(k)
  if (y) { x.s = y.n; y.n++ } else { x.s = 0; contenu.set(k, { g: e.genre, n: 1 }) }
}

export interface ChantierPlan { id: string; place?: Place; gisement?: string }
/** gisements : pour savoir de quel minerai est la mine d'un chantier */
export function calculerPlan(ordre: string[], places: Record<string, Place> = {}, chantiers: ChantierPlan[] = [], gisements: { id: string; res: string }[] = []): Plan {
  const contenu: Contenu = new Map()
  const bat: Cible[] = [], ch: Cible[] = []
  const coeur: Cible[] = [], prod: { x: Cible; res?: string }[] = []
  const roche = () => [...bat, ...ch].filter(x => x.c && dansLaRoche(x.id)).map(x => x.c!)
  // 1. places choisies, si la carte les permet toujours
  const ranger = (x: Cible, p?: Place, res?: string) => {
    const valable = (r: Regle) => !!p && !!essai(contenu, x.id, [p[0], p[1]], p[2] ?? 0, r)
    // un emplacement imposé ne tient pas compte de la place enregistrée
    if (x.id in FIXES) prod.unshift({ x, res })
    else if (p && (valable(regleDe(x.id, roche())) || (!exterieur(x.id) && valable(regleInstalle)))) prendre(contenu, x, [p[0], p[1]], p[2] ?? 0)
    else if (exterieur(x.id)) prod.push({ x, res })
    else coeur.push(x)
  }
  ordre.forEach((id, k) => {
    if (horsPlan(id)) return
    const x: Cible = { k, id, c: null, o: 0, s: 0, coeur: false }
    bat.push(x)
    ranger(x, places[cleInstance(ordre, k)])
  })
  chantiers.forEach((c, k) => {
    const x: Cible = { k, id: c.id, c: null, o: 0, s: 0, coeur: false }
    ch.push(x)
    if (!horsPlan(c.id)) ranger(x, c.place, gisements.find(g => g.id === c.gisement)?.res)
  })

  // 2. le cœur : d'abord les cases partagées qui ont de la place, puis au plus près de la place du village ;
  // s'il est plein, juste dehors
  for (const x of coeur) {
    const e = empriseDe(x.id)!, r = regleDe(x.id)
    let p: { c: Case; o: number } | null = null
    if (e.genre !== 'bloc') {
      const c = SPIRALE.find(c => contenu.get(cleCase(c))?.g === e.genre && essai(contenu, x.id, c, 0, r))
        || SPIRALE.find(c => !contenu.has(cleCase(c)))
      if (c) p = { c, o: 0 }
    } else p = chercher(contenu, x.id, SPIRALE, [0, 0], r)
    if (!p) p = chercher(contenu, x.id, DEHORS_LIBRE, [0, 0], regleDehors)
    if (p) prendre(contenu, x, p.c, p.o)
  }
  // 3. la production, au plus près de son coin de la carte ; vignes et vergers dans le vignoble ;
  // deux mines ou carrières creusées dans le même flanc gardent une case d'écart
  for (const { x, res } of prod) {
    const a = attrait(x.id, res)
    const vigne = a.vigne ? (cs: Case[]) => -20 * cs.filter(c => VIGNE_S.has(cleCase(c))).length / cs.length : undefined
    const poses = () => new Set([...bat, ...ch].filter(y => y.c).map(y => y.id))
    let p = monastique(x.id) ? placeAbbaye(contenu, x.id, poses())
      : avantPoste(x.id) ? placeCamp(contenu, x.id, poses())
      : chercher(contenu, x.id, dansLaRoche(x.id) ? PIED : DEHORS, a.p, regleDe(x.id, roche(), true), vigne)
    // plus de place dans son coin (pied des montagnes, vignoble…) : un terrain ordinaire hors des murs
    if (!p) p = chercher(contenu, x.id, DEHORS_LIBRE, a.p, regleDehors)
    if (p) prendre(contenu, x, p.c, p.o)
  }
  return { bat: bat.filter(x => x.c) as Plan['bat'], chantiers: ch, contenu }
}

/* ── Choisir une place à la main ── */
/** place proposée : case (coin nord-ouest), orientation, et cases couvertes */
export interface Option { c: Case; o: number; cases: Case[] }
export const memePlace = (p: Place | undefined, x: { c: Case; o: number }) => !!p && p[0] === x.c[0] && p[1] === x.c[1] && (p[2] ?? 0) === x.o
/** Instance du plan : bâtiment (index dans l'ordre) ou chantier (son index). */
export interface Reperee { k: number; chantier: boolean }
const trouver = (p: Plan, r: Reperee) => r.chantier ? p.chantiers.find(x => x.k === r.k) : p.bat.find(x => x.k === r.k)

/** Places où l'on peut poser le bâtiment id ; sans : le bâtiment déplacé, dont la place actuelle compte comme libre. */
export function placesLibres(p: Plan, id: string, sans?: Reperee): Option[] {
  if (fixe(id)) return []
  const contenu: Contenu = new Map([...p.contenu].map(([k, v]) => [k, { ...v }]))
  const moi = sans ? trouver(p, sans) : undefined
  if (moi?.c) for (const c of casesDe(moi)) {
    const k = cleCase(c), y = contenu.get(k)
    if (!y) continue
    if (y.g === 'bloc' || y.n <= 1) contenu.delete(k); else y.n--
  }
  const roche = [...p.bat, ...p.chantiers].filter(x => x !== moi && x.c && dansLaRoche(x.id)).map(x => x.c!)
  const r = regleDe(id, roche, true), out: Option[] = []
  for (const c of avantPoste(id) ? CAMP : monastique(id) ? MONASTERE : dansLaRoche(id) ? PIED : exterieur(id) ? DEHORS : SPIRALE) for (const o of orientations(id)) {
    const cs = essai(contenu, id, c, o, r)
    if (cs) out.push({ c, o, cases: cs })
  }
  return out
}

/**
 * Enregistre la place actuelle de chaque bâtiment et chantier : plus rien ne bouge ensuite.
 * Renvoie les bâtiments qui ont changé de place pour respecter la carte.
 */
export function figerPlan(ordre: string[], places: Record<string, Place>, chantiers: ChantierPlan[], gisements: { id: string; res: string }[] = []): string[] {
  const p = calculerPlan(ordre, places, chantiers, gisements)
  const bouges: string[] = []
  const vers = (x: Cible): Place => x.o ? [x.c![0], x.c![1], 1] : [x.c![0], x.c![1]]
  for (const x of p.bat) {
    const k = cleInstance(ordre, x.k), avant = places[k]
    if (avant && !memePlace(avant, x as { c: Case; o: number })) bouges.push(x.id)
    places[k] = vers(x)
  }
  for (const x of p.chantiers) if (x.c) {
    const avant = chantiers[x.k].place
    if (avant && !memePlace(avant, x as { c: Case; o: number })) bouges.push(x.id)
    chantiers[x.k].place = vers(x)
  }
  return bouges
}

/* ── Terrain de chaque bâtiment, pour la 3D ── */
export interface Terrain {
  /** rectangle du terrain, en cases (bords des cases ou milieux) */
  x0: number; x1: number; z0: number; z1: number
  /** façade tournée vers +z (0), +x (π/2), −z (π) ou −x (−π/2) : rotation du modèle autour de y */
  theta: number
  /** côtés bordés par une rue pavée : ouest, est, nord, sud */
  rues: [boolean, boolean, boolean, boolean]
}
/** parmi les orientations permises, celle dont la façade regarde le mieux vers la place du village : (cx, cz) depuis elle */
function versPlace(cx: number, cz: number, choix: number[]) {
  let best = choix[0], d = -Infinity
  for (const t of choix) { const v = -Math.sin(t) * cx - Math.cos(t) * cz; if (v > d + 1e-9) { d = v; best = t } }
  return best
}
export function terrainDe(x: { id: string; c: Case; o: number; s: number; coeur: boolean }): Terrain {
  const e = empriseDe(x.id)!, [i, j] = x.c, r = x.coeur
  // les petits bâtiments de l'avant-poste regardent le milieu du camp, ceux du village la place
  const [cx, cz] = avantPoste(x.id) ? CENTRE_AVANT_POSTE : [0, 0]
  if (e.genre === 'bloc') {
    const cs = casesDe(x)
    const x0 = Math.min(...cs.map(c => c[0])) - 0.5, x1 = Math.max(...cs.map(c => c[0])) + 0.5
    const z0 = Math.min(...cs.map(c => c[1])) - 0.5, z1 = Math.max(...cs.map(c => c[1])) + 0.5
    const [vx, vz] = avantPoste(x.id) ? CENTRE_AVANT_POSTE : monastique(x.id) ? MILIEU_PARVIS : [0, 0]
    const theta = versPlace((x0 + x1) / 2 - vx, (z0 + z1) / 2 - vz, x.o ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI])
    return { x0, x1, z0, z1, theta, rues: [r, r, r, r] }
  }
  // l'ermitage, sur sa terrasse au bas de la pente, regarde la vallée
  if (estPente(x.c)) return { x0: i - 0.55, x1: i - 0.05, z0: j - 0.5, z1: j, theta: -Math.PI / 2, rues: [false, false, false, false] }
  if (e.genre === 'deco') {
    // un seizième de la case ; tournée vers le milieu du jardin (les bancs regardent l'intérieur)
    const [a, b] = JARDIN[x.s % 16], x0 = i - 0.5 + a * 0.25, z0 = j - 0.5 + b * 0.25, dx = a - 1.5, dz = b - 1.5
    const theta = Math.abs(dx) > Math.abs(dz) || (Math.abs(dx) === Math.abs(dz) && (a + b) % 2 === 0) ? (dx > 0 ? -Math.PI / 2 : Math.PI / 2) : (dz > 0 ? Math.PI : 0)
    return { x0, x1: x0 + 0.25, z0, z1: z0 + 0.25, theta, rues: [r && a === 0, r && a === 3, r && b === 0, r && b === 3] }
  }
  if (e.genre === 'quart') {
    // la maison regarde la rue d'un des deux côtés extérieurs de son quart, celui qui est le plus tourné vers la place
    const sx = x.s % 2 ? 1 : -1, sz = x.s < 2 ? -1 : 1
    const x0 = sx < 0 ? i - 0.5 : i, z0 = sz < 0 ? j - 0.5 : j
    const theta = versPlace(i + sx * 0.25 - cx, j + sz * 0.25 - cz, [sx > 0 ? Math.PI / 2 : -Math.PI / 2, sz > 0 ? 0 : Math.PI])
    return { x0, x1: x0 + 0.5, z0, z1: z0 + 0.5, theta, rues: [r && sx < 0, r && sx > 0, r && sz < 0, r && sz > 0] }
  }
  // moitié ouest ou est de la case : en profondeur, façade au nord ou au sud ; en largeur, façade sur la rue de côté
  const sx = x.s ? 1 : -1, x0 = sx < 0 ? i - 0.5 : i
  const theta = e.W <= e.L ? versPlace(i + sx * 0.25 - cx, j - cz, [0, Math.PI]) : (sx > 0 ? Math.PI / 2 : -Math.PI / 2)
  return { x0, x1: x0 + 0.5, z0: j - 0.5, z1: j + 0.5, theta, rues: [r && sx < 0, r && sx > 0, r, r] }
}
