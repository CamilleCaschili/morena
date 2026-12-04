/*
 * L'abbaye autour des bâtiments du monastère : le mur d'enceinte, la porterie tournée vers le village, le parvis, les allées
 * de gravier, les chemins des terres, le chemin du village avec son pont de pierre, et la terrasse de l'ermitage.
 * L'enceinte grandit avec le monastère. Elle suit le quadrillage des cases (carte.ts, ABBAYE) ; un coin (a, b) du quadrillage
 * est en (a − 0,5 ; b − 0,5) cases, et une allée est une suite d'arêtes « ha,b » (vers l'est) et « va,b » (vers le sud).
 * Distances en mètres, sauf dans les modèles (en unités de 1,6 m, comme les bâtiments).
 */
import * as THREE from 'three'
import { ABBAYE, PARVIS, CASE_ERMITAGE, dansAbbaye, horsVallee } from '../logic/carte'
import { casesDe, cleCase, monastique, terrainDe, type Case, type Plan } from '../logic/plan'
import { Fab, ECHELLE, FER, fusionner } from './batiments'
import { OR } from './accessoires'
import {
  PIERRE, PIERRE_S, PIERRE_C, ROUGE, GRAVIER, CHENE, FAITE, angles, baie, bancBlond, cone, croix, lanterneMur, moellons, murBlond, percer, plaque, toit,
} from './monastere'
import { S, ajouterLigne, fusionLignes, relierIlots, adoucir, croiserRiviere, distRiviereLisse } from './terrain'
import type { Reseau, Rect } from './habitants'

type Bati = Plan['bat'][number] & { fini: boolean }
/** l'ermitage, sur sa terrasse au bas de la pente */
export const perche = (x: { id: string; c: Case }) => x.id === 'ermitage' && x.c[0] === CASE_ERMITAGE[0] && x.c[1] === CASE_ERMITAGE[1]
type Pt = [number, number]
const U = 1 / ECHELLE
const X = (a: number) => (a - 0.5) * S
/** mur : hauteur, épaisseur, retrait derrière le bord des cases (une allée passe devant) */
const HAUT = 2.2, EP = 0.56, RETRAIT = 1.35
/** axe de la porterie, du parvis et de la porte de l'église */
const AXE = 9 * S
/** façade de la porterie */
const X_PORTE = X(ABBAYE.i0) + 0.75
/** terrasse de l'ermitage : hauteur */
export const Y_ERMITAGE = 2.45

export interface Abbaye {
  /** enceinte, porterie, parvis, allées et terrasse de l'ermitage */
  g: THREE.Group
  pont: THREE.Group
  /** chemins de terre à dessiner, et largeur de chacun */
  chemins: { pts: Pt[]; l: number }[]
  /** chemin du village, d'un bout à l'autre : les autres chemins peuvent s'y brancher */
  route: Pt[]
  /** l'enceinte, les pièces de terre : les chemins les contournent, la forêt s'en écarte */
  emprises: { x: number; z: number; hx: number; hz: number }[]
  /** lanternes de la porterie, allumées la nuit */
  lanternes: [number, number, number][]
  /** où marchent moines et nonnes ; les galeries du cloître ; la porte de leurs dortoirs */
  reseau: Reseau; cloitre: Reseau
  moines: string[]; nonnes: string[]
  /** route des pèlerins, des plaines à la porte de l'église, quand elle est bâtie */
  pelerins: Reseau | null
  /** devant la cabane de l'ermite */
  ermite: Rect | null
  /** hauteur où l'on marche sur le pont, la terrasse et son escalier (−∞ ailleurs) */
  marche: (x: number, z: number) => number
  /** garde-corps du pont et de la terrasse : on ne passe pas au travers */
  gardes: { x: number; z: number; r: number }[]
}

/* ───────── Porterie ───────── */

