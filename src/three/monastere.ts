import * as THREE from 'three'
import { Fab, mat, matEau, matFenetre, matBraise, fonce, saisonnier, NEIGE, FER } from './batiments'
import {
  BOIS, BOIS_F, PAILLE, OR, NOIR, animal, charrette, tablee, sac, botte, rondins, mannequin, rocher,
  rangee, travees, muret, meule, abreuvoir, type ModeleTerrain,
} from './accessoires'

/* Le monastère : tous ses bâtiments sont de la même famille, comme le veut le MJ.
   Style roman : murs de pierre blonde aux angles plus clairs, arcs en plein cintre, petites fenêtres étroites, contreforts,
   toits de lauzes (dalles de pierre gris-brun), une croix sur chaque pignon, et le même rouge sombre sur toutes les portes
   et les volets. Aucun autre bâtiment du village n'a ces couleurs.
   Mêmes conventions que modeles.ts : unités du modèle (1,6 m), terrain centré sur l'origine, façade vers +z. */

export const PIERRE = 0xe0cb9f, PIERRE_S = 0xc9b184, PIERRE_C = 0xf0e5c8
const MOELLONS = [0xd2bb8c, 0xeadab4, 0xcdb484]
export const LAUZE = 0x8a7d6a
const LAUZES = [LAUZE, 0x7c705f, 0x968976, 0x837662]
export const FAITE = 0x6c6152, CHENE = 0x4a3526
export const ROUGE = 0x7c1f26
export const GRAVIER = 0xcbbd9c
const BUIS = 0x3f6238, CUIVRE = 0xb8693a
saisonnier([...LAUZES, FAITE], { hiver: [NEIGE, 0.8] })
// cultures des moines : choux (rien l'hiver), navets (leurs fanes tiennent sous la neige), simples et baies
const CHOUX = [0x7fa86a, 0x93b880, 0x6f9a66], FANES = [0x5f8f45, 0x719f50], TERRE = 0x7a5f40
const HERBES = [0x5f8a4e, 0x7aa05a, 0x8aa88a, 0x557a52], FLEURS = [0x9a78c4, 0xe6cf6a, 0xe8e4da, 0xc46a84], BAIES = [0xb3263a, 0x4a3a78]
saisonnier(CHOUX, { automne: 0x8f9a5a, hiver: NEIGE })
saisonnier(FANES, { hiver: [NEIGE, 0.35] })
saisonnier([TERRE, GRAVIER], { hiver: [NEIGE, 0.7] })
saisonnier(HERBES, { automne: [0x9a8a50, 0.4], hiver: [NEIGE, 0.75] })
saisonnier([...FLEURS, ...BAIES], { hiver: [NEIGE, 0.9] })
saisonnier([BUIS], { hiver: [NEIGE, 0.35] })

/** vitraux de l'église et de la chapelle : sombres le jour, ils s'éclairent la nuit (voir appliquerHeure dans la scène) */
export const matsVitrail = [0xb02c38, 0x2c62c4, 0xe09c2e].map(c => {
  const m = new THREE.MeshStandardMaterial({ color: fonce(c, 0.42), emissive: c, emissiveIntensity: 0.06, roughness: 0.35, flatShading: true })
  m.userData.partage = true
  return m
})
/** la pierre blonde garde un peu de lumière même à l'ombre, le jour (voir appliquerHeure) */
export const matsBlonds = [PIERRE, PIERRE_S, PIERRE_C, ...MOELLONS, ROUGE].flatMap(c => [mat(c), mat(c, { double: true })]) as THREE.MeshStandardMaterial[]
for (const m of matsBlonds) m.emissive.copy(m.color)
const vitrail = (k: number) => matsVitrail[((k % 3) + 3) % 3]
const alea = (k: number) => { const x = Math.sin(k * 12.9898 + 5.3) * 43758.5453; return x - Math.floor(x) }

/* ───────── Toits de lauzes ───────── */

/** des triangles rangés par teinte de lauze : un seul maillage par teinte */
class Dalles {
  private t: number[][] = LAUZES.map(() => [])
  quad(c: number, a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) { this.t[c].push(...a, ...b, ...d, ...a, ...d, ...e) }
  poser(f: Fab) {
    this.t.forEach((p, i) => {
      if (!p.length) return
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals()
      const m = new THREE.Mesh(g, mat(LAUZES[i])); m.castShadow = false; m.receiveShadow = true
      f.add(m)
    })
  }
}
/**
 * Un pan de lauzes qui monte de (z0, y0) à (z1, y1), large de w le long de x : des rangs de dalles irrégulières qui se
 * recouvrent. gagne : de combien le pan s'élargit (ou se rétrécit) de chaque côté en montant (galeries du cloître).
 */
function pan(f: Fab, w: number, x: number, z0: number, y0: number, z1: number, y1: number, dessous = true, gagne = 0) {
  const dz = z1 - z0, dy = y1 - y0, Ls = Math.hypot(dz, dy), n = Math.max(2, Math.round(Ls / 0.58)), d = new Dalles()
  const v = new THREE.Vector3(0, dy / Ls, dz / Ls), nm = new THREE.Vector3(0, Math.abs(dz) / Ls, -dy * Math.sign(dz) / Ls), bas = new THREE.Vector3(0, y0, z0)
  const pt = (u: number, l: number, e: number) => bas.clone().addScaledVector(v, l).addScaledVector(nm, e).setX(x + u)
  const face = (c: number, a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3, q: THREE.Vector3) => dz > 0 ? d.quad(c, b, a, q, p) : d.quad(c, a, b, p, q)
  if (dessous) {
    const b = new THREE.BufferGeometry(), W = w / 2, G = W + gagne, A = pt(-W, 0, 0), B = pt(W, 0, 0), C = pt(G, Ls, 0), D = pt(-G, Ls, 0)
    b.setAttribute('position', new THREE.Float32BufferAttribute((dz > 0 ? [B, A, D, B, D, C] : [A, B, C, A, C, D]).flatMap(p => [...p]), 3)); b.computeVertexNormals()
    const m = new THREE.Mesh(b, mat(FAITE, { double: true })); m.castShadow = true; m.receiveShadow = true
    f.add(m)
  }
  for (let k = 0; k < n; k++) {
    const l0 = Ls * k / n, l1 = Math.min(Ls, Ls * (k + 1) / n + 0.1), W0 = w / 2 + gagne * k / n, W1 = w / 2 + gagne * (l1 / Ls)
    for (let u = -W0, j = 0; u < W0 - 0.01; j++) {
      const r = alea(k * 7.1 + j * 3.3 + x + z0 * 1.7 + w)
      let fin = u + 0.75 + r * 1.2
      if (fin > W0 - 0.5) fin = W0
      const c = Math.floor(r * 97) % 4, e = 0.075 + ((k + j) % 2) * 0.03, j0 = 0.012
      // aux deux bouts, la dalle suit la coupe du pan
      const h0 = u <= -W0 ? -W1 : u + j0, h1 = fin >= W0 ? W1 : fin - j0
      const A = pt(u <= -W0 ? -W0 : u + j0, l0, e), B = pt(fin >= W0 ? W0 : fin - j0, l0, e), C = pt(h1, l1, 0.035), D = pt(h0, l1, 0.035)
      face(c, A, B, C, D)
      face(c, A.clone().addScaledVector(nm, -0.09), B.clone().addScaledVector(nm, -0.09), B, A)
      u = fin
    }
  }
  d.poser(f)
}
/** toit à deux pans, faîtage le long de x ; les pignons de pierre sont en retrait du débord */
export function toit(f: Fab, w: number, d: number, h: number, x = 0, y = 0, z = 0, pignon: number | null = PIERRE, debord = 0.22) {
  f.gable(w, d, h, FAITE, x, y, z, pignon ?? FAITE, 0, w - 2 * debord)
  for (const s of [-1, 1]) pan(f, w, x, z + s * d / 2, y, z, y + h, false)
  f.piece(w + 0.08, 0.14, 0.36, FAITE, x, y + h + 0.06, z)
}
/** toit conique (ou pyramidal : seg = 4, rot = π/4), en couronnes de lauzes ; rh : rayon au sommet */
export function cone(f: Fab, r: number, h: number, x: number, y: number, z: number, seg = 12, rot = 0, rh = 0) {
  const n = Math.max(3, Math.round(h / 0.6))
  for (let k = 0; k < n; k++)
    f.cyl(Math.max(0.03, r + (rh - r) * (k + 1) / n), r + (rh - r) * k / n + 0.06, h / n + 0.01, LAUZES[(k * 2 + seg) % 4], x, y + k * h / n, z, seg).rotation.y = rot
}

/* ───────── Murs, ouvertures, ornements ───────── */

interface Trou { x: number; w: number; h: number; y?: number }
/**
 * Mur le long de x, percé de vraies ouvertures en plein cintre : arcades, porches, clochers.
 * Trou : milieu x, largeur, hauteur, et y s'il ne part pas du sol ; haut : bord supérieur (de droite à gauche) s'il n'est pas droit.
 */
