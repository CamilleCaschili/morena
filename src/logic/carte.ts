/*
 * Carte de Morena, d'après le croquis du MJ. Unités : cases du plan (une case = S en 3D),
 * x vers l'est, z vers le sud, la place du village en (0, 0). Le croquis est tourné d'environ 26°
 * pour que les deux palissades soient alignées sur la grille.
 *
 * Le village est dans une vallée entre deux chaînes de montagnes, ouverte au sud-ouest sur les plaines.
 * Une rivière descend du nord (deux bras qui se rejoignent) et traverse le village.
 * Deux palissades barrent la vallée au nord et au sud ; le vignoble est à l'abri entre les deux,
 * à l'ouest du village ; les champs sont au sud-ouest, vers les plaines.
 */
export type P = [number, number]

export interface Palissade { z: number; a: number; b: number; porte: number }
/** rangées de cases entre les palissades : le cœur du village */
export const BANDE = { jMin: -5, jMax: 5, iMin: -8, iMax: 8 }

export const RIVIERE: P[] = [[-16, -16], [-14.1, -15], [-12.1, -14.5], [-9.7, -13.3], [-7.1, -12.6], [-4.9, -11.2], [-3.6, -8.8], [-1.2, -6.2],
  [-0.35, -3.85], [-0.4, -1.8], [-1.6, 0.5], [-1.2, 2.4], [0.5, 5.3], [1.4, 8], [1.2, 11.2], [1.8, 16], [3.5, 24], [4, 40]]
export const AFFLUENT: P[] = [[9, -21], [7.5, -19.8], [5.2, -18.4], [3.8, -14.9], [2.6, -12.4], [2.7, -10.9], [0.8, -8.4], [-0.95, -7], [-1.2, -6.2]]
/** largeur de l'eau, en cases */
export const LARGEUR_RIVIERE = 0.38

/** fond plat de la vallée et plaines du sud-ouest ; au-delà, le terrain monte vers les montagnes */
export const VALLEE: P[] = [[-10.4, 7.8], [-10, 1.8], [-9.7, -4.5], [-9, -13.2], [-6.5, -18.3], [-3.1, -17.7], [1.2, -15.8], [4.3, -13.9],
  [8, -7], [12.2, 1.4], [13.5, 12], [9, 26], [-6, 40], [-32, 40], [-40, 22], [-22, 12]]
export const VIGNOBLE: P[] = [[-10, -2], [-6.5, -3.7], [-4.5, 3.2], [-7.9, 5]]
export const CHAMPS: P[] = [[-6.6, 6], [0.5, 6.6], [0.6, 9.9], [-0.7, 11.8], [-7.8, 13.1]]
/** emplacements des gisements dessinés par le MJ */
export const SITES: Record<string, P> = { fer: [-11, -11], charbon: [6.8, -13.3], minerai_or: [10, -28.5] }
/** route qui part de la porte sud vers les plaines */
export const ROUTE_PLAINES: P[] = [[-2.5, 5.5], [-2.5, 8.5], [-4.5, 11.5], [-9.3, 16.4], [-17, 24], [-26, 34]]
/** route qui part de la porte nord vers les mines */
export const ROUTE_NORD: P[] = [[1.5, -5.5], [1.5, -9.5], [0.5, -13], [-1, -16.5]]

/* ── Géométrie ── */
export function dansPolygone([x, z]: P, poly: P[]) {
  let dedans = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) dedans = !dedans
  }
  return dedans
}
function distSegment([x, z]: P, [ax, az]: P, [bx, bz]: P) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}
export function distLigne(p: P, ligne: P[]) {
  let d = Infinity
  for (let i = 1; i < ligne.length; i++) d = Math.min(d, distSegment(p, ligne[i - 1], ligne[i]))
  return d
}
/** distance au bord du polygone : négative dedans, positive dehors */
function horsPolygone(p: P, poly: P[]) {
  let d = Infinity
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distSegment(p, poly[i], poly[(i + 1) % poly.length]))
  return dansPolygone(p, poly) ? -d : d
}
/** distance au bord de la vallée du village : négative dedans, positive dehors (le plan du village s'en sert) */
export const horsVallee = (p: P) => horsPolygone(p, VALLEE)
/** Deux palissades barrent la vallée d'un bord à l'autre : elles s'enfoncent dans les montagnes de chaque côté. */
function bord(z: number, depart: number, sens: 1 | -1) {
  let x = depart
  while (horsVallee([x, z]) < 0.8 && Math.abs(x) < 40) x += sens * 0.1
  return x
}
const palissade = (z: number, porte: number): Palissade => ({ z, porte, a: bord(z, porte, -1), b: bord(z, porte, 1) })
export const PALISSADES: { nord: Palissade; sud: Palissade } = { nord: palissade(-5.5, 1.5), sud: palissade(5.5, -2.5) }
/** forêt du nord-est, sur les pentes au-dessus de l'affluent ; le camp de bûcherons s'installe à sa lisière */
export const FORET: P[] = [[3.9, -14.6], [5.4, -15.6], [9.6, -9], [8.8, -6.2], [6.4, -8.4], [5.2, -12.2]]
export const FORET_BUCHERONS: P = [4.6, -10.6]
export const distRiviere = (p: P) => Math.min(distLigne(p, RIVIERE), distLigne(p, AFFLUENT))