/** Porterie : passage voûté entre deux loges, une chambre au-dessus, un petit clocher ; regarde +z. */
function porterie(f: Fab) {
  const W = 4.5, D = 2.6, H = 3.75, w = 1.65, h = 2.1, hs = h - w / 2
  for (const s of [-1, 1]) {
    percer(f, W, H, 0.3, [{ x: 0, w, h }], PIERRE, 0, 0, s * (D / 2 - 0.15))
    f.box(0.3, H, D - 0.6, PIERRE, s * (W / 2 - 0.15), 0, 0)
    f.box(0.14, h + 0.1, D - 0.5, PIERRE_S, s * (w / 2 + 0.07), 0, 0)
    f.plein(s * (w + W) / 4, 0, (W - w) / 2, D)
    // arcs du portail et leurs colonnettes
    for (const [k, R] of [w / 2 + 0.06, w / 2 + 0.24].entries()) {
      f.tore(R, 0.09, k ? PIERRE_S : PIERRE_C, 0, hs, s * (D / 2 + 0.02 - k * 0.04), Math.PI)
      for (const u of [-1, 1]) f.cyl(0.075, 0.075, hs, k ? PIERRE_S : PIERRE_C, u * R, 0, s * (D / 2 + 0.02 - k * 0.04), 6)
    }
    for (const u of [-1, 1]) f.box(0.46, 0.12, 0.24, PIERRE_C, u * (w / 2 + 0.16), hs - 0.12, s * (D / 2 + 0.02))
    f.box(W + 0.12, 0.13, 0.12, PIERRE_C, 0, 2.42, s * (D / 2 + 0.04))
    for (const u of [-1.5, 1.5]) baie(f, u, 2.78, s * D / 2, 'z', 0.28, 0.66, undefined, s)
    // porte à deux battants, rabattus contre les murs du passage
    f.sous(s * (w / 2 - 0.02), 0, D / 2 - 0.35, 0, b => {
      const p = new THREE.Shape(); p.moveTo(0, 0); p.lineTo(w / 2, 0); p.lineTo(w / 2, h - 0.04); p.absarc(w / 2, hs, w / 2 - 0.04, Math.PI / 2, Math.PI, false); p.closePath()
      const m = plaque(b, p, 0.07, ROUGE); m.rotation.y = s > 0 ? Math.PI / 2 + 0.12 : Math.PI / 2 - 0.12
      for (const v of [0.35, 1.0]) { const q = b.piece(w * 0.42, 0.06, 0.1, FER, 0, v, -w * 0.21); q.rotation.y = m.rotation.y }
    })
  }
  for (let k = 0; k < 6; k++) f.box(w, 0.12, 0.14, CHENE, 0, h - 0.02, (k - 2.5) * 0.34)
  f.box(w + 0.2, 0.08, D - 0.6, PIERRE_S, 0, h + 0.1, 0)
  angles(f, W, H - 0.1, D)
  moellons(f, W, 1.5, D, 0, 0, 2.15, 0.7)
  // saint patron dans sa niche, au-dessus du portail ; une fenêtre côté parvis
  f.arche(0, 2.6, D / 2, 0.52, 0.62, 0.07, PIERRE_C); f.arche(0, 2.66, D / 2 + 0.02, 0.38, 0.55, 0.07, 0x6a5c48)
  f.cyl(0.07, 0.12, 0.5, PIERRE_C, 0, 2.68, D / 2 + 0.1, 7); f.boule(0.08, PIERRE_C, 0, 3.24, D / 2 + 0.1, 1); f.tore(0.12, 0.015, OR, 0, 3.26, D / 2 + 0.07)
  baie(f, 0, 2.78, -D / 2, 'z', 0.3, 0.66)
  f.box(W + 0.14, 0.14, D + 0.14, PIERRE_C, 0, H - 0.12, 0)
  toit(f, W + 0.5, D + 0.7, 1.35, 0, H, 0)
  for (const s of [-1, 1]) croix(f, s * (W / 2), H + 1.42, 0, 0.55)
  // petit clocher-mur sur le faîte, avec la cloche qui annonce les visiteurs
  percer(f, 0.95, 1.2, 0.3, [{ x: 0, y: 0.35, w: 0.46, h: 0.62 }], PIERRE, 0, H + 1.15, 0, [[0.475, 0.95], [0, 1.4], [-0.475, 0.95]])
  f.cyl(0.07, 0.17, 0.24, OR, 0, H + 1.66, 0, 9); f.box(0.5, 0.05, 0.06, CHENE, 0, H + 1.9, 0)
  for (const s of [-1, 1]) f.piece(0.74, 0.07, 0.46, FAITE, s * 0.27, H + 2.36, 0).rotation.z = -s * 0.76
  croix(f, 0, H + 2.55, 0, 0.6, 'x')
  for (const s of [-1, 1]) lanterneMur(f, s * 1.5, 2.05, D / 2)
  lanterneMur(f, 1.5, 2.05, -D / 2 - 0.32)
}

/* ───────── Pont de pierre ───────── */