export function percer(f: Fab, L: number, h: number, e: number, trous: Trou[], c: number, x = 0, y = 0, z = 0, haut?: [number, number][]) {
  const s = new THREE.Shape()
  s.moveTo(-L / 2, 0)
  for (const t of trous.filter(t => !t.y).sort((a, b) => a.x - b.x)) {
    const r = t.w / 2, hr = t.h - r
    s.lineTo(t.x - r, 0); s.lineTo(t.x - r, hr); s.absarc(t.x, hr, r, Math.PI, 0, true); s.lineTo(t.x + r, 0)
  }
  s.lineTo(L / 2, 0)
  for (const [u, v] of haut ?? [[L / 2, h], [-L / 2, h]]) s.lineTo(u, v)
  s.closePath()
  for (const t of trous) if (t.y) {
    const r = t.w / 2, hr = t.y + t.h - r, p = new THREE.Path()
    p.moveTo(t.x - r, t.y); p.lineTo(t.x + r, t.y); p.lineTo(t.x + r, hr); p.absarc(t.x, hr, r, 0, Math.PI, false); p.lineTo(t.x - r, t.y)
    s.holes.push(p)
  }
  return plaque(f, s, e, c, x, y, z)
}
/** contour plein (dans le plan xy) épais de e, centré en z */
export function plaque(f: Fab, s: THREE.Shape, e: number, c: number, x = 0, y = 0, z = 0) {
  const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 5 })
  g.translate(0, 0, -e / 2)
  const m = new THREE.Mesh(g, mat(c))
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
  f.add(m)
  return m
}
/** croix de pierre (ou dorée) posée en y ; bras le long de z, ou de x */
export function croix(f: Fab, x: number, y: number, z: number, t = 0.7, axe: 'x' | 'z' = 'z', c = PIERRE_C) {
  const e = 0.07 + t * 0.06
  f.box(e, t, e, c, x, y, z)
  f.piece(axe === 'x' ? t * 0.64 : e, e, axe === 'z' ? t * 0.64 : e, c, x, y + t * 0.66, z)
}
/** fenêtre étroite en plein cintre, encadrée de pierre claire ; volets rouges au besoin (face avant seulement) */
export function baie(f: Fab, x: number, y: number, z: number, face: 'z' | 'x' = 'z', w = 0.26, h = 0.85, m: THREE.Material = matFenetre, volets = 0) {
  f.arche(x, y - 0.07, z, w + 0.2, h - w / 2 + 0.07, 0.07, PIERRE_C, face)
  f.arche(x, y, z, w, h - w / 2, 0.12, m, face)
  if (volets) for (const s of [-1, 1]) {
    const u = s * (w / 2 + 0.17)
    if (face === 'z') f.box(0.2, h - 0.05, 0.05, ROUGE, x + u, y, z + volets * 0.06)
    else f.box(0.05, h - 0.05, 0.2, ROUGE, x + volets * 0.06, y, z + u)
  }
}
/** portail : porte rouge à deux battants, sous des arcs portés par des colonnettes ; regarde +z une fois tourné de rot */
export function portail(f: Fab, x: number, z: number, rot: number, w: number, h: number, o: { y?: number; arcs?: number; marches?: number } = {}) {
  const r = w / 2, hs = h - r, arcs = o.arcs ?? 1, y = o.y ?? 0
  // (un peu en avant : le soubassement des murs passe derrière)
  f.sous(x + Math.sin(rot) * 0.06, y, z + Math.cos(rot) * 0.06, rot, b => {
    b.arche(0, 0, 0, w + 0.2 + arcs * 0.32, hs, 0.1, PIERRE_S)
    for (let k = 0; k < arcs; k++) {
      const R = r + 0.11 + k * 0.17, e = 0.08 + k * 0.07
      b.tore(R, 0.075, k % 2 ? PIERRE_S : PIERRE_C, 0, hs, e, Math.PI)
      for (const s of [-1, 1]) {
        b.cyl(0.06, 0.06, hs, PIERRE_C, s * R, 0, e, 6)
        b.box(0.16, 0.12, 0.17, PIERRE_S, s * R, hs - 0.13, e); b.box(0.16, 0.1, 0.17, PIERRE_S, s * R, 0, e)
      }
    }
    b.arche(0, 0, 0, w, hs, 0.16, ROUGE)
    b.piece(0.03, h * 0.94, 0.02, fonce(ROUGE, 0.55), 0, h * 0.47, 0.085)
    for (const v of [0.24, 0.78]) for (const s of [-1, 1]) b.piece(w * 0.38, 0.05, 0.02, FER, s * w * 0.27, hs * v, 0.088)
    const n = o.marches ?? 0
    for (let k = 0; k < n; k++) b.box(w + 0.7 + k * 0.5, y * (n - k) / n || 0.1, 0.34, PIERRE_S, 0, -y, 0.24 + k * 0.32)
  })
}
/** contrefort à ressaut contre un mur en z, saillant du côté s (±1) ; posé le long de x */
function contrefort(f: Fab, x: number, z: number, h: number, s: number, w = 0.5, p = 0.55) {
  f.box(w, h * 0.6, p, PIERRE_S, x, 0, z + s * p / 2)
  f.box(w * 0.92, h * 0.3, p * 0.56, PIERRE_S, x, h * 0.6, z + s * p * 0.28)
  f.piece(w + 0.08, 0.09, p * 0.62, FAITE, x, h * 0.6 + 0.1, z + s * p * 0.76).rotation.x = s * 0.6
  f.piece(w + 0.02, 0.09, p * 0.74, FAITE, x, h * 0.9 + 0.1, z + s * p * 0.3).rotation.x = s * 0.6
}
/** pierres d'angle claires, en besace */
export function angles(f: Fab, w: number, h: number, d: number, x0 = 0, z0 = 0, y0 = 0) {
  const pas = 0.46
  for (let k = 0; (k + 0.9) * pas <= h; k++) {
    const lx = k % 2 ? 0.56 : 0.3, lz = k % 2 ? 0.3 : 0.56
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      f.piece(lx, pas - 0.05, lz, PIERRE_C, x0 + sx * (w / 2 - lx / 2 + 0.03), y0 + (k + 0.5) * pas, z0 + sz * (d / 2 - lz / 2 + 0.03))
  }
}
/** quelques moellons plus clairs ou plus sombres sur les quatre faces d'un corps de bâtiment */
export function moellons(f: Fab, w: number, h: number, d: number, x0 = 0, z0 = 0, y0 = 0, densite = 0.3) {
  for (const axe of ['z', 'x'] as const) for (const s of [-1, 1]) {
    const L = axe === 'z' ? w : d, n = Math.round(L * h * densite)
    for (let k = 0; k < n; k++) {
      const r = alea(k * 5.7 + s * 3 + L + x0), u = (alea(k * 3.1 + s + h + z0) - 0.5) * (L - 1.3), v = y0 + 0.45 + Math.floor(alea(k * 7.3 + s * 2 + w) * (h - 0.8) / 0.24) * 0.24
      const c = MOELLONS[Math.floor(r * 61) % 3], lg = 0.3 + r * 0.25
      if (axe === 'z') f.piece(lg, 0.18, 0.03, c, x0 + u, v, z0 + s * (d / 2 + 0.005)).castShadow = false
      else f.piece(0.03, 0.18, lg, c, x0 + s * (w / 2 + 0.005), v, z0 + u).castShadow = false
    }
  }
}
/** corniche claire sur modillons, en haut des murs longs */
function corniche(f: Fab, w: number, d: number, y: number, x0 = 0, z0 = 0, pas = 0.62) {
  for (const s of [-1, 1]) {
    f.piece(w + 0.06, 0.13, 0.2, PIERRE_C, x0, y - 0.07, z0 + s * (d / 2 + 0.06))
    for (const u of travees(w - 0.3, pas)) f.piece(0.15, 0.15, 0.17, PIERRE_S, x0 + u, y - 0.21, z0 + s * (d / 2 + 0.06))
  }
}

interface Vaisseau {
  /** longueur (le long de x), largeur et hauteur des murs */
  L: number; l: number; h: number; x?: number; z?: number; hr?: number
  /** écart entre les fenêtres ; contreforts entre elles */
  pas?: number; contreforts?: boolean
  /** rangs de fenêtres des murs longs : hauteur de l'appui, taille, volets, vitraux */
  baies?: { y: number; h: number; w?: number; volets?: boolean; vitraux?: boolean }[]
  /** places sans fenêtre ni contrefort (portes), sur le mur avant (+z) ou arrière */
  libreAvant?: number[]; libreArriere?: number[]
  croix?: boolean
}
/** Corps de bâtiment roman : soubassement, murs, angles, travées, corniche, toit de lauzes et croix des pignons. */
function vaisseau(f: Fab, o: Vaisseau) {
  const { L, l, h } = o, x = o.x ?? 0, z = o.z ?? 0, hr = o.hr ?? l * 0.46, pas = o.pas ?? 1.8
  f.box(L + 0.2, 0.36, l + 0.2, PIERRE_S, x, 0, z)
  f.box(L, h, l, PIERRE, x, 0, z)
  f.plein(x, z, L + 0.2, l + 0.2)
  angles(f, L, h - 0.1, l, x, z, 0.36); moellons(f, L, h, l, x, z); corniche(f, L, l, h, x, z)
  const us = travees(L - 0.7, pas), p = us.length > 1 ? us[1] - us[0] : pas
  for (const s of [-1, 1]) {
    const libre = (s > 0 ? o.libreAvant : o.libreArriere) ?? [], zm = z + s * l / 2
    const ok = (u: number, e: number) => libre.every(v => Math.abs(v - u) > e)
    us.forEach((u, i) => {
      if (ok(u, p * 0.6)) o.baies?.forEach((b, r) => baie(f, x + u, b.y, zm, 'z', b.w ?? 0.28, b.h, b.vitraux ? vitrail(i + r) : matFenetre, b.volets ? s : 0))
      if (o.contreforts && i < us.length - 1 && ok(u + p / 2, p * 0.35)) contrefort(f, x + u + p / 2, zm, h * 0.94, s)
    })
  }
  toit(f, L + 0.44, l + 0.7, hr, x, h, z)
  if (o.croix !== false) for (const s of [-1, 1]) croix(f, x + s * (L / 2 - 0.02), h + hr + 0.08, z, 0.62)
  return { yt: h + hr, hr }
}
/** muret de pierre blonde coiffé de lauzes, horizontal ou vertical */
export function murBlond(f: Fab, x0: number, z0: number, x1: number, z1: number, h = 0.62, ep = 0.32) {
  const L = Math.hypot(x1 - x0, z1 - z0), horiz = Math.abs(z1 - z0) < Math.abs(x1 - x0)
  if (L < 0.1) return
  muret(f, x0, z0, x1, z1, h, PIERRE, ep)
  const n = Math.max(1, Math.round(L / 1.1))
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, c = LAUZES[Math.floor(alea(k * 3.7 + x0 + z1) * 41) % 4]
    f.box(horiz ? L / n - 0.03 : ep + 0.14, 0.09, horiz ? ep + 0.14 : L / n - 0.03, c, x0 + (x1 - x0) * t, h + (k % 2) * 0.02, z0 + (z1 - z0) * t)
  }
}
/** terres des moines : murets tout autour du terrain, barrière rouge entre deux piliers au milieu de la façade */
function clos(f: Fab, W: number, D: number, h = 0.62, porte = 1.7) {
  const x = W / 2 - 0.2, z = D / 2 - 0.2
  murBlond(f, -x, -z, x, -z, h); murBlond(f, -x, -z, -x, z, h); murBlond(f, x, -z, x, z, h)
  for (const s of [-1, 1]) {
    murBlond(f, s * porte / 2, z, s * x, z, h)
    f.box(0.42, h + 0.35, 0.42, PIERRE_C, s * (porte / 2 + 0.1), 0, z); cone(f, 0.38, 0.3, s * (porte / 2 + 0.1), h + 0.35, z, 4, Math.PI / 4)
  }
  // un battant ouvert vers l'intérieur
  f.sous(-porte / 2 + 0.15, 0, z - 0.05, 0.95, b => {
    for (const y of [0.2, 0.45, 0.7]) b.piece(porte * 0.8, 0.09, 0.05, ROUGE, porte * 0.4, y, 0)
    b.piece(porte * 0.86, 0.07, 0.05, ROUGE, porte * 0.4, 0.45, 0.03).rotation.z = 0.5
    for (const u of [0.05, porte * 0.78]) b.box(0.08, 0.85, 0.07, ROUGE, u, 0, 0)
  })
}
/** cyprès */
export function cypres(f: Fab, x: number, z: number, s = 1) {
  f.cyl(0.07 * s, 0.09 * s, 0.4 * s, 0x4a3222, x, 0, z, 5)
  f.cyl(0.3 * s, 0.38 * s, 1.2 * s, 0x2f5236, x, 0.3 * s, z, 7); f.cone(0.31 * s, 1.5 * s, 0x2f5236, x, 1.45 * s, z, 7, 0)
}
export function bancBlond(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, b => { b.box(1.1, 0.1, 0.36, PIERRE_C, 0, 0.32, 0); for (const s of [-1, 1]) b.box(0.16, 0.32, 0.3, PIERRE_S, s * 0.38, 0, 0) })
}
/** cheminée de pierre blonde, avec sa fumée */
function cheminee(f: Fab, x: number, y: number, z: number, h = 1.2, s = 1) {
  f.box(0.42 * s, h, 0.42 * s, PIERRE_S, x, y, z); f.box(0.54 * s, 0.12, 0.54 * s, PIERRE_C, x, y + h - 0.12, z)
  for (const a of [-1, 1]) f.box(0.09 * s, 0.2, 0.42 * s, PIERRE_S, x + a * 0.17 * s, y + h, z)
  f.box(0.56 * s, 0.07, 0.56 * s, FAITE, x, y + h + 0.2, z)
  f.smoke.push(new THREE.Vector3(x, y + h + 0.4, z))
}
/** lanterne de fer accrochée à un mur qui regarde +z */
export function lanterneMur(f: Fab, x: number, y: number, z: number) {
  f.box(0.05, 0.05, 0.34, FER, x, y, z + 0.17)
  f.box(0.17, 0.24, 0.17, matFenetre, x, y - 0.27, z + 0.32); f.cone(0.15, 0.12, FER, x, y - 0.03, z + 0.32, 4)
}
/** puits à margelle, arceau de fer et seau */
function puits(f: Fab, x: number, z: number, s = 1) {
  f.sous(x, 0, z, 0, b => {
    b.cyl(0.78, 0.86, 0.12, PIERRE_S, 0, 0, 0, 8); b.cyl(0.62, 0.66, 0.6, PIERRE, 0, 0.1, 0, 8); b.cyl(0.68, 0.68, 0.1, PIERRE_C, 0, 0.66, 0, 8)
    b.cyl(0.46, 0.46, 0.03, matEau, 0, 0.75, 0, 8)
    b.tore(0.56, 0.035, FER, 0, 0.75, 0, Math.PI)
    for (const u of [-1, 1]) b.cyl(0.035, 0.035, 0.1, FER, u * 0.56, 0.7, 0, 5)
    croix(b, 0, 1.3, 0, 0.34, 'x', FER)
    b.box(0.015, 0.4, 0.015, 0x3a2a1a, 0, 0.92, 0); b.cyl(0.13, 0.1, 0.18, BOIS, 0, 0.78, 0, 7)
  }, s)
  f.plein(x, z, 1.5 * s, 1.5 * s)
}
/** poule (ou oie, plus grande et blanche) */
function poule(f: Fab, x: number, z: number, rot: number, c: number, s = 1) {
  f.sous(x, 0, z, rot, b => {
    b.boule(0.15, c, 0, 0.21, 0).scale.set(1.35, 0.95, 0.9)
    b.boule(0.075, c, 0.2, s > 1.2 ? 0.5 : 0.38, 0)
    if (s > 1.2) b.piece(0.06, 0.26, 0.06, c, 0.17, 0.36, 0)
    b.cone(0.035, 0.09, 0xe09a3a, 0.29, (s > 1.2 ? 0.5 : 0.37) - 0.04, 0, 4).rotation.z = -Math.PI / 2
    if (s < 1.2) b.box(0.07, 0.06, 0.02, 0xb3263a, 0.2, 0.44, 0)
    b.piece(0.12, 0.14, 0.05, fonce(c, 0.8), -0.2, 0.3, 0).rotation.z = 0.5
    for (const u of [-1, 1]) b.box(0.02, 0.12, 0.02, 0xd08a3a, 0, 0, u * 0.05)
  }, s)
}
/** tonneau : debout, ou couché sur le flanc le long de x */
const tonneaux = (f: Fab, x: number, z: number, n = 3) => {
  // pile de tonneaux couchés, retenue par des cales
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) f.sous(x, i * 0.38, z - (n - 1) * 0.22 + j * 0.44 + i * 0.22, 0, b => b.tonneau(0, 0, 0, true))
}
/** plate-bande bordée de bois, pleine de touffes ; motif : teinte des fleurs */
function carre(f: Fab, x: number, z: number, w: number, d: number, k: number, fleurs = true) {
  const b = f.box(w, 0.2, d, TERRE, x, 0, z); b.castShadow = false
  for (const s of [-1, 1]) { f.box(w + 0.08, 0.26, 0.07, BOIS, x, 0, z + s * d / 2); f.box(0.07, 0.26, d + 0.08, BOIS, x + s * w / 2, 0, z) }
  const nx = Math.max(1, Math.floor(w / 0.5)), nz = Math.max(1, Math.floor(d / 0.5)), c = HERBES[k % 4], fl = FLEURS[k % 4]
  rangee(nx, w / nx).forEach((u, i) => rangee(nz, d / nz).forEach((v, j) => {
    const r = alea(i * 3.1 + j * 7.7 + k)
    f.boule(0.17 + r * 0.05, c, x + u, 0.26, z + v).scale.y = 0.8 + r * 0.5
    if (fleurs && r > 0.45) f.boule(0.07, fl, x + u + 0.04, 0.44 + r * 0.1, z + v)
  }))
}