/* ── Cases ── */
/** l'eau passe dans la case : on n'y construit pas */
export const caseRiviere = (c: P) => distRiviere(c) < 0.62
/** case sur une route (la route de la porte nord suit le bord des cases x = 1,5) */
export function caseRoute([i, j]: P) {
  if (j < PALISSADES.nord.z && (i === 1 || i === 2) && j > -10) return true
  return distLigne([i, j], ROUTE_PLAINES) < 0.75 || (j <= -9 && distLigne([i, j], ROUTE_NORD) < 0.75)
}
export const caseVignoble = (c: P) => dansPolygone(c, VIGNOBLE)
/** case du cœur : entre les palissades, dans la vallée, au sec et hors du vignoble */
export function caseCoeur(c: P) {
  const [i, j] = c
  return j >= BANDE.jMin && j <= BANDE.jMax && i >= BANDE.iMin && i <= BANDE.iMax
    && horsVallee(c) < -0.6 && !caseRiviere(c) && !caseVignoble(c)
}
/** case hors du cœur où peut aller la production (le vignoble compte, il est à part) */
export function caseDehors(c: P) {
  const [i, j] = c
  const bande = j >= BANDE.jMin && j <= BANDE.jMax && i >= BANDE.iMin - 1 && i <= BANDE.iMax + 1
  if (bande && !caseVignoble(c)) return false
  // une rangée libre devant chaque palissade
  if (j === BANDE.jMin - 1 || j === BANDE.jMax + 1) return false
  return horsVallee(c) < -0.6 && !caseRiviere(c) && !caseRoute(c) && Math.hypot(i, j) < 26
}

/* ── Monastère : le coin sud-est choisi par le MJ, entre la rivière et la montagne ── */
/** enceinte de l'abbaye (première et dernière cases, comprises) ; la porterie s'ouvre à l'ouest, vers le village */
export const ABBAYE = { i0: 3, i1: 9, j0: 7, j1: 14 }
/** derrière la porterie : le parvis, devant l'église ; on n'y construit pas */
export const PARVIS: P[] = [[3, 9], [4, 9]]
/** replat au pied de la montagne, à l'écart du monastère */
export const CASE_ERMITAGE: P = [14, 12]
export const dansAbbaye = ([i, j]: P) => i >= ABBAYE.i0 && i <= ABBAYE.i1 && j >= ABBAYE.j0 && j <= ABBAYE.j1
const domaine = ([i, j]: P) => i >= ABBAYE.i0 && i <= 12 && j >= ABBAYE.j0 && j <= 17
/** case du domaine du monastère : l'enceinte et ses terres */
export const caseMonastere = (c: P) => domaine(c) && caseDehors(c) && !PARVIS.some(p => p[0] === c[0] && p[1] === c[1])
/** case gardée pour le monastère : son domaine, son parvis et le chemin qui y mène le long de la rivière */
export const caseGardee = ([i, j]: P) => domaine([i, j]) || (i === 2 && j >= 7 && j <= 10)

/* ── Avant-poste minier : une clairière dans la montagne, au gisement d'or du MJ ──
 * On y monte par une gorge qui suit l'affluent jusqu'à sa source, avec un sentier sur sa rive nord-ouest. */
export const CLAIRIERE: P[] = [[7.2, -22.4], [10.2, -21.9], [12.9, -22.8], [14.3, -25.4], [13.9, -28.7], [11.8, -30.5], [8.6, -30.6], [6.3, -28.8], [5.8, -25.3]]
/** fond de la gorge (ligne médiane) et sa demi-largeur, en cases */
export const GORGE: P[] = [[2.4, -12.6], [3.1, -15.2], [4.3, -17.9], [6.4, -19.9], [8.4, -21.5], [9.4, -23]]
const DEMI_GORGE = 1.3
/** sentier de l'avant-poste : il quitte la route du nord et s'arrête à l'entrée de la clairière */
export const CHEMIN_AVANT_POSTE: P[] = [[0.5, -13], [1.9, -14.6], [3.3, -17.4], [5.4, -19.6], [7.6, -21.4], [9.3, -23.4]]
/** milieu du camp : les bâtiments de l'avant-poste lui tournent leur façade */
export const CENTRE_AVANT_POSTE: P = [10, -26]
/** distance au bord du fond plat (vallée, gorge et clairière) : le relief en 3D en dépend */
export const horsFond = (p: P) => Math.min(horsVallee(p), distLigne(p, GORGE) - DEMI_GORGE, horsPolygone(p, CLAIRIERE))
/** case de la clairière où l'on peut bâtir : à l'écart des pentes et du sentier */
export const caseAvantPoste = (c: P) => horsPolygone(c, CLAIRIERE) < -0.6 && distLigne(c, CHEMIN_AVANT_POSTE) > 0.75