/** pont en dos d'âne : longueur, largeur, hauteur du tablier au milieu ; arches de rayon R */
const PONT = { L: 13, l: 3.1, H: 1.75, R: 1.18 }
/** hauteur du tablier à u mètres du milieu */
function dos(u: number) {
  const v = Math.min(1, Math.abs(u) / (PONT.L / 2)), e = 0.4, m = Math.sqrt(1 + e * e)
  return PONT.H * (m - Math.sqrt(v * v + e * e)) / (m - e)
}
/** Petit pont roman à deux arches, en pierre blonde ; le long de x, en mètres. */
function pontDePierre() {
  const f = new Fab(3), { L, l, R } = PONT, n = 18
  const us = Array.from({ length: n + 1 }, (_, k) => -L / 2 + L * k / n)
  // bande qui suit le tablier, de la hauteur bas à la hauteur haut au-dessus de lui
  const bande = (bas: number | null, haut: number, trous = false) => {
    const s = new THREE.Shape()
    s.moveTo(-L / 2, (bas ?? -0.2) + 0); us.forEach(u => s.lineTo(u, dos(u) + haut))
    if (bas === null) s.lineTo(L / 2, -0.2); else [...us].reverse().forEach(u => s.lineTo(u, dos(u) + bas))
    s.closePath()
    if (trous) for (const c of [-1, 1]) {
      const p = new THREE.Path(), x = c * (R + 0.36)
      p.moveTo(x - R, -0.1); p.lineTo(x + R, -0.1); p.lineTo(x + R, 0.05); p.absarc(x, 0.05, R, 0, Math.PI, false); p.lineTo(x - R, -0.1)
      s.holes.push(p)
    }
    return s
  }
  plaque(f, bande(null, 0, true), l, PIERRE)
  plaque(f, bande(-0.02, 0.03), l - 0.6, GRAVIER).castShadow = false
  for (const s of [-1, 1]) {
    plaque(f, bande(-0.1, 0.62), 0.3, PIERRE, 0, 0, s * (l / 2 - 0.13))
    plaque(f, bande(0.62, 0.74), 0.42, PIERRE_C, 0, 0, s * (l / 2 - 0.13))
    for (const c of [-1, 1]) {
      // claveaux clairs autour de chaque arche
      const x = c * (R + 0.36)
      for (let k = 0; k < 9; k++) {
        const a = (k + 0.5) * Math.PI / 9
        f.piece(0.45, 0.36, 0.12, k % 2 ? PIERRE_C : PIERRE_S, x + Math.cos(a) * (R + 0.14), 0.05 + Math.sin(a) * (R + 0.14), s * (l / 2 + 0.03)).rotation.z = a - Math.PI / 2
      }
      // bornes aux deux bouts
      f.box(0.5, 1.0, 0.5, PIERRE_S, c * (L / 2 + 0.1), 0, s * (l / 2 - 0.13)); cone(f, 0.42, 0.32, c * (L / 2 + 0.1), 1.0, s * (l / 2 - 0.13), 4, Math.PI / 4)
    }
    // avant-bec de la pile
    f.cyl(0.5, 0.56, 0.95, PIERRE_S, 0, -0.1, s * (l / 2 + 0.05), 4); f.cone(0.5, 0.42, PIERRE_C, 0, 0.85, s * (l / 2 + 0.05), 4, 0)
  }
  croix(f, 0, PONT.H + 0.72, -(l / 2 - 0.13), 1.15, 'x')
  fusionner(f.g)
  return f.g
}

/* ───────── Parvis, enceinte ───────── */

/** grande croix de pierre sur ses marches */
function calvaire(f: Fab, x: number, z: number) {
  for (const [k, r] of [1.15, 0.85, 0.58].entries()) f.cyl(r, r + 0.04, 0.16, k % 2 ? PIERRE_C : PIERRE_S, x, k * 0.16, z, 8)
  f.box(0.5, 0.5, 0.5, PIERRE, x, 0.48, z); f.box(0.6, 0.1, 0.6, PIERRE_C, x, 0.98, z)
  f.cyl(0.11, 0.15, 1.3, PIERRE_C, x, 1.08, z, 8)
  croix(f, x, 2.36, z, 1.0, 'z'); f.tore(0.24, 0.045, PIERRE_S, x, 3.02, z).rotation.y = Math.PI / 2
  f.plein(x, z, 2.1, 2.1)
}
/** pilier coiffé d'une pyramide de lauzes */
function pilier(f: Fab, x: number, z: number, c = 0.62, h = HAUT * U + 0.3) {
  f.box(c, h, c, PIERRE, x, 0, z); f.box(c + 0.1, 0.2, c + 0.1, PIERRE_S, x, 0, z); f.box(c + 0.1, 0.09, c + 0.1, PIERRE_C, x, h, z)
  cone(f, c * 0.78, 0.4, x, h + 0.09, z, 4, Math.PI / 4)
}
/** bande plate au sol, en mètres */
function dalle(f: Fab, x0: number, z0: number, x1: number, z1: number, c = GRAVIER, y = 0.018) {
  if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return
  const g = new THREE.PlaneGeometry((x1 - x0) * U, (z1 - z0) * U).rotateX(-Math.PI / 2)
  const m = f.box(1, 1, 1, c); m.geometry.dispose(); m.geometry = g
  m.position.set((x0 + x1) / 2 * U, y * U, (z0 + z1) / 2 * U); m.castShadow = false
}