/* ───────── Les bâtiments ───────── */

export const MONASTERE: Record<string, ModeleTerrain> = {
  chapelle_mon(f, _o, _r, lot) {
    // première pierre du monastère : une nef, un chœur plus bas, une abside ; en façade, un clocher-mur à trois cloches.
    // Dessinée le long de x, façade en +x, puis tournée. D'un côté le cimetière des moines, de l'autre un jardin
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, xf = L / 2 - 2.0, nl = L * 0.52, nw = Math.min(5.8, l - 5), h = 4.6, nx = xf - nl / 2
      vaisseau(a, { L: nl, l: nw, h, x: nx, pas: 2.3, contreforts: true, baies: [{ y: 1.7, h: 1.5, w: 0.34, vitraux: true }], croix: false })
      // chœur et abside
      const cl = L * 0.14, cw = nw - 1.0, cx = nx - nl / 2 - cl / 2, xa = cx - cl / 2
      a.box(cl, h - 0.6, cw, PIERRE, cx, 0, 0); a.box(cl, 0.36, cw + 0.2, PIERRE_S, cx, 0, 0); a.plein(cx, 0, cl, cw)
      toit(a, cl + 0.4, cw + 0.6, cw * 0.42, cx, h - 0.6, 0)
      corniche(a, cl, cw, h - 0.6, cx)
      const ra = cw / 2 - 0.15
      a.cyl(ra, ra, h - 1.2, PIERRE, xa, 0, 0, 14); a.cyl(ra + 0.1, ra + 0.1, 0.36, PIERRE_S, xa, 0, 0, 14); a.plein(xa - ra / 2, 0, ra, 2 * ra)
      a.cyl(ra + 0.1, ra + 0.02, 0.16, PIERRE_C, xa, h - 1.36, 0, 14)
      cone(a, ra + 0.3, 1.5, xa, h - 1.2, 0, 14)
      for (const [i, t] of [-0.85, 0, 0.85].entries()) a.sous(xa - Math.cos(t) * ra, 1.3, Math.sin(t) * ra, -Math.PI / 2 + t, b => baie(b, 0, 0, 0, 'z', 0.3, 1.2, vitrail(i)))
      // clocher-mur : le mur de façade monte au-dessus du toit, percé de trois arcades où pendent les cloches
      const lf = nw + 0.5, H = 10.4
      a.sous(xf, 0, 0, Math.PI / 2, b => {
        percer(b, lf, H, 0.7, [{ x: -0.85, y: 7.2, w: 0.95, h: 1.6 }, { x: 0.85, y: 7.2, w: 0.95, h: 1.6 }, { x: 0, y: 9.15, w: 0.8, h: 1.25 }], PIERRE, 0, 0, 0.1,
          [[lf / 2, h + 0.2], [lf / 2 - 0.5, h + 0.9], [1.9, 6.6], [1.9, 9.0], [1.15, 9.0], [1.15, 10.5], [0, 11.3], [-1.15, 10.5], [-1.15, 9.0], [-1.9, 9.0], [-1.9, 6.6], [-lf / 2 + 0.5, h + 0.9], [-lf / 2, h + 0.2]])
        for (const [x, y, s] of [[-0.85, 7.75, 1], [0.85, 7.75, 1], [0, 9.55, 0.85]] as const) {
          b.cyl(0.1 * s, 0.3 * s, 0.46 * s, OR, x, y, 0.1, 9); b.boule(0.07 * s, FER, x, y - 0.02, 0.1); b.piece(0.8, 0.09, 0.12, CHENE, x, y + 0.52 * s, 0.1)
        }
        b.box(4.0, 0.14, 0.9, PIERRE_C, 0, 6.95, 0.1); b.box(2.5, 0.12, 0.86, PIERRE_C, 0, 8.98, 0.1)
        for (const s of [-1, 1]) { b.piece(1.5, 0.1, 0.95, LAUZE, s * 0.6, 10.98, 0.1).rotation.z = -s * 0.61; contrefort(b, s * (lf / 2 - 0.3), 0.4, 4.6, 1, 0.6, 0.6) }
        croix(b, 0, 11.35, 0.1, 0.8, 'x', OR)
        for (const s of [-1, 1]) { b.box(0.76, 0.1, 0.9, LAUZE, s * 1.52, 9.04, 0.1); b.piece(lf / 2 - 1.5, 0.1, 0.95, LAUZE, s * (lf / 4 + 0.75), 6.0, 0.1).rotation.z = -s * 0.9 }
        // portail, baies et petite rose
        portail(b, 0, 0.45, 0, 1.3, 2.5, { arcs: 2 })
        for (let k = 0; k < 2; k++) b.box(2.8 - k * 0.5, 0.12, 0.4, PIERRE_S, 0, k * 0.0, 1.0 - k * 0.3)
        b.box(lf, 0.12, 0.84, PIERRE_C, 0, 3.4, 0.1)
        const rose = b.cyl(0.5, 0.5, 0.1, PIERRE_C, 0, 0, 0, 14); rose.rotation.x = Math.PI / 2; rose.position.set(0, 4.6, 0.46)
        for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3, m = b.cyl(0.13, 0.13, 0.1, vitrail(k), 0, 0, 0, 8); m.rotation.x = Math.PI / 2; m.position.set(Math.cos(t) * 0.27, 4.6 + Math.sin(t) * 0.27, 0.5) }
        const c = b.cyl(0.12, 0.12, 0.1, matsVitrail[2], 0, 0, 0, 8); c.rotation.x = Math.PI / 2; c.position.set(0, 4.6, 0.5)
        for (const s of [-1, 1]) lanterneMur(b, s * 1.35, 2.3, 0.45)
      })
      // cimetière des moines : murets, croix de pierre et lanterne des morts, allumée la nuit
      const zc = nw / 2 + 0.9, zb = l / 2 - 0.2, x0 = -L / 2 + 0.6, x1 = nx + nl * 0.28
      murBlond(a, x0, zb, x1, zb, 0.5, 0.26); murBlond(a, x0, 0.6 + nw / 2, x0, zb, 0.5, 0.26)
      for (let x = x0 + 1.0, i = 0; x < x1 - 1.4; x += 1.35, i++) for (const z of [zc + 0.35, zc + 1.6]) if (alea(x + z) > 0.22) {
        croix(a, x, 0, z, 0.62 + alea(i + z) * 0.25); a.box(0.75, 0.08, 0.34, 0x8fa06a, x + 0.45, 0, z).castShadow = false
      }
      const xl = x1 - 0.5, zl = (zc + zb) / 2 + 0.2
      a.cyl(0.5, 0.56, 0.24, PIERRE_S, xl, 0, zl, 8); a.cyl(0.2, 0.26, 2.7, PIERRE, xl, 0.2, zl, 8); a.cyl(0.3, 0.3, 0.1, PIERRE_C, xl, 2.9, zl, 8)
      a.cyl(0.17, 0.17, 0.42, matFenetre, xl, 3.0, zl, 8); for (let k = 0; k < 4; k++) a.box(0.07, 0.42, 0.07, PIERRE_C, xl + Math.cos(k * 1.571 + 0.785) * 0.24, 3.0, zl + Math.sin(k * 1.571 + 0.785) * 0.24)
      cone(a, 0.36, 0.6, xl, 3.42, zl, 8); croix(a, xl, 4.0, zl, 0.3)
      // jardin : cyprès et banc
      for (const x of [nx + nl * 0.38, nx + nl * 0.08, nx - nl * 0.24]) cypres(a, x, -l / 2 + 0.95, 1.15)
      bancBlond(a, nx + nl * 0.23, -l / 2 + 1.0)
      a.arbre(cx - 0.6, -l / 2 + 1.5, 1.5, 0x5a8a4b)
    })
  },

  abbatiale(f, _o, _r, lot) {
    // grande église romane : nef à bas-côtés, transept, clocher carré à la croisée, chœur entouré d'un déambulatoire et de
    // chapelles rondes. Dessinée le long de x, façade en +x, pour un terrain de 34,9 × 20,4
    const ech = Math.min(1.1, lot.d / 34.9, lot.w / 20.4)
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const h = 8.2, hr = 2.9, xF = 16.0, x1 = 0.6, nx = (xF + x1) / 2, nl = xF - x1, nw = 6.2, bas = 2.6, hb = 4.3, zb = nw / 2 + bas, xT = x1 - 3.1, zT = 9.3
      // nef et bas-côtés
      a.box(nl, h, nw, PIERRE, nx, 0, 0); moellons(a, nl, 2.2, nw, nx, 0, 5.8, 0.4); corniche(a, nl, nw, h, nx)
      a.box(nl, hb, 2 * zb, PIERRE, nx, 0, 0); a.box(nl + 0.2, 0.45, 2 * zb + 0.24, PIERRE_S, nx, 0, 0); moellons(a, nl, hb, 2 * zb, nx); corniche(a, nl, 2 * zb, hb, nx)
      toit(a, nl + 0.5, nw + 0.8, hr, nx, h, 0)
      for (const s of [-1, 1]) {
        pan(a, nl + 0.3, nx, s * (zb + 0.3), hb, s * (nw / 2 - 0.02), hb + 1.75)
        // pignon des bas-côtés, en façade
        a.sous(xF - 0.05, hb, 0, Math.PI / 2, b => plaque(b, new THREE.Shape([[nw / 2, -0.1], [zb, -0.1], [zb, 0.05], [nw / 2, 1.65]].map(([u, v]) => new THREE.Vector2(-s * u, v))), 0.14, PIERRE))
        const us = travees(nl - 0.6, 2.3)
        us.forEach((u, i) => {
          baie(a, nx + u, 1.5, s * zb, 'z', 0.42, 1.7, vitrail(i + s)); baie(a, nx + u, hb + 2.1, s * nw / 2, 'z', 0.36, 1.25, vitrail(i + 1))
          if (i < us.length - 1) { contrefort(a, nx + u + (us[1] - us[0]) / 2, s * zb, hb, s, 0.6, 0.7); a.box(0.4, 2.1, 0.22, PIERRE_S, nx + u + (us[1] - us[0]) / 2, hb + 1.6, s * (nw / 2 + 0.1)) }
        })
      }
      a.plein(nx, 0, nl + 0.2, 2 * zb + 0.4)
      // transept, faîtage en travers
      a.box(6.2, h, 2 * zT, PIERRE, xT, 0, 0); a.box(6.4, 0.45, 2 * zT + 0.2, PIERRE_S, xT, 0, 0); a.plein(xT, 0, 6.4, 2 * zT + 0.2)
      angles(a, 6.2, h - 0.6, 2 * zT, xT, 0, 0.45); moellons(a, 6.2, h, 2 * zT, xT, 0, 0, 0.2)
      a.sous(xT, h, 0, Math.PI / 2, b => { toit(b, 2 * zT + 0.5, 7.0, hr); corniche(b, 2 * zT, 6.2, 0) })
      for (const s of [-1, 1]) {
        croix(a, xT, h + hr + 0.1, s * (zT - 0.05), 0.95, 'x')
        for (const u of [-1.35, 1.35]) baie(a, xT + u, 3.9, s * zT, 'z', 0.55, 2.4, vitrail(s + (u > 0 ? 1 : 0)))
        rose(a, xT, 8.6, s * zT, s > 0 ? 0 : Math.PI, 0.72)
        for (const u of [-2.85, 2.85]) contrefort(a, xT + u, s * zT, h - 0.4, s, 0.7, 0.75)
        // absidiole de chaque bras
        a.cyl(1.35, 1.35, 3.5, PIERRE, xT - 3.1, 0, s * 7.2, 12); a.cyl(1.45, 1.45, 0.45, PIERRE_S, xT - 3.1, 0, s * 7.2, 12); cone(a, 1.6, 1.4, xT - 3.1, 3.5, s * 7.2, 12)
        a.sous(xT - 3.1 - 1.35, 1.2, s * 7.2, -Math.PI / 2, b => baie(b, 0, 0, 0, 'z', 0.34, 1.3, vitrail(s + 2)))
      }
      // porte des moines, côté cloître
      portail(a, xT, -zT, Math.PI, 1.1, 2.2, { arcs: 2 })
      // clocher à la croisée : souche, étage aveugle, étage des cloches ouvert, flèche de lauzes
      const t = 5.4, y1 = h + 1.2, y2 = y1 + 3.0, y3 = y2 + 3.1
      a.box(t + 0.5, 1.7, t + 0.5, PIERRE_S, xT, h + 0.2, 0)
      a.box(t, y2 - y1, t, PIERRE, xT, y1, 0); angles(a, t, y2 - y1, t, xT, 0, y1)
      for (const s of [-1, 1]) for (const u of [-1.3, 0, 1.3]) {
        a.arche(xT + u, y1 + 1.35, s * (t / 2), 0.85, 0.75, 0.1, PIERRE_C); a.arche(xT + u, y1 + 1.4, s * (t / 2), 0.55, 0.65, 0.14, PIERRE_S)
        a.arche(xT + s * t / 2, y1 + 1.35, u, 0.85, 0.75, 0.1, PIERRE_C, 'x'); a.arche(xT + s * t / 2, y1 + 1.4, u, 0.55, 0.65, 0.14, PIERRE_S, 'x')
      }
      a.box(t + 0.35, 0.2, t + 0.35, PIERRE_C, xT, y2 - 0.1, 0)
      const ouv: Trou[] = [-1.25, 1.25].flatMap(u => [-0.42, 0.42].map(v => ({ x: u + v, y: 0.45, w: 0.66, h: 1.9 })))
      for (let k = 0; k < 4; k++) a.sous(xT, y2, 0, k * Math.PI / 2, b => {
        percer(b, t, y3 - y2, 0.5, ouv, PIERRE, 0, 0, t / 2 - 0.25)
        for (const u of [-1.25, 1.25]) { b.cyl(0.07, 0.07, 1.35, PIERRE_C, u, 0.45, t / 2 - 0.1, 6); b.box(0.24, 0.14, 0.3, PIERRE_C, u, 1.75, t / 2 - 0.1); b.tore(0.98, 0.06, PIERRE_C, u, 1.85, t / 2 + 0.01, Math.PI) }
      })
      a.box(t - 0.3, 0.1, t - 0.3, PIERRE_S, xT, y2 + 0.1, 0)
      for (const z of [-0.95, 0.95]) { a.cyl(0.18, 0.62, 0.95, OR, xT, y2 + 0.9, z, 10); a.boule(0.13, FER, xT, y2 + 0.86, z) }
      a.piece(0.2, 0.22, t - 0.6, CHENE, xT, y2 + 2.05, 0)
      a.box(t + 0.4, 0.22, t + 0.4, PIERRE_C, xT, y3 - 0.1, 0)
      for (const s of [-1, 1]) for (const u of rangee(8, 0.68)) { a.piece(0.18, 0.18, 0.2, PIERRE_S, xT + u, y3 - 0.22, s * (t / 2 + 0.08)); a.piece(0.2, 0.18, 0.18, PIERRE_S, xT + s * (t / 2 + 0.08), y3 - 0.22, u) }
      cone(a, (t + 0.9) / Math.SQRT2, 4.0, xT, y3 + 0.1, 0, 4, Math.PI / 4)
      a.boule(0.16, OR, xT, y3 + 4.2, 0, 1); croix(a, xT, y3 + 4.3, 0, 1.2, 'z', OR)
      // chœur, abside et déambulatoire
      const x0 = xT - 3.1, xA = x0 - 3.5, hc = 7.4
      a.box(x0 - xA, hc, 5.8, PIERRE, (x0 + xA) / 2, 0, 0); toit(a, x0 - xA + 0.3, 6.5, 2.5, (x0 + xA) / 2, hc, 0); corniche(a, x0 - xA, 5.8, hc, (x0 + xA) / 2)
      a.cyl(2.9, 2.9, hc - 0.3, PIERRE, xA, 0, 0, 18); a.cyl(3.05, 2.95, 0.2, PIERRE_C, xA, hc - 0.5, 0, 18); cone(a, 3.25, 2.3, xA, hc - 0.3, 0, 18)
      a.box(x0 - xA, 3.7, 9.8, PIERRE, (x0 + xA) / 2, 0, 0); a.cyl(4.9, 4.9, 3.7, PIERRE, xA, 0, 0, 20); a.cyl(5.02, 5.02, 0.45, PIERRE_S, xA, 0, 0, 20)
      a.cyl(5.05, 4.95, 0.18, PIERRE_C, xA, 3.55, 0, 20)
      cone(a, 5.2, 1.5, xA, 3.7, 0, 20, 0, 2.95)
      for (const s of [-1, 1]) pan(a, x0 - xA + 0.1, (x0 + xA) / 2, s * 5.2, 3.7, s * 2.95, 5.2)
      a.plein((x0 + xA) / 2 - 1.5, 0, 6.5, 9.8); a.plein(xA - 3.6, 0, 2.6, 5.5)
      for (const [i, v] of [-1.15, -0.4, 0.4, 1.15].entries()) a.sous(xA - Math.cos(v) * 2.9, 5.45, Math.sin(v) * 2.9, -Math.PI / 2 + v, b => baie(b, 0, 0, 0, 'z', 0.42, 1.3, vitrail(i)))
      for (const [i, v] of [-1.0, 0, 1.0].entries()) {
        const px = xA - Math.cos(v) * 4.9, pz = Math.sin(v) * 4.9, r = 1.3
        a.cyl(r, r, 2.9, PIERRE, px, 0, pz, 12); a.cyl(r + 0.1, r + 0.1, 0.45, PIERRE_S, px, 0, pz, 12); cone(a, r + 0.22, 1.3, px, 2.9, pz, 12)
        a.sous(px - Math.cos(v) * r, 0.95, pz + Math.sin(v) * r, -Math.PI / 2 + v, b => baie(b, 0, 0, 0, 'z', 0.32, 1.15, vitrail(i + 1)))
      }
      for (const [i, v] of [-0.5, 0.5].entries()) a.sous(xA - Math.cos(v) * 4.9, 1.1, Math.sin(v) * 4.9, -Math.PI / 2 + v, b => baie(b, 0, 0, 0, 'z', 0.36, 1.5, vitrail(i + 2)))
      // façade : pignon, trois portails, trois baies et la grande rose ; parvis de quelques marches
      a.sous(xF, 0, 0, Math.PI / 2, b => {
        const lf = nw + 0.5
        percer(b, lf, h, 0.7, [], PIERRE, 0, 0, 0, [[lf / 2, h + 0.3], [0, h + hr + 0.75], [-lf / 2, h + 0.3]])
        for (const s of [-1, 1]) {
          b.piece(Math.hypot(lf / 2, hr + 0.45) + 0.2, 0.14, 0.9, PIERRE_C, s * lf / 4, h + 0.36 + (hr + 0.45) / 2, 0).rotation.z = -s * Math.atan2(hr + 0.45, lf / 2)
          contrefort(b, s * (lf / 2 - 0.1), 0.3, h, 1, 0.8, 0.8); contrefort(b, s * (zb - 0.25), 0, hb, 1, 0.6, 0.6)
          portail(b, s * (nw / 2 + bas / 2 - 0.05), 0.04, 0, 1.1, 2.1, { arcs: 1 })
          lanterneMur(b, s * 1.95, 2.9, 0.35)
        }
        b.box(lf + 0.1, 0.16, 0.86, PIERRE_C, 0, 4.25, 0)
        portail(b, 0, 0.36, 0, 1.9, 3.5, { arcs: 4 })
        for (const [i, u] of [-1.5, 0, 1.5].entries()) baie(b, u, 4.8, 0.36, 'z', 0.5, i === 1 ? 1.9 : 1.6, vitrail(i))
        rose(b, 0, 8.55, 0.36, 0, 1.05)
        croix(b, 0, h + hr + 0.7, 0, 1.2, 'x', OR)
        for (let k = 0; k < 3; k++) b.box(8.6 - k * 0.7, 0.11 * (k + 1), 0.36, PIERRE_S, 0, 0, 1.5 - k * 0.34)
      })
      // jardins le long de la nef : tilleuls, buis et bancs
      for (const s of [-1, 1]) {
        for (const x of [4.2, 8.6, 13.0]) a.arbre(x, s * 8.5, 1.55, s > 0 ? 0x4d7d45 : 0x5a8a4b)
        for (const x of [6.4, 10.8]) bancBlond(a, x, s * 8.7)
        for (const x of [2.4, 14.9]) a.boule(0.5, BUIS, x, 0.35, s * 8.3, 1)
        cypres(a, -14.3, s * 7.6, 1.5); cypres(a, -11.6, s * 8.7, 1.3)
      }
    }, ech)
  },

  cloitre(f, _o, _r, lot) {
    // une cour entourée de galeries : arcades sur colonnettes, toits de lauzes qui penchent vers le jardin, un puits au milieu
    const R = Math.min(lot.w, lot.d) / 2 - 0.25, r = R - 2.3, hm = 3.0, ha = 2.2
    for (let k = 0; k < 4; k++) f.sous(0, 0, 0, k * Math.PI / 2, b => {
      // mur extérieur : un passage au milieu des côtés avant et arrière
      const passage = k % 2 === 0
      percer(b, 2 * R, hm, 0.4, passage ? [{ x: 0, w: 1.5, h: 2.15 }] : [], PIERRE, 0, 0, R - 0.2)
      for (const s of passage ? [-1, 1] : []) b.plein(s * (R + 0.75) / 2, R - 0.2, R - 0.75, 0.4, hm)
      if (!passage) b.plein(0, R - 0.2, 2 * R, 0.4, hm)
      else { b.tore(0.83, 0.08, PIERRE_C, 0, 1.4, R, Math.PI); for (const s of [-1, 1]) b.box(0.18, 1.4, 0.16, PIERRE_C, s * 0.84, 0, R) }
      for (const u of travees(2 * R - 1.2, 2.4, passage ? [0] : [], 1.2)) b.box(0.5, hm - 0.2, 0.16, PIERRE_S, u, 0, R + 0.05)
      b.box(2 * R + 0.04, 0.16, 0.5, PIERRE_C, 0, hm - 0.18, R - 0.2)
      if (!passage) b.box(2 * R + 0.1, 0.3, 0.5, PIERRE_S, 0, 0, R - 0.2)
      else for (const s of [-1, 1]) b.box(R - 0.95, 0.3, 0.5, PIERRE_S, s * (R + 0.95) / 2, 0, R - 0.2)
      // arcade sur le jardin : mur bahut, colonnettes jumelées, une entrée au milieu
      const n = 2 * Math.floor((2 * r - 1.5) / 2 / 0.95), pas = (2 * r - 1.5) / n, trous: Trou[] = [{ x: 0, w: 1.15, h: 1.75 }]
      for (let i = 0; i < n / 2; i++) for (const s of [-1, 1]) trous.push({ x: s * (0.75 + (i + 0.5) * pas), y: 0.42, w: pas - 0.2, h: 1.3 })
      percer(b, 2 * r + 0.3, ha, 0.26, trous, PIERRE, 0, 0, r)
      for (let i = 0; i <= n / 2; i++) for (const s of [-1, 1]) for (const e of [-1, 1]) {
        const u = s * (0.75 + i * pas)
        b.cyl(0.055, 0.06, 0.78, PIERRE_C, u, 0.46, r + e * 0.13, 6); b.box(0.2, 0.11, 0.16, PIERRE_C, u, 1.22, r + e * 0.13)
      }
      for (const s of [-1, 1]) b.plein(s * (r + 0.6) / 2, r, r - 0.6, 0.3)
      b.box(2 * r + 0.4, 0.1, 0.42, PIERRE_C, 0, ha - 0.02, r)
      // toit de la galerie : il penche vers le jardin, coupé en biais aux angles
      const z0 = r - 0.38, z1 = R + 0.22
      pan(b, 2 * z0, 0, z0, ha + 0.06, z1, hm + 0.5, true, z1 - z0)
      b.piece(2 * R + 0.5, 0.14, 0.4, FAITE, 0, hm + 0.52, R + 0.1)
    })
    // sol des galeries, allées en croix, quatre carrés d'herbe bordés de buis, le puits
    const s0 = f.box(2 * R - 0.4, 0.05, 2 * R - 0.4, GRAVIER, 0, 0, 0); s0.castShadow = false
    const q = (r - 0.2 - 0.75) / 2
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * (0.75 + q), cz = sz * (0.75 + q)
      f.box(2 * q - 0.3, 0.1, 2 * q - 0.3, 0x6f8f4d, cx, 0, cz).castShadow = false
      for (const s of [-1, 1]) { f.box(2 * q, 0.34, 0.26, BUIS, cx, 0, cz + s * (q - 0.13)); f.box(0.26, 0.34, 2 * q, BUIS, cx + s * (q - 0.13), 0, cz) }
      if (sx * sz > 0) f.arbre(cx, cz, 0.95, sx > 0 ? 0x5a8a4b : 0x4d7d45)
      else for (let k = 0; k < 5; k++) f.boule(0.15, FLEURS[(k + (sx > 0 ? 1 : 0)) % 4], cx + Math.cos(k * 1.26) * 0.55, 0.22, cz + Math.sin(k * 1.26) * 0.55)
    }
    puits(f, 0, 0)
  },

  dortoir_moines(f, _o, _r, lot) { dortoir(f, lot.w, lot.d, false) },
  dortoir_nonnes(f, _o, _r, lot) { dortoir(f, lot.w, lot.d, true) },

  scriptorium(f, _o, _r, lot) {
    // salle de copie à l'étage, éclairée par de hautes fenêtres serrées ; tourelle d'escalier ; devant, un lutrin et son livre
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, bl = L - 3.6, bw = Math.min(l - 1.5, 4.3), x = -0.9, h = 4.5
      vaisseau(a, { L: bl, l: bw, h, x, pas: 1.15, baies: [{ y: 0.75, h: 0.7, w: 0.24 }, { y: 2.3, h: 1.55, w: 0.46 }] })
      const xf = x + bl / 2
      portail(a, xf, -0.5, Math.PI / 2, 0.85, 1.75, { arcs: 2 })
      for (const z of [-1.15, -0.35, 0.45]) baie(a, xf, 2.5, z, 'x', 0.42, z === -0.35 ? 1.75 : 1.4)
      rose(a, xf, h + 0.75, -0.0, Math.PI / 2, 0.36)
      // tourelle d'escalier, coiffée d'un cône
      const xt = xf + 0.15, zt = bw / 2 - 0.35
      a.cyl(0.85, 0.9, h + 1.1, PIERRE, xt, 0, zt, 12); a.cyl(0.98, 0.98, 0.36, PIERRE_S, xt, 0, zt, 12); a.cyl(0.95, 0.88, 0.16, PIERRE_C, xt, h + 0.95, zt, 12); a.plein(xt, zt, 1.7, 1.7)
      cone(a, 1.1, 2.0, xt, h + 1.1, zt, 12); croix(a, xt, h + 3.05, zt, 0.4)
      for (const [k, y] of [1.3, 2.5, 3.7].entries()) a.sous(xt + Math.sin(0.9 + k * 0.5) * 0.85, y, zt + Math.cos(0.9 + k * 0.5) * 0.85, 0.9 + k * 0.5, b => baie(b, 0, 0, 0, 'z', 0.16, 0.5))
      cheminee(a, x - bl * 0.28, h + 1.0, -0.7, 1.5, 0.9)
      // lutrin de pierre, livre ouvert, banc
      const xl = L / 2 - 1.0, zl = -l / 2 + 1.2
      a.cyl(0.12, 0.2, 0.85, PIERRE_C, xl, 0, zl, 6); a.piece(0.5, 0.06, 0.62, CHENE, xl, 0.98, zl).rotation.z = -0.45
      for (const s of [-1, 1]) a.piece(0.4, 0.05, 0.27, 0xf2ead6, xl, 1.03, zl + s * 0.14).rotation.set(s * 0.12, 0, -0.45)
      bancBlond(a, L / 2 - 1.0, l / 2 - 0.9, Math.PI / 2)
    })
  },

  tresorerie(f, _o, _r, lot) {
    // petite tour forte : murs épais, talus, fentes, porte ferrée à laquelle on monte par quelques marches
    const t = Math.min(lot.w, lot.d) - 1.5, h = 5.6, z = -0.35
    f.box(t + 0.5, 0.5, t + 0.5, PIERRE_S, 0, 0, z); f.box(t + 0.25, 0.6, t + 0.25, PIERRE_S, 0, 0.4, z)
    f.box(t, h, t, PIERRE, 0, 0, z); angles(f, t, h - 1.0, t, 0, z, 0.95); moellons(f, t, h, t, 0, z); f.plein(0, z, t + 0.5, t + 0.5)
    for (const s of [-1, 1]) for (const u of [-1, 1]) { contrefort(f, u * (t / 2 - 0.3), z + s * t / 2, h * 0.8, s, 0.6, 0.45) }
    f.box(t + 0.16, 0.14, t + 0.16, PIERRE_C, 0, 3.5, z)
    for (const s of [-1, 1]) {
      baie(f, 0, 4.1, z + s * t / 2, 'z', 0.2, 0.8); baie(f, s * t / 2, 4.1, z, 'x', 0.2, 0.8)
      baie(f, s * t / 2, 1.9, z, 'x', 0.16, 0.7)
      for (const u of rangee(6, t / 6)) { f.piece(0.18, 0.2, 0.2, PIERRE_S, u, h - 0.2, z + s * (t / 2 + 0.07)); f.piece(0.2, 0.2, 0.18, PIERRE_S, s * (t / 2 + 0.07), h - 0.2, z + u) }
    }
    f.box(t + 0.36, 0.2, t + 0.36, PIERRE_C, 0, h - 0.1, z)
    cone(f, (t + 0.9) / Math.SQRT2, 2.5, 0, h + 0.1, z, 4, Math.PI / 4); f.boule(0.12, OR, 0, h + 2.7, z, 1); croix(f, 0, h + 2.75, z, 0.6, 'x', OR)
    portail(f, 0, z + t / 2 + 0.16, 0, 0.8, 1.7, { arcs: 1, y: 0.5 })
    for (let k = 0; k < 3; k++) f.box(1.5 - k * 0.1, 0.17 * (3 - k), 0.32, PIERRE_S, 0, 0, z + t / 2 + 0.4 + k * 0.3)
    for (const y of [0.85, 1.25, 1.65]) f.piece(0.82, 0.07, 0.03, FER, 0, y, z + t / 2 + 0.26)
    f.boule(0.07, OR, 0.2, 1.3, z + t / 2 + 0.28)
    lanterneMur(f, 0.95, 2.4, z + t / 2)
    // coffre
    f.box(0.7, 0.34, 0.42, CHENE, -t / 2 + 0.2, 0, lot.d / 2 - 0.55); f.box(0.72, 0.12, 0.44, BOIS_F, -t / 2 + 0.2, 0.34, lot.d / 2 - 0.55); f.box(0.1, 0.48, 0.46, OR, -t / 2 + 0.2, 0, lot.d / 2 - 0.55)
  },

  ermitage(f, _o, _r, lot) {
    // cabane de pierre de l'ermite : un toit de lauzes, une croix, un foyer, quelques légumes
    const w = Math.min(lot.w - 0.7, 2.0), d = 1.55, z = -lot.d / 2 + 0.25 + d / 2, h = 1.25
    f.box(w, h, d, PIERRE, 0, 0, z); f.box(w + 0.14, 0.25, d + 0.14, PIERRE_S, 0, 0, z); moellons(f, w, h, d, 0, z, 0, 1.2); f.plein(0, z, w, d)
    toit(f, w + 0.4, d + 0.5, 0.95, 0, h, z); croix(f, w / 2, h + 1.0, z, 0.5)
    portail(f, 0.25, z + d / 2, 0, 0.5, 1.05, { arcs: 0 }); baie(f, -0.5, 0.5, z + d / 2, 'z', 0.2, 0.45)
    cheminee(f, -w / 2 + 0.3, h + 0.2, z - 0.3, 0.9, 0.65)
    lanterneMur(f, 0.75, 1.05, z + d / 2)
    carre(f, -lot.w / 2 + 0.65, lot.d / 2 - 0.55, 0.9, 0.6, 1, false)
    rondins(f, lot.w / 2 - 0.5, lot.d / 2 - 0.45, 2, 0.6)
  },

  enclos_mon(f, _o, rnd, lot) {
    // basse-cour des moines : bergerie, poulailler et pigeonnier rond ; poules, oies, chèvres et moutons, une mare
    const W = lot.w, D = lot.d
    clos(f, W, D, 0.85, 2.2)
    // bergerie au fond
    const bw = W * 0.42, bx = -W / 2 + bw / 2 + 1.1, bz = -D / 2 + 2.6
    vaisseau(f, { L: bw, l: 3.0, h: 2.1, x: bx, z: bz, hr: 1.5, pas: 1.7, baies: [{ y: 0.95, h: 0.5, w: 0.22 }], libreAvant: [-bw * 0.22, bw * 0.22] })
    for (const s of [-1, 1]) portail(f, bx + s * bw * 0.22, bz + 1.5, 0, 1.2, 1.65, { arcs: 0 })
    // pigeonnier
    const px = W / 2 - 3.0, pz = -D / 2 + 3.0
    f.cyl(1.35, 1.5, 4.4, PIERRE, px, 0, pz, 14); f.cyl(1.62, 1.62, 0.35, PIERRE_S, px, 0, pz, 14); f.cyl(1.55, 1.42, 0.18, PIERRE_C, px, 2.9, pz, 14); f.plein(px, pz, 2.7, 2.7)
    cone(f, 1.75, 2.0, px, 4.4, pz, 14); f.cyl(0.35, 0.35, 0.5, PIERRE_C, px, 6.2, pz, 8); cone(f, 0.5, 0.5, px, 6.7, pz, 8); croix(f, px, 7.15, pz, 0.35)
    for (let k = 0; k < 9; k++) { const t = k * 0.7; f.sous(px + Math.sin(t) * 1.4, 3.35 + (k % 2) * 0.35, pz + Math.cos(t) * 1.4, t, b => b.arche(0, 0, 0, 0.18, 0.12, 0.08, NOIR)) }
    f.sous(px, 0, pz + 1.46, 0, b => portail(b, 0, 0, 0, 0.6, 1.25, { arcs: 1 }))
    for (const [x, y, z] of [[px + 0.9, 5.0, pz + 0.9], [px - 0.3, 5.25, pz + 1.0]]) { f.boule(0.12, 0xf2efe8, x, y, z).scale.set(1.5, 0.9, 0.9) }
    // poulailler de planches sur pieds, et son échelle
    f.sous(W / 2 - 2.3, 0, D / 2 - 4.6, -Math.PI / 2, b => {
      for (const x of [-0.7, 0.7]) for (const z of [-0.45, 0.45]) b.box(0.1, 0.5, 0.1, CHENE, x, 0, z)
      b.box(1.7, 0.95, 1.2, BOIS, 0, 0.5, 0); toit(b, 2.0, 1.7, 0.6, 0, 1.45, 0, BOIS); b.arche(-0.35, 0.6, 0.6, 0.4, 0.35, 0.06, NOIR); b.box(0.5, 0.5, 0.05, ROUGE, 0.4, 0.7, 0.61)
      b.piece(0.34, 0.05, 1.0, BOIS_F, -0.35, 0.3, 1.0).rotation.x = 0.55
    })
    f.plein(W / 2 - 2.3, D / 2 - 4.6, 1.3, 1.8)
    // mare et ses oies
    const mx = -W / 2 + 4.0, mz = D / 2 - 4.6, m = f.cyl(1.5, 1.6, 0.04, matEau, mx, 0.02, mz, 12); m.castShadow = false; m.scale.set(1.35, 1, 1)
    for (let k = 0; k < 8; k++) { const t = k * 0.79 + 0.2; rocher(f, mx + Math.cos(t) * 2.2, 0.03, mz + Math.sin(t) * 1.65, 0.22 + rnd(k) * 0.12, PIERRE_S) }
    for (let k = 0; k < 4; k++) poule(f, mx - 2.2 + k * 0.75, mz + 2.2 + rnd(k) * 0.5, rnd(k + 3) * 6, 0xf4f1ea, 1.45)
    for (let k = 0; k < 13; k++) poule(f, W / 2 - 6.4 + rnd(k + 9) * 4.2, D / 2 - 7.2 + rnd(k + 21) * 5.4, rnd(k + 5) * 6, [0xa8562c, 0xf0e8d8, 0x3a2e28, 0xc88a44][k % 4])
    for (let k = 0; k < 5; k++) animal(f, -W / 2 + 2.2 + rnd(k + 31) * (W * 0.5), -D / 2 + 6.2 + rnd(k + 41) * 3.4, rnd(k + 51) * 6, 'chevre', [0x8a7055, 0xe8e2d6, 0x5a4a3c][k % 3])
    for (let k = 0; k < 5; k++) animal(f, 1.2 + rnd(k + 61) * (W * 0.32), -D / 2 + 6.4 + rnd(k + 71) * 3.2, rnd(k + 81) * 6, 'mouton')
    abreuvoir(f, 0.2, 0.8, 0.2); botte(f, bx + bw / 2 + 1.0, bz + 0.6); botte(f, bx + bw / 2 + 1.1, bz + 1.1, 0, 0.5); botte(f, bx + bw / 2 + 1.0, bz + 0.8, 0.3, 0.2)
    f.arbre(-W / 2 + 1.6, 1.6, 1.4, 0x4d7d45); f.arbre(W / 2 - 1.5, 1.2, 1.2, 0x5a8a4b)
  },

  ferme_baies(f, _o, rnd, lot) {
    // arbustes à baies palissés en rangs, groseilles et mûres ; une cabane de pierre, des paniers pleins
    const W = lot.w, D = lot.d
    clos(f, W, D)
    const cw = 2.4, cx = -W / 2 + 0.7 + cw / 2, cz = -D / 2 + 1.6
    f.box(cw, 1.45, 1.8, PIERRE, cx, 0, cz); f.box(cw + 0.14, 0.28, 1.94, PIERRE_S, cx, 0, cz); moellons(f, cw, 1.4, 1.8, cx, cz, 0, 0.7); toit(f, cw + 0.4, 2.4, 1.0, cx, 1.45, cz); croix(f, cx + cw / 2, 2.5, cz, 0.4)
    portail(f, cx + 0.35, cz + 0.9, 0, 0.6, 1.15, { arcs: 0 }); baie(f, cx - 0.55, 0.6, cz + 0.9, 'z', 0.22, 0.5); f.plein(cx, cz, cw, 1.8)
    let k = 0
    for (let z = -D / 2 + 1.5; z < D / 2 - 1.9; z += 1.5) {
      const a = z < cz + 1.6 ? cx + cw / 2 + 0.7 : -W / 2 + 0.9, b = W / 2 - 0.9
      for (let x = a; x < b + 0.01; x += (b - a) / Math.round((b - a) / 1.9)) f.box(0.07, 0.95, 0.07, CHENE, x, 0, z)
      for (const y of [0.45, 0.85]) f.box(b - a, 0.03, 0.03, BOIS_F, (a + b) / 2, y, z)
      for (let x = a + 0.4; x < b - 0.2; x += 0.72, k++) {
        f.boule(0.33 + rnd(k) * 0.06, HERBES[k % 2 ? 0 : 3], x, 0.45, z).scale.set(1, 1.15, 0.85)
        const c = BAIES[Math.floor(z * 10) % 2 === 0 ? 0 : 1]
        for (let j = 0; j < 3; j++) f.cone(0.085, 0.13, c, x + Math.cos(j * 2.1 + k) * 0.27, 0.3 + (j % 2) * 0.26, z + Math.sin(j * 2.1 + k) * 0.28, 3, k)
      }
    }
    for (const [x, z, c] of [[1.5, D / 2 - 1.0, 0], [2.1, D / 2 - 1.2, 1], [-1.9, D / 2 - 1.1, 0]] as const) {
      f.cyl(0.26, 0.2, 0.24, 0xa07a4a, x, 0, z, 8); f.boule(0.2, BAIES[c], x, 0.26, z, 1).scale.y = 0.5
    }
  },

  ferme_herbes(f, _o, _r, lot) {
    // jardin des simples : seize carrés bordés de bois, allées de gravier, une fontaine au milieu, un séchoir à herbes
    const W = lot.w, D = lot.d
    clos(f, W, D)
    f.box(W - 1.0, 0.04, D - 1.0, GRAVIER, 0, 0, 0).castShadow = false
    const iw = W - 1.6, id = D - 1.6, n = 4, cw = iw / n - 0.75, cd = id / n - 0.75
    let k = 0
    for (const x of rangee(n, iw / n)) for (const z of rangee(n, id / n)) {
      k++
      if (Math.abs(x) < iw / n && Math.abs(z) < id / n) continue
      if (z > id / 2 - id / n && Math.abs(x) < iw / n && Math.abs(x) < 1.2) continue
      carre(f, x, z, cw, cd, k)
    }
    // fontaine ronde à vasque
    f.cyl(1.35, 1.45, 0.5, PIERRE, 0, 0, 0, 10); f.cyl(1.48, 1.48, 0.1, PIERRE_C, 0, 0.46, 0, 10); f.cyl(1.2, 1.2, 0.03, matEau, 0, 0.52, 0, 10); f.plein(0, 0, 2.7, 2.7)
    f.cyl(0.16, 0.24, 1.1, PIERRE_C, 0, 0.45, 0, 8); f.cyl(0.6, 0.25, 0.2, PIERRE_C, 0, 1.45, 0, 10); f.cyl(0.5, 0.5, 0.02, matEau, 0, 1.65, 0, 10); croix(f, 0, 1.62, 0, 0.5, 'x')
    // séchoir : bouquets pendus à une perche, sous un petit toit
    f.sous(W / 2 - 1.7, 0, -D / 2 + 1.1, 0, b => {
      for (const x of [-1.0, 1.0]) for (const z of [-0.4, 0.4]) b.box(0.1, 1.5, 0.1, CHENE, x, 0.2, z)
      toit(b, 2.6, 1.4, 0.5, 0, 1.7, 0, CHENE); b.box(2.0, 0.05, 0.05, BOIS, 0, 1.45, 0)
      for (let i = 0; i < 7; i++) b.cone(0.11, 0.42, i % 3 ? HERBES[i % 4] : FLEURS[0], -0.84 + i * 0.28, 1.02, 0, 5, 0).rotation.x = Math.PI
    })
  },

  champ_chou(f, _o, rnd, lot) {
    // rangs de choux pommés, au cordeau ; murets de pierre blonde, épouvantail en robe de moine
    const { L, rangs, devant } = potager(f, lot.w, lot.d)
    let k = 0
    for (const z of rangs) for (const x of rangee(Math.floor(2 * L / 0.98), 0.98)) {
      if (rnd(k++) < 0.05) continue
      const s = 0.85 + rnd(k + 7) * 0.3
      f.boule(0.32 * s, CHOUX[k % 2 ? 0 : 2], x, 0.22, z).scale.set(1.15, 0.62, 1.15)
      f.boule(0.2 * s, CHOUX[1], x, 0.38, z)
    }
    moineDePaille(f, L * 0.4, (rangs[2] + rangs[3]) / 2)
    charrette(f, -L * 0.6, devant, 0.06, CHOUX[0])
  },

  champ_navet(f, _o, rnd, lot) {
    // rangs de navets : fanes vertes, racine blanche et violette qui affleure (ils tiennent l'hiver)
    const { L, rangs, devant } = potager(f, lot.w, lot.d)
    let k = 0
    for (const z of rangs) for (const x of rangee(Math.floor(2 * L / 0.82), 0.82)) {
      if (rnd(k++) < 0.06) continue
      f.boule(0.15, k % 3 ? 0xeee6ea : 0x9a5f94, x, 0.16, z)
      for (const a of [-0.45, 0.45]) f.cone(0.12, 0.4 + rnd(k + 3) * 0.14, FANES[k % 2], x + a * 0.2, 0.22, z, 4, k).rotation.z = -a
    }
    moineDePaille(f, -L * 0.36, (rangs[3] + rangs[4]) / 2)
    for (const [x, z] of [[L * 0.6, devant], [L * 0.6 + 0.8, devant + 0.15]]) { f.cyl(0.3, 0.24, 0.28, 0xa07a4a, x, 0, z, 8); for (let j = 0; j < 4; j++) f.boule(0.12, j % 2 ? 0xeee6ea : 0x9a5f94, x + Math.cos(j * 1.6) * 0.13, 0.32, z + Math.sin(j * 1.6) * 0.13) }
  },

  grange_mon(f, _o, _r, lot) {
    // grange à provisions : murs bas, immense toit de lauzes, porche pour les charrettes
    const W = lot.w - 0.9, D = Math.min(lot.d - 3.4, 9.6), z = -lot.d / 2 + 0.6 + D / 2, h = 2.7, hr = D * 0.44
    vaisseau(f, { L: W, l: D, h, z, hr, pas: 2.0, contreforts: true, baies: [{ y: 1.1, h: 0.95, w: 0.16 }], libreAvant: [0] })
    // porche en avancée, pignon vers l'avant, grande porte rouge
    const pw = 3.9, pd = 1.5, zp = z + D / 2 + pd / 2 - 0.1
    f.box(pw, 3.5, pd, PIERRE, 0, 0, zp); f.box(pw + 0.2, 0.36, pd + 0.2, PIERRE_S, 0, 0, zp); angles(f, pw, 3.1, pd, 0, zp, 0.36); f.plein(0, zp, pw, pd)
    f.sous(0, 3.5, zp - 1.1, Math.PI / 2, b => toit(b, pd + 2.9, pw + 0.6, 1.9)); croix(f, 0, 5.4, zp + pd / 2 - 0.05, 0.7, 'x')
    portail(f, 0, zp + pd / 2 + 0.02, 0, 2.4, 3.0, { arcs: 2 }); f.arche(0, 3.75, zp + pd / 2, 0.36, 0.34, 0.1, NOIR)
    for (const s of [-1, 1]) for (const y of [h + 0.8, h + 1.9]) f.arche(s * (W / 2), y, z, 0.4, 0.5, 0.1, NOIR, 'x')
    const za = lot.d / 2 - 0.9
    charrette(f, -W * 0.3, za, 0.1, PAILLE); for (const [x, e] of [[W * 0.24, 0.95], [W * 0.36, 0.8]]) meule(f, x, za - 0.1, e)
    for (let k = 0; k < 5; k++) sac(f, W * 0.13 + (k % 3) * 0.32, za - 0.1 + Math.floor(k / 3) * 0.3)
    f.tonneau(-pw / 2 - 0.5, zp + 0.3); f.caisse(-pw / 2 - 1.0, zp + 0.35)
  },

  cuisine_mon(f, _o, _r, lot) {
    // cuisine ronde à la façon des grandes abbayes : un foyer dans chaque absidiole, un haut toit pointu de lauzes
    // et une forêt de cheminées ; derrière, le cellier
    const R = Math.min(lot.w / 2 - 0.85, 2.15), z0 = lot.d / 2 - R - 1.55, h = 3.1
    f.cyl(R, R, h, PIERRE, 0, 0, z0, 8).rotation.y = Math.PI / 8; f.cyl(R + 0.12, R + 0.12, 0.36, PIERRE_S, 0, 0, z0, 8).rotation.y = Math.PI / 8
    f.cyl(R + 0.12, R + 0.02, 0.18, PIERRE_C, 0, h - 0.18, z0, 8).rotation.y = Math.PI / 8; f.plein(0, z0, 2 * R, 2 * R)
    cone(f, R + 0.3, 3.7, 0, h, z0, 8, Math.PI / 8, 0.42)
    f.cyl(0.4, 0.44, 0.8, PIERRE_C, 0, h + 3.7, z0, 8); for (let k = 0; k < 4; k++) f.sous(Math.sin(k * 1.571) * 0.4, h + 3.85, z0 + Math.cos(k * 1.571) * 0.4, k * 1.571, b => b.arche(0, 0, 0, 0.2, 0.3, 0.08, NOIR))
    cone(f, 0.6, 0.8, 0, h + 4.5, z0, 8); croix(f, 0, h + 5.25, z0, 0.4, 'x'); f.smoke.push(new THREE.Vector3(0, h + 4.6, z0))
    for (const t of [Math.PI / 2, -Math.PI / 2, 0.79, -0.79, 2.36, -2.36]) {
      const x = Math.sin(t) * R * 0.98, z = z0 + Math.cos(t) * R * 0.98, r = 0.62
      f.cyl(r, r + 0.04, 2.1, PIERRE, x, 0, z, 9); cone(f, r + 0.16, 1.1, x, 2.1, z, 9, 0, 0.16)
      f.cyl(0.15, 0.17, 0.75, PIERRE_S, x, 3.1, z, 6); cone(f, 0.23, 0.3, x, 3.9, z, 6)
      if (Math.abs(t) < 2) f.smoke.push(new THREE.Vector3(x, 4.2, z))
    }
    portail(f, 0, z0 + R * 0.93, 0, 0.85, 1.75, { arcs: 2 })
    // cellier
    const cl = lot.d - 2 * R - 3.2, cw = Math.min(lot.w - 1.4, 4.0)
    if (cl > 2) f.sous(0, 0, -lot.d / 2 + 0.5 + cl / 2, Math.PI / 2, b => {
      vaisseau(b, { L: cl, l: cw, h: 2.5, hr: 1.7, pas: 1.7, baies: [{ y: 1.1, h: 0.6, w: 0.22 }] })
    })
    f.tonneau(-lot.w / 2 + 0.5, lot.d / 2 - 0.6); f.tonneau(-lot.w / 2 + 0.95, lot.d / 2 - 0.5); rondins(f, lot.w / 2 - 0.85, lot.d / 2 - 0.55, 3, 1.0)
  },

  refectoire(f, _o, _r, lot) {
    // grande salle des repas : hautes fenêtres, contreforts, la chaire du lecteur en saillie ; devant, le lavabo des moines
    const W = lot.w - 0.9, D = Math.min(lot.d * 0.46, 5.8), z = -lot.d / 2 + 0.75 + D / 2, h = 4.4, zf = z + D / 2
    vaisseau(f, { L: W, l: D, h, z, pas: 1.9, contreforts: true, baies: [{ y: 1.4, h: 2.1, w: 0.42 }], libreAvant: [-W * 0.3, W * 0.2] })
    portail(f, -W * 0.3, zf, 0, 1.15, 2.3, { arcs: 2 }); baie(f, -W * 0.3, 2.95, zf, 'z', 0.36, 0.9)
    // chaire du lecteur : petite tourelle en encorbellement, à trois fenêtres
    f.cyl(0.95, 0.35, 0.8, PIERRE_S, W * 0.2, 1.1, zf, 8); f.cyl(0.95, 0.95, 1.7, PIERRE, W * 0.2, 1.9, zf, 8); f.cyl(1.05, 0.98, 0.14, PIERRE_C, W * 0.2, 3.5, zf, 8); cone(f, 1.15, 1.1, W * 0.2, 3.62, zf, 8)
    for (const t of [-0.8, 0, 0.8]) f.sous(W * 0.2 + Math.sin(t) * 0.9, 2.2, zf + Math.cos(t) * 0.9, t, b => baie(b, 0, 0, 0, 'z', 0.26, 0.95))
    cheminee(f, W * 0.36, h + 1.2, z - 0.5, 1.9)
    for (const s of [-1, 1]) rose(f, s * W / 2, h + 0.95, z, s * Math.PI / 2, 0.4)
    // lavabo : pavillon à six arcades autour d'une vasque
    const lx = W * 0.02, lz = lot.d / 2 - 2.3
    f.cyl(1.75, 1.85, 0.16, PIERRE_S, lx, 0, lz, 6); f.cyl(0.8, 0.5, 0.65, PIERRE_C, lx, 0.16, lz, 10); f.cyl(0.7, 0.7, 0.03, matEau, lx, 0.8, lz, 10); f.cyl(0.1, 0.12, 0.7, PIERRE_C, lx, 0.8, lz, 6)
    for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3; f.sous(lx, 0.16, lz, t, b => percer(b, 1.8, 1.95, 0.22, [{ x: 0, w: 1.3, h: 1.65 }], PIERRE, 0, 0, 1.5)) }
    cone(f, 2.1, 1.5, lx, 2.1, lz, 6, Math.PI / 6); croix(f, lx, 3.55, lz, 0.4, 'x'); f.plein(lx, lz, 3.0, 2.8)
    tablee(f, W * 0.3, lot.d / 2 - 1.4, 0.1); tablee(f, W * 0.3, lot.d / 2 - 2.8, 0)
    bancBlond(f, -W * 0.42, lot.d / 2 - 1.6, Math.PI / 2); f.arbre(W / 2 - 0.4, lot.d / 2 - 0.9, 1.2, 0x5a8a4b)
  },

  hospice(f, _o, _r, lot) {
    // maison des malades et des voyageurs : salle à étage, galerie d'arcades où l'on attend, cour plantée de simples
    const W = lot.w - 0.9, D = Math.min(lot.d * 0.36, 4.6), z = -lot.d / 2 + 0.75 + D / 2, h = 4.4, zf = z + D / 2, g = 1.9
    vaisseau(f, { L: W, l: D, h, z, pas: 1.55, baies: [{ y: 3.0, h: 0.85, volets: true }], croix: true })
    // galerie
    const n = 7, pas = (W - 0.6) / n
    percer(f, W, 2.35, 0.34, rangee(n, pas).map(x => ({ x, w: pas - 0.42, h: 1.95 })), PIERRE, 0, 0, zf + g)
    for (const s of [-1, 1]) { f.sous(s * (W / 2 - 0.17), 0, zf + g / 2, Math.PI / 2, b => percer(b, g, 2.35, 0.34, [{ x: 0, w: 1.0, h: 1.85 }], PIERRE)) }
    for (const x of rangee(n + 1, pas)) { f.cyl(0.12, 0.13, 1.15, PIERRE_C, x, 0, zf + g + 0.14, 7); f.box(0.36, 0.14, 0.34, PIERRE_C, x, 1.12, zf + g + 0.1); f.plein(x, zf + g, 0.4, 0.4) }
    pan(f, W + 0.4, 0, zf + g + 0.45, 2.3, zf - 0.02, 2.95)
    portail(f, 0, zf, 0, 1.0, 1.95, { arcs: 1 })
    for (const x of [-W * 0.32, W * 0.32]) { baie(f, x, 0.8, zf, 'z', 0.3, 0.8); f.box(1.5, 0.3, 0.4, CHENE, x, 0.0, zf + 0.5) }
    cheminee(f, -W * 0.36, h + 0.9, z - 0.5, 1.7); cheminee(f, W * 0.36, h + 0.9, z - 0.5, 1.7)
    // petit clocheton sur le faîte
    const yc = h + D * 0.46 - 0.25
    f.box(0.8, 1.0, 0.8, PIERRE, 0, yc, z); for (const s of [-1, 1]) { f.arche(0, yc + 0.25, z + s * 0.4, 0.34, 0.35, 0.08, NOIR); f.arche(s * 0.4, yc + 0.25, z, 0.34, 0.35, 0.08, NOIR, 'x') }
    cone(f, 0.78, 0.95, 0, yc + 1.0, z, 4, Math.PI / 4); croix(f, 0, yc + 1.9, z, 0.5, 'x', OR)
    // cour : croix de pierre, simples, bancs, muret ouvert au milieu
    const zc = (zf + g + lot.d / 2) / 2 + 0.3, zm = lot.d / 2 - 0.25
    for (const s of [-1, 1]) {
      murBlond(f, s * 1.3, zm, s * (W / 2 + 0.2), zm, 0.5, 0.28); murBlond(f, s * (W / 2 + 0.2), zf + g + 0.4, s * (W / 2 + 0.2), zm, 0.5, 0.28)
      carre(f, s * W * 0.3, zc + 0.5, W * 0.22, 0.95, s > 0 ? 2 : 4); carre(f, s * W * 0.3, zc - 1.0, W * 0.22, 0.95, s > 0 ? 3 : 1)
      bancBlond(f, s * 1.55, zc - 0.9, Math.PI / 2)
    }
    lanterneMur(f, 0.95, 2.1, zf + g + 0.17); lanterneMur(f, -0.95, 2.1, zf + g + 0.17)
  },

  distillerie(f, _o, _r, lot) {
    // atelier des spiritueux : sous un porche d'arcades, l'alambic de cuivre et son feu ; fûts, bûches et paniers de fruits
    const W = lot.w - 0.9, D = Math.min(lot.d * 0.4, 5.0), z = -lot.d / 2 + 0.75 + D / 2, h = 3.1, zf = z + D / 2
    vaisseau(f, { L: W, l: D, h, z, pas: 1.8, baies: [{ y: 1.2, h: 0.95 }], libreAvant: [-W * 0.3, 0, W * 0.16, W * 0.32] })
    portail(f, -W * 0.3, zf, 0, 1.1, 2.0, { arcs: 2 })
    for (const u of [-W * 0.12, W * 0.12, W * 0.36]) cheminee(f, u, h + 1.2, z - 0.4, 1.9)
    // porche
    const pw = W * 0.52, px = W / 2 - pw / 2, pd = 3.2, zp = zf + pd
    percer(f, pw, 2.6, 0.36, [-1, 1].map(s => ({ x: s * pw / 4, w: pw / 2 - 0.65, h: 2.15 })), PIERRE, px, 0, zp)
    for (const s of [-1, 1]) f.sous(px + s * (pw / 2 - 0.18), 0, zf + pd / 2, Math.PI / 2, b => percer(b, pd, 2.6, 0.36, [{ x: 0, w: 2.0, h: 2.1 }], PIERRE))
    for (const x of [px - pw / 2 + 0.2, px, px + pw / 2 - 0.2]) f.plein(x, zp, 0.5, 0.5)
    pan(f, pw + 0.4, px, zp + 0.45, 2.55, zf - 0.02, 3.35)
    // alambic : chaudière, chapiteau, col de cygne, serpentin dans son fût
    const ax = px - 0.6, az = zf + 2.0
    f.cyl(0.75, 0.8, 0.5, PIERRE_S, ax, 0, az, 10); f.box(0.45, 0.28, 0.2, matBraise, ax, 0.04, az + 0.7)
    f.boule(0.66, CUIVRE, ax, 1.0, az, 1).scale.y = 0.9; f.cyl(0.18, 0.34, 0.5, CUIVRE, ax, 1.45, az, 8); f.boule(0.26, CUIVRE, ax, 2.0, az, 1)
    f.piece(1.5, 0.12, 0.12, CUIVRE, ax + 0.75, 1.82, az).rotation.z = -0.32
    f.cyl(0.5, 0.44, 1.1, BOIS, ax + 1.6, 0, az, 10); for (const y of [0.2, 0.85]) f.cyl(0.52, 0.52, 0.06, FER, ax + 1.6, y, az, 10)
    f.tore(0.3, 0.05, CUIVRE, ax + 1.6, 1.12, az).rotation.x = Math.PI / 2; f.piece(0.3, 0.06, 0.06, CUIVRE, ax + 1.6, 0.25, az + 0.55).rotation.y = Math.PI / 2
    f.vase(ax + 1.6, az + 0.85, 1.2, 0x8a9a8a)
    // cour
    const za = lot.d / 2 - 1.1
    tonneaux(f, -W * 0.34, za, 3); tonneaux(f, -W * 0.22, za, 3)
    rondins(f, -W / 2 + 0.9, zf + 1.2, 4, 1.2)
    for (const [k, x] of [W * 0.08, W * 0.16, W * 0.24].entries()) { f.cyl(0.3, 0.24, 0.28, 0xa07a4a, x, 0, za + 0.2, 8); f.boule(0.24, BAIES[k % 2], x, 0.3, za + 0.2, 1).scale.y = 0.5 }
    charrette(f, W * 0.4, za + 0.1, 0.1, 0x8a5a32)
  },

  chai(f, _o, _r, lot) {
    // caves jumelles : deux longues nefs basses côte à côte, pignons vers l'avant et grandes portes rondes ; fûts et pressoir
    const W = lot.w - 0.8, D = lot.d - 4.4, l = W / 2, z = -lot.d / 2 + 0.6 + D / 2, h = 2.4, hr = 2.1, zf = z + D / 2
    for (const s of [-1, 1]) f.sous(s * l / 2, 0, z, -Math.PI / 2, a => {
      vaisseau(a, { L: D, l: l - 0.02, h, hr, pas: 2.1, contreforts: true, baies: [{ y: 1.1, h: 0.55, w: 0.2 }] })
      portail(a, D / 2, 0, Math.PI / 2, 2.0, 2.45, { arcs: 2 }); a.arche(D / 2, h + 0.55, 0, 0.5, 0.4, 0.1, NOIR, 'x')
    })
    // chéneau entre les deux toits
    f.box(0.5, 0.2, D + 0.3, FAITE, 0, h + 0.02, z)
    cheminee(f, -l / 2 + 0.9, h + 0.9, z - D * 0.3, 1.5, 0.9)
    const za = lot.d / 2 - 1.5
    tonneaux(f, 0, zf + 0.9, 3)
    for (const [x, zz] of [[-W * 0.42, zf + 0.7], [-W * 0.38, zf + 1.2], [W * 0.43, zf + 0.7]]) f.tonneau(x, zz)
    // pressoir à vis
    f.sous(-W * 0.27, 0, za, 0, b => {
      b.box(1.7, 0.2, 1.4, PIERRE_S, 0, 0, 0); b.cyl(0.52, 0.52, 0.7, BOIS, 0, 0.3, 0, 12); for (const y of [0.42, 0.8]) b.cyl(0.55, 0.55, 0.06, FER, 0, y, 0, 12)
      for (const s of [-1, 1]) b.box(0.18, 1.9, 0.2, CHENE, s * 0.75, 0.2, 0)
      b.box(1.9, 0.24, 0.26, CHENE, 0, 1.95, 0); b.cyl(0.08, 0.08, 1.0, FER, 0, 1.0, 0, 8); b.cyl(0.46, 0.46, 0.1, CHENE, 0, 1.02, 0, 12)
      b.piece(1.8, 0.07, 0.07, BOIS_F, 0, 1.55, 0).rotation.y = 0.5
    })
    f.plein(-W * 0.27, za, 1.8, 1.4)
    charrette(f, W * 0.26, za + 0.1, 0.05); for (const u of [-0.3, 0.3]) f.tonneau(W * 0.26 + u, za + 0.1, 0.44)
  },
}