/* ── Montagnes autour de la vallée ── */
/** agrandissement de toute la carte (bâtiments compris, qui eux gardent leur taille) : de l'air entre les bâtiments */
export const ESPACEMENT = 1.35
/** côté d'une case en unités 3D (S dans three/terrain.ts) */
export const TAILLE_CASE = 5.4 * 1.6 * ESPACEMENT
/** un sommet conique : centre et rayon de base en cases ; seg, rot : facettes du cône ; k : graine du dessin */
export interface Montagne { x: number; z: number; r: number; d: number; k: number; seg: number; rot: number }
const alea = (k: number) => { const x = Math.sin(k * 91.17 + 3.3) * 43758.5453; return x - Math.floor(x) }
/** serrées et hautes au bord de la vallée, plus espacées au loin */
export const MONTAGNES: Montagne[] = (() => {
  const T = TAILLE_CASE, F = ESPACEMENT, pas = 17 * F, lim = 420 * F, out: Montagne[] = []
  let k = 0
  for (let gx = -lim; gx <= lim; gx += pas) for (let gz = -lim; gz <= lim; gz += pas) {
    k++
    const x = gx + (alea(k) - 0.5) * pas, z = gz + (alea(k + 900) - 0.5) * pas
    const d = horsFond([x / T, z / T])
    if (d < 1.6 || (d > 14 && alea(k + 55) < 0.55)) continue
    // les plus proches descendent jusqu'au fond de la vallée : mines et carrières s'y ouvrent au niveau du sol
    const r = Math.min((16 + alea(k + 7) * 18 + Math.min(d, 10) * 0.9) * F, Math.max(7 * F, (d - 0.1) * T))
    out.push({ x: x / T, z: z / T, r: r / T, d, k, seg: 6 + Math.floor(alea(k + 3) * 3), rot: alea(k + 21) * Math.PI })
  }
  return out
})()
/** montagne dont le flanc passe tout contre la case (à moins d'une demi-case), ou null */
export function montagneContre([i, j]: P): Montagne | null {
  let m: Montagne | null = null, best = Infinity
  for (const x of MONTAGNES) {
    if (Math.abs(x.x - i) > 8 || Math.abs(x.z - j) > 8) continue
    // distance au flanc : le cône est à facettes, sa face est un peu en retrait du cercle de base
    const ecart = Math.hypot(x.x - i, x.z - j) - x.r * 0.88
    // pas plus d'une demi-case : la mine glisse alors à peine pour s'adosser au flanc, sans monter haut dans la pente
    if (!(ecart > -0.5 && ecart < 0.6 && Math.abs(ecart - 0.1) < best) || x.r < 1.0) continue
    // pas dans le creux entre deux montagnes : le pied du flanc doit être dégagé de ses voisines
    const l = Math.hypot(i - x.x, j - x.z) || 1, px = x.x + (i - x.x) / l * x.r * 0.88, pz = x.z + (j - x.z) / l * x.r * 0.88
    if (MONTAGNES.some(o => o !== x && Math.abs(o.x - px) < 8 && Math.abs(o.z - pz) < 8 && Math.hypot(o.x - px, o.z - pz) < o.r * 0.95)) continue
    best = Math.abs(ecart - 0.1); m = x
  }
  return m
}
/** case au pied d'une montagne, à cheval sur le bord de la vallée (hors des palissades) :
 * mines et carrières y sont creusées dans le flanc */
export function casePiedMont(c: P) {
  const [i, j] = c, d = horsVallee(c)
  if (j >= BANDE.jMin - 1 && j <= BANDE.jMax + 1 && i >= BANDE.iMin - 3 && i <= BANDE.iMax + 5) return false
  // tout en bas de la pente : l'entrée reste près du niveau de la vallée
  return d > -1.2 && d < 0.45 && !caseRiviere(c) && !caseRoute(c) && Math.hypot(i, j) < 26 && montagneContre(c) !== null
}