/* ───────── Ermitage ───────── */

/** Terrasse de pierre accrochée au bas de la pente, son parapet et l'escalier qui y monte ; renvoie la hauteur de marche. */
function terrasse(f: Fab, t: { x0: number; x1: number; z0: number; z1: number }) {
  const x0 = t.x0 * S + 0.1, x1 = t.x1 * S, z0 = t.z0 * S, z1 = t.z1 * S, Y = Y_ERMITAGE
  const bloc = (ax: number, az: number, bx: number, bz: number, bas: number, haut: number, c: number) =>
    f.box((bx - ax) * U, (haut - bas) * U, (bz - az) * U, c, (ax + bx) / 2 * U, bas * U, (az + bz) / 2 * U)
  bloc(x0, z0, x1, z1, -0.6, Y - 0.04, PIERRE)
  bloc(x0 + 0.1, z0 + 0.1, x1, z1 - 0.1, Y - 0.06, Y, GRAVIER).castShadow = false
  // moellons du mur de soutènement
  for (let k = 0; k < 26; k++) {
    const r = Math.sin(k * 41.7) * 0.5 + 0.5, u = z0 + 0.4 + (z1 - z0 - 0.8) * ((k * 0.618) % 1), v = 0.5 + Math.floor(r * 5) * 0.36
    bloc(x0 - 0.04, u - 0.25, x0 + 0.1, u + 0.25, v, v + 0.28, k % 2 ? PIERRE_S : PIERRE_C).castShadow = false
  }
  // escalier le long du mur : il monte vers le sud et débouche sur la terrasse
  const l = 1.15, n = 7, bas = 1.0, pas = 0.32, zb = z0 + 0.1
  for (let k = 0; k < n; k++) {
    const h = bas + (Y - bas) * (k + 1) / n
    bloc(x0 - l, zb + k * pas, x0, zb + (k + 1) * pas, -0.6, h - 0.05, PIERRE_S); bloc(x0 - l - 0.03, zb + k * pas - 0.03, x0, zb + (k + 1) * pas, h - 0.05, h, PIERRE_C)
  }
  const zh = zb + n * pas
  bloc(x0 - l, zh, x0 + 0.05, zh + 1.2, -0.6, Y, PIERRE_S)
  // parapet, ouvert devant le palier
  const gardes: Abbaye['gardes'] = []
  const parapet = (ax: number, az: number, bx: number, bz: number) => {
    bloc(ax, az, bx, bz, Y, Y + 0.6, PIERRE); bloc(ax - 0.05, az - 0.05, bx + 0.05, bz + 0.05, Y + 0.6, Y + 0.7, FAITE)
    const n = Math.ceil(Math.max(bx - ax, bz - az) / 0.3)
    for (let k = 0; k <= n; k++) gardes.push({ x: bx - ax > bz - az ? ax + (bx - ax) * k / n : (ax + bx) / 2, z: bx - ax > bz - az ? (az + bz) / 2 : az + (bz - az) * k / n, r: 0 })
  }
  parapet(x0, z0, x0 + 0.28, zh); parapet(x0, zh + 1.2, x0 + 0.28, z1)
  parapet(x0 - l, zh + 1.2, x0, zh + 1.45); parapet(x0 - l - 0.02, zh, x0 - l + 0.24, zh + 1.2)
  parapet(x0 + 0.28, z0, x0 + 1.9, z0 + 0.28); parapet(x0 + 0.28, z1 - 0.28, x0 + 1.9, z1)
  return {
    gardes, pied: [x0 - l / 2, zb - 0.5] as Pt, devant: { x0: x0 + 0.5, x1: x0 + 1.5, z0: z0 + 0.7, z1: z1 - 0.7 },
    marche: (x: number, z: number) => {
      if (x > x0 && x < x1 && z > z0 && z < z1) return Y
      if (x > x0 - l && x <= x0 && z > zb - 0.2 && z < zh + 1.2) return Math.min(Y, bas + (Y - bas) * Math.max(0, (z - zb) / (zh - zb)))
      return -Infinity
    },
  }
}

/* ───────── L'abbaye ───────── */

/**
 * tous : bâtiments et chantiers posés sur le plan ; interdites : arêtes du quadrillage qui traversent un bâtiment ;
 * plaines : la route des plaines, d'où part le chemin du monastère. Renvoie null tant qu'il n'y a pas de monastère.
 */