/** rose : oculus cerclé de pierre, pétales de vitrail ; regarde +z une fois tournée de rot */
function rose(f: Fab, x: number, y: number, z: number, rot: number, r: number) {
  f.sous(x, y, z, rot, b => {
    const disque = (rr: number, e: number, c: number | THREE.Material, u = 0, v = 0, n = 10) => { const m = b.cyl(rr, rr, e, c, 0, 0, 0, n); m.rotation.x = Math.PI / 2; m.position.set(u, v, 0) }
    disque(r, 0.12, PIERRE_C, 0, 0, 16)
    for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; disque(r * 0.2, 0.2, vitrail(k % 2), Math.cos(t) * r * 0.64, Math.sin(t) * r * 0.64, 7) }
    disque(r * 0.34, 0.2, matsVitrail[2])
    b.tore(r, 0.06 + r * 0.04, PIERRE_S, 0, 0, 0.05)
  })
}
/** dortoir : long corps à étage, une petite fenêtre à volets rouges par cellule, entrée sur le pignon ;
 * les nonnes ont une loggia d'arcades et des fleurs, les moines un porche et un banc */
function dortoir(f: Fab, w: number, d: number, nonnes: boolean) {
  f.sous(0, 0, 0, -Math.PI / 2, a => {
    const bl = d - 3.4, bw = Math.min(w - 1.4, 4.4), h = 4.2, x = -d / 2 + 0.6 + bl / 2, xf = x + bl / 2
    vaisseau(a, { L: bl, l: bw, h, x, pas: 1.25, baies: [{ y: 0.95, h: 0.6, w: 0.22 }, { y: 2.75, h: 0.75, w: 0.28, volets: true }] })
    a.box(bl + 0.08, 0.12, bw + 0.1, PIERRE_C, x, 2.15, 0)
    for (const u of [-0.28, 0.28]) cheminee(a, x + bl * u, h + bw * 0.46 - 0.75, 0.75, 1.4, 0.85)
    rose(a, xf, h + 0.85, 0, Math.PI / 2, 0.34)
    if (nonnes) {
      // loggia : deux étages d'arcades sous un toit en avancée
      const p = 1.5
      a.sous(xf + p, 0, 0, Math.PI / 2, b => {
        percer(b, bw, 3.9, 0.28, [...[-1, 0, 1].map(u => ({ x: u * 1.28, w: 0.95, h: 1.75 })), ...[-1, 0, 1].map(u => ({ x: u * 1.28, y: 2.5, w: 0.95, h: 1.15 }))], PIERRE)
        b.box(bw + 0.1, 0.12, 0.4, PIERRE_C, 0, 2.1, 0)
        for (const u of [-1.28, 0, 1.28]) { b.box(0.8, 0.16, 0.2, BOIS_F, u, 2.42, 0.2); for (let k = 0; k < 4; k++) b.boule(0.09, FLEURS[(k + (u > 0 ? 1 : 0)) % 4], u - 0.28 + k * 0.19, 2.63, 0.2) }
      })
      for (const s of [-1, 1]) { a.box(p, 3.9, 0.28, PIERRE, xf + p / 2, 0, s * (bw / 2 - 0.14)); a.plein(xf + p / 2, s * (bw / 2 - 0.14), p, 0.3) }
      a.box(p, 0.14, bw, CHENE, xf + p / 2, 2.12, 0)
      a.sous(xf + p / 2, 3.9, 0, Math.PI / 2, b => pan(b, bw + 0.5, 0, p / 2 + 0.4, 0, -p / 2, 0.55))
      portail(a, xf, 0, Math.PI / 2, 0.85, 1.75, { arcs: 1 }); for (const u of [-1.2, 1.2]) baie(a, xf, 2.6, u, 'x', 0.26, 0.8)
    } else {
      // porche sur deux colonnes
      for (const s of [-1, 1]) { a.cyl(0.13, 0.15, 1.75, PIERRE_C, xf + 1.1, 0.1, s * 0.95, 8); a.box(0.4, 0.14, 0.4, PIERRE_C, xf + 1.1, 1.8, s * 0.95); a.box(0.46, 0.14, 0.46, PIERRE_S, xf + 1.1, 0, s * 0.95); a.plein(xf + 1.1, s * 0.95, 0.4, 0.4) }
      a.box(0.3, 0.2, 2.4, CHENE, xf + 1.1, 1.94, 0); toit(a, 1.7, 2.9, 0.95, xf + 0.75, 2.12, 0); croix(a, xf + 1.45, 3.1, 0, 0.45)
      portail(a, xf, 0, Math.PI / 2, 0.9, 1.8, { arcs: 1 }); for (const u of [-1.35, 1.35]) baie(a, xf, 2.75, u, 'x', 0.28, 0.75, matFenetre, 1)
      bancBlond(a, xf + 0.5, -bw / 2 + 0.45, Math.PI / 2)
    }
    const xl = d / 2 - 0.7
    if (nonnes) { carre(a, xl, -w / 2 + 1.1, 0.8, 1.5, 3); carre(a, xl, w / 2 - 1.1, 0.8, 1.5, 4) }
    else { cypres(a, xl, -w / 2 + 0.8, 1.0); cypres(a, xl, w / 2 - 0.8, 1.0) }
  })
}
/** terre labourée en sillons dans son clos ; renvoie les rangs (en z) et leur demi-longueur */
function potager(f: Fab, w: number, d: number) {
  clos(f, w, d)
  const L = w / 2 - 1.1, n = Math.floor((d - 3.6) / 1.1) + 1, rangs = rangee(n, 1.1).map(z => z - 0.55)
  f.box(2 * L + 0.6, 0.06, n * 1.1 + 0.2, TERRE, 0, 0, -0.55).castShadow = false
  for (const z of rangs) f.box(2 * L + 0.4, 0.16, 0.66, fonce(TERRE, 0.86), 0, 0, z).castShadow = false
  return { L, rangs, devant: d / 2 - 1.3 }
}
/** épouvantail en vieille robe de moine */
function moineDePaille(f: Fab, x: number, z: number) {
  mannequin(f, x, z)
  f.cyl(0.18, 0.34, 0.85, 0x6b4a30, x, 0.3, z, 7); f.piece(0.7, 0.16, 0.16, 0x6b4a30, x, 0.95, z); f.cone(0.22, 0.34, 0x6b4a30, x, 1.12, z, 7, 0)
}