export function construireAbbaye(tous: Bati[], interdites: Set<string>, plaines: Pt[]): Abbaye | null {
  const mon = tous.filter(x => monastique(x.id))
  if (!mon.length) return null
  const f = new Fab(7)
  const dedans = mon.filter(x => casesDe(x).every(dansAbbaye)), terres = mon.filter(x => !dedans.includes(x) && !perche(x)), ermitage = mon.find(perche)
  // l'enceinte entoure le parvis et les bâtiments de l'abbaye, dès que l'un d'eux est fini
  const clos = dedans.some(x => x.fini), cs: Case[] = [...dedans.flatMap(casesDe), ...PARVIS]
  const a0 = Math.min(...cs.map(c => c[0])), a1 = Math.max(...cs.map(c => c[0])) + 1, b0 = Math.min(...cs.map(c => c[1])), b1 = Math.max(...cs.map(c => c[1])) + 1
  const R = { x0: X(a0) + RETRAIT, x1: X(a1) - (a1 > ABBAYE.i1 ? RETRAIT : 0), z0: X(b0) + (b0 === ABBAYE.j0 ? RETRAIT : 0), z1: X(b1) - (b1 > ABBAYE.j1 ? RETRAIT : 0) }
  const interieur = (a: number, b: number) => clos && a > a0 && a < a1 && b > b0 && b < b1
  const bouts = (e: string): [number, number, number, number] => { const [a, b] = e.slice(1).split(',').map(Number); return e[0] === 'h' ? [a, b, a + 1, b] : [a, b, a, b + 1] }

  // ── allées de gravier, autour de chaque bâtiment de l'enceinte et du parvis (pas contre le mur) ──
  const allees = new Set<string>()
  if (clos) {
    for (const bloc of [...dedans.map(casesDe), PARVIS]) {
      const dans = new Set(bloc.map(c => cleCase(c as Case)))
      for (const [i, j] of bloc) {
        if (!dans.has(cleCase([i, j - 1])) && j > b0) allees.add(`h${i},${j}`)
        if (!dans.has(cleCase([i, j + 1])) && j + 1 < b1) allees.add(`h${i},${j + 1}`)
        if (!dans.has(cleCase([i - 1, j])) && i > a0) allees.add(`v${i},${j}`)
        if (!dans.has(cleCase([i + 1, j])) && i + 1 < a1) allees.add(`v${i + 1},${j}`)
      }
    }
    for (const e of interdites) allees.delete(e)
    const depuis = ([[4, 9], [4, 10]] as const).find(([a, b]) => interieur(a, b))
    if (depuis) relierIlots(allees, depuis.join(','), interdites, interieur)
  }

  // ── chemins des terres : devant chaque pièce, jusqu'à la porterie, sans jamais traverser l'enceinte ──
  const chemins = new Set<string>(['v3,9'])
  for (const x of terres) {
    const t = terrainDe(x).theta, sx = Math.round(Math.sin(t)), sz = Math.round(Math.cos(t)), c = casesDe(x), m = Math.max(...c.map(([i, j]) => i * sx + j * sz))
    for (const [i, j] of c) if (i * sx + j * sz === m) chemins.add(sz ? `h${i},${sz > 0 ? j + 1 : j}` : `v${sx > 0 ? i + 1 : i},${j}`)
  }
  if (ermitage) chemins.add('h12,10')
  if (chemins.size > 1) {
    const murs = new Set(interdites)
    if (clos) for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) {
      // tout ce qui est dans l'enceinte, et le pied du mur quand il n'y a pas d'allée devant
      if (i + 1 < a1 || a1 <= ABBAYE.i1) murs.add(`v${i + 1},${j}`)
      if (j + 1 < b1 || b1 <= ABBAYE.j1) murs.add(`h${i},${j + 1}`)
      if (j === b0 && b0 > ABBAYE.j0) murs.add(`h${i},${j}`)
    }
    for (const e of murs) chemins.delete(e)
    relierIlots(chemins, '3,10', murs, (a, b) => a >= 3 && a <= 14 && b >= 7 && b <= 19 && !interieur(a, b)
      && horsVallee([a - 0.5, b - 0.5]) < -0.1 && distRiviereLisse(X(a), X(b)) > 4)
  }
  const traces: Abbaye['chemins'] = []
  const lignes = new Map<string, Pt[]>()
  if (chemins.size > 1) for (const e of chemins) { const [a, b, c, d] = bouts(e); ajouterLigne(lignes, X(a), X(b), X(c), X(d)) }
  for (const { horizontal, pos, a, b } of fusionLignes(lignes)) traces.push({ pts: horizontal ? [[a, pos], [b, pos]] : [[pos, a], [pos, b]], l: 1.5 })

  // ── où l'on marche ──
  const vide = (): Reseau => ({ noeuds: new Map(), voisins: new Map() })
  const reseau = vide(), cloitre = vide()
  const noeud = (k: string, x: number, z: number, res = reseau) => { res.noeuds.set(k, [x, z]); return k }
  const lier = (k1: string, k2: string, res = reseau) => { for (const [a, b] of [[k1, k2], [k2, k1]]) (res.voisins.get(a) ?? res.voisins.set(a, []).get(a)!).push(b) }
  for (const e of [...allees, ...chemins]) {
    const [a, b, c, d] = bouts(e)
    // (la porterie est au milieu de l'arête « v3,9 » ; les allées qui butent sur le mur ne mènent nulle part)
    if (e === 'v3,9' || (allees.has(e) && !(interieur(a, b) && interieur(c, d)))) continue
    lier(noeud(a + ',' + b, X(a), X(b)), noeud(c + ',' + d, X(c), X(d)))
  }
  noeud('porte', X(3) - 0.2, AXE)
  if (chemins.size > 1) for (const k of ['3,9', '3,10']) if (reseau.noeuds.has(k)) lier('porte', k)
  /** nœud devant la façade d'un bâtiment, relié aux allées qui la bordent */
  const devant = (x: Bati, k: string) => {
    const t = terrainDe(x), sx = Math.round(Math.sin(t.theta)), sz = Math.round(Math.cos(t.theta))
    const px = (sx ? (sx > 0 ? t.x1 : t.x0) : (t.x0 + t.x1) / 2) * S, pz = (sz ? (sz > 0 ? t.z1 : t.z0) : (t.z0 + t.z1) / 2) * S
    const pres = [...reseau.noeuds].filter(([n, [nx, nz]]) => n.includes(',') && Math.hypot(nx - px, nz - pz) < S * 0.75 && (sx ? Math.abs(nx - px) : Math.abs(nz - pz)) < 0.5)
    const meme = pres.find(([, [nx, nz]]) => Math.hypot(nx - px, nz - pz) < 0.5)
    if (meme || !pres.length) return meme?.[0] ?? null
    noeud(k, px, pz)
    for (const [n] of pres) lier(k, n)
    return k
  }

  const lanternes: [number, number, number][] = []
  let eglise: Pt | null = null
  const moines: string[] = [], nonnes: string[] = []
  if (clos) {
    // ── parvis : gravier, croix, arbres et bancs ──
    const xp = X(5), rue = 0.9
    const rond = f.cyl(4.7 * U, 4.7 * U, 0.02, GRAVIER, (X_PORTE - 0.3) * U, 0.02, AXE * U, 22)
    rond.castShadow = false
    dalle(f, R.x0, X(9) - (b0 < 9 ? rue : -EP), xp + (a1 > 5 ? rue : -EP), X(10) + (b1 > 10 ? rue : -EP))
    calvaire(f, 45.5 * U, AXE * U)
    for (const s of [-1, 1]) {
      for (const u of [39.2, 50.0]) { f.arbre(u * U, (AXE + s * 3.9) * U, 1.5); f.box(0.9, 0.1, 0.9, PIERRE_S, u * U, 0, (AXE + s * 3.9) * U); f.plein(u * U, (AXE + s * 3.9) * U, 0.4, 0.4) }
      bancBlond(f, 44.6 * U, (AXE + s * 4.2) * U, s > 0 ? Math.PI : 0)
    }
    // ── allées ──
    const bandes = new Map<string, Pt[]>()
    for (const e of allees) { const [a, b, c, d] = bouts(e); ajouterLigne(bandes, X(a), X(b), X(c), X(d)) }
    const borne = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
    for (const { horizontal, pos, a, b } of fusionLignes(bandes)) {
      const [x0, x1, z0, z1] = horizontal ? [a - rue, b + rue, pos - rue, pos + rue] : [pos - rue, pos + rue, a - rue, b + rue]
      dalle(f, borne(x0, R.x0, R.x1), borne(z0, R.z0, R.z1), borne(x1, R.x0, R.x1), borne(z1, R.z0, R.z1))
    }
    // ── verger et prés dans les coins encore vides ──
    const prises = new Set([...tous.flatMap(casesDe), ...PARVIS].map(c => cleCase(c as Case)))
    for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) if (!prises.has(cleCase([i, j])))
      for (const [u, v] of [[-0.22, -0.2], [0.2, -0.24], [-0.18, 0.22], [0.24, 0.18]]) f.arbre((i + u) * S * U, (j + v) * S * U, 1.15 + ((i * 7 + j * 3 + u * 50) % 3) * 0.12, u * v > 0 ? 0x5a8a4b : 0x4d7d45)

    // ── mur d'enceinte, percé par la porterie et la porte des champs ──
    const xc = X(5), champs = b1 > ABBAYE.j1 && a1 > 5 && !interdites.has('v5,14') && reseau.noeuds.has('5,15')
    const pans: [number, number, number, number][] = [[R.x0, R.z0, R.x1, R.z0], [R.x1, R.z0, R.x1, R.z1], [R.x0, R.z0, R.x0, AXE - 3.5], [R.x0, AXE + 3.5, R.x0, R.z1]]
    if (champs) pans.push([R.x0, R.z1, xc - 1.35, R.z1], [xc + 1.35, R.z1, R.x1, R.z1]); else pans.push([R.x0, R.z1, R.x1, R.z1])
    for (const [ax, az, bx, bz] of pans) {
      const h = HAUT * U, L = Math.hypot(bx - ax, bz - az), horiz = bx - ax > bz - az, mx = (ax + bx) / 2 * U, mz = (az + bz) / 2 * U
      murBlond(f, ax * U, az * U, bx * U, bz * U, h, EP * U)
      f.box(horiz ? L * U : EP * U + 0.12, 0.3, horiz ? EP * U + 0.12 : L * U, PIERRE_S, mx, 0, mz)
      moellons(f, horiz ? L * U : EP * U, h, horiz ? EP * U : L * U, mx, mz, 0, 0.55)
      const n = Math.round(L / 7)
      for (let k = 1; k < n; k++) pilier(f, (ax + (bx - ax) * k / n) * U, (az + (bz - az) * k / n) * U, 0.5, h + 0.06)
    }
    for (const x of [R.x0, R.x1]) for (const z of [R.z0, R.z1]) pilier(f, x * U, z * U, 0.8, HAUT * U + 0.45)
    if (champs) {
      for (const s of [-1, 1]) {
        pilier(f, (xc + s * 1.5) * U, R.z1 * U, 0.6, HAUT * U + 0.3)
        // battants à claire-voie, ouverts vers les champs
        f.sous((xc + s * 1.22) * U, 0, (R.z1 + 0.2) * U, 0, b => {
          for (const y of [0.22, 0.7, 1.18]) b.piece(0.06, 0.1, 0.8, ROUGE, 0, y, 0.42)
          for (let k = 0; k < 6; k++) b.box(0.05, 1.35, 0.11, ROUGE, s * 0.03, 0.06, 0.06 + k * 0.145)
        })
      }
      dalle(f, xc - 0.95, R.z1 - 1.4, xc + 0.95, X(15) - 0.2)
      if (reseau.noeuds.has('5,14')) lier('5,14', '5,15')
    }

    // ── porterie ──
    f.sous((X_PORTE + 2.08) * U, 0, AXE * U, -Math.PI / 2, porterie)
    for (const s of [-1, 1]) lanternes.push([X_PORTE - 0.55, 3.0, AXE + s * 2.4])
    lanternes.push([X_PORTE + 4.75, 3.0, AXE - 2.4])
    noeud('parvis', X_PORTE + 6.2, AXE); lier('porte', 'parvis')
    for (const k of ['4,9', '4,10']) if (reseau.noeuds.has(k)) lier('parvis', k)

    // ── cloître : on tourne dans ses galeries ──
    for (const x of dedans) if (x.fini && x.id === 'cloitre') {
      const c = casesDe(x), i = Math.min(...c.map(p => p[0])), j = Math.min(...c.map(p => p[1])), cx = (i + 0.5) * S, cz = (j + 0.5) * S, r = 8.24, id = 'c' + x.k
      const tour = ([[0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0], [-r, -r]] as Pt[]).map(([u, v], n) => noeud(id + n, cx + u, cz + v))
      tour.forEach((k, n) => lier(k, tour[(n + 1) % 8]))
      tour.forEach((k, n) => { noeud(k, ...reseau.noeuds.get(k)!, cloitre); lier(k, tour[(n + 1) % 8], cloitre) })
      if (reseau.noeuds.has(`${i + 1},${j}`)) lier(tour[0], `${i + 1},${j}`)
      if (reseau.noeuds.has(`${i + 1},${j + 2}`)) lier(tour[4], `${i + 1},${j + 2}`)
    }
    for (const x of dedans) if (x.fini) {
      const k = x.id === 'dortoir_moines' ? moines : x.id === 'dortoir_nonnes' ? nonnes : null, n = k && devant(x, 'dortoir' + x.k)
      if (n) k!.push(n)
      if (x.id === 'abbatiale' && !eglise) {
        const n = devant(x, 'eglise')
        if (!n) continue
        eglise = reseau.noeuds.get(n)!
        // on contourne la croix du parvis
        noeud('croix', 45.5, AXE - 2.85); lier('parvis', 'croix'); lier('croix', n)
      }
    }
  }

  // ── chemin du village : il quitte la route des plaines, passe la rivière sur un pont de pierre et finit devant la porterie ──
  const riv = croiserRiviere([-2 * S, 6.95 * S], [3 * S, 6.95 * S])[0] ?? { x: 1.05 * S, z: 6.95 * S, rx: 0, rz: 1 }
  // (droit en travers du courant)
  const sens = riv.rz > 0 ? 1 : -1, nx = riv.rz * sens, nz = -riv.rx * sens
  const surPont = (t: number): Pt => [riv.x + nx * t, riv.z + nz * t]
  const k0 = plaines.reduce((m, p, k) => Math.abs(p[1] - 6.9 * S) < Math.abs(plaines[m][1] - 6.9 * S) ? k : m, 0), depart = plaines[k0]
  const route = adoucir([depart, [(depart[0] + surPont(-11)[0]) / 2, depart[1] + 0.8], surPont(-9), surPont(-4.5), surPont(0), surPont(4.5), surPont(8),
    [21.6, 83], [21.4, 92], [22.6, 100], [X_PORTE - 4.4, AXE - 0.5], [X(3) - (clos ? 1.7 : 0), AXE]], 0)
  const u = (p: Pt) => (p[0] - riv.x) * nx + (p[1] - riv.z) * nz, w = (p: Pt) => -(p[0] - riv.x) * nz + (p[1] - riv.z) * nx
  // (le chemin s'arrête aux deux bouts du pont)
  const enPont = (p: Pt) => Math.abs(u(p)) < PONT.L / 2 - 0.3 && Math.abs(w(p)) < 4
  const i0 = route.findIndex(enPont), i1 = route.length - 1 - [...route].reverse().findIndex(enPont)
  if (i0 > 0) traces.push({ pts: route.slice(0, i0 + 1), l: 2.1 }, { pts: route.slice(i1), l: 2.1 }); else traces.push({ pts: route, l: 2.1 })
  const pont = pontDePierre()
  pont.position.set(riv.x, 0, riv.z); pont.rotation.y = -Math.atan2(nz, nx)
  const gardes: Abbaye['gardes'] = []
  for (const c of [-1, 1]) for (let t = -PONT.L / 2 - 0.2; t < PONT.L / 2 + 0.3; t += 0.4) {
    const v = c * (PONT.l / 2 - 0.13)
    gardes.push({ x: riv.x + nx * t - nz * v, z: riv.z + nz * t + nx * v, r: 0.16 })
  }

  // ── pèlerins : de la route des plaines à la porte de l'église ──
  let pelerins: Reseau | null = null
  if (eglise) {
    pelerins = vide()
    const tout: Pt[] = [...plaines.slice(k0, k0 + 100).reverse(), ...route.slice(1), [X_PORTE + 6.2, AXE], [45.5, AXE - 2.85], eglise], pts = [tout[0]]
    for (const p of tout) { const d = pts[pts.length - 1]; if (Math.hypot(p[0] - d[0], p[1] - d[1]) > 4.4) pts.push(p) }
    pts.forEach((p, k) => { noeud('p' + k, p[0], p[1], pelerins!); if (k) lier('p' + (k - 1), 'p' + k, pelerins!) })
  }

  // ── ermitage : sa terrasse et le sentier qui y monte ──
  const emprises: Abbaye['emprises'] = []
  let terr: ReturnType<typeof terrasse> | null = null
  if (ermitage) {
    terr = terrasse(f, terrainDe(ermitage)); gardes.push(...terr.gardes)
    const [px, pz] = terr.pied, sentier = adoucir([[X(13), X(10)], [12.72 * S, 10.15 * S], [13.0 * S, 10.75 * S], [px - 0.6, pz - 4], [px, pz]], 0.35)
    traces.push({ pts: sentier, l: 1.2 })
    for (let k = 0; k < sentier.length; k += 2) emprises.push({ x: sentier[k][0], z: sentier[k][1], hx: 0.3, hz: 0.3 })
    // (on le voit de la vallée : pas d'arbre devant)
    emprises.push({ x: px - 4, z: pz + 3, hx: 4, hz: 5 })
  }
  if (clos) emprises.push({ x: (R.x0 + R.x1) / 2, z: (R.z0 + R.z1) / 2, hx: (R.x1 - R.x0) / 2 + 0.4, hz: (R.z1 - R.z0) / 2 + 0.4 })

  fusionner(f.g)
  f.g.userData.solide = f.solide
  f.g.scale.setScalar(ECHELLE)
  return {
    g: f.g, pont, chemins: traces, route, emprises, lanternes, reseau, cloitre, moines, nonnes, pelerins, ermite: ermitage?.fini && terr ? terr.devant : null, gardes,
    marche: (x, z) => {
      const p: Pt = [x, z], a = u(p)
      return Math.max(Math.abs(a) < PONT.L / 2 && Math.abs(w(p)) < PONT.l / 2 ? dos(a) : -Infinity, terr?.marche(x, z) ?? -Infinity)
    },
  }
}
