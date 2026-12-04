import * as THREE from 'three'
import type { ShapeOpt } from '../data/catalogue'
import { Fab, mat, matEau, matFenetre, fonce, TOITS, MURS, POUTRE, SOCLE, FER } from './batiments'

/* Accessoires et outils communs aux modèles des bâtiments (modeles.ts, monastere.ts) :
   animaux, charrettes, tables, clôtures, foin, lanternes… et de quoi répartir des choses sur un terrain. */

export const BOIS = 0x7c5533, BOIS_F = 0x5c4128, PAILLE = 0xd8bf6a, TOILE = 0xe9dfc7, OR = 0xd4a83a, CUIR = 0x8a5a3a
export const NOIR = 0x2a241d

export type Rnd = (i: number) => number

/* ───────── Accessoires ───────── */

/** potence et enseigne perpendiculaires à une façade située en z = zMur ; motif dessiné sur les deux faces */
export function panneau(f: Fab, x: number, y: number, zMur: number, couleur = BOIS, motif?: (cx: number, cy: number, cz: number) => void) {
  f.piece(0.05, 0.05, 0.6, FER, x, y, zMur + 0.3)
  f.piece(0.04, 0.44, 0.4, couleur, x, y - 0.27, zMur + 0.36)
  motif?.(x, y - 0.27, zMur + 0.36)
}
export function animal(f: Fab, x: number, z: number, rot: number, k: 'cheval' | 'vache' | 'mouton' | 'cochon' | 'chevre', couleur?: number) {
  const P = {
    cheval: [1.0, 0.36, 0.3, 0.55, 0x6b4423], vache: [0.95, 0.42, 0.42, 0.42, 0xe8e2d6], mouton: [0.55, 0.32, 0.34, 0.24, 0xeeeadf],
    cochon: [0.62, 0.3, 0.32, 0.18, 0xe0a49a], chevre: [0.55, 0.28, 0.24, 0.3, 0x8a7055],
  }[k]
  const [L, H, W, jb, c0] = P
  const c = couleur ?? c0
  const pattes = k === 'mouton' ? 0x3a3330 : fonce(c, 0.8)
  f.sous(x, 0, z, rot, a => {
    a.box(L, H, W, c, 0, jb, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(0.08, jb, 0.08, pattes, sx * (L / 2 - 0.09), 0, sz * (W / 2 - 0.07))
    if (k === 'cheval') {
      a.piece(0.2, 0.55, 0.16, c, L / 2 + 0.02, jb + H + 0.1, 0).rotation.z = -0.55
      a.piece(0.42, 0.17, 0.15, c, L / 2 + 0.28, jb + H + 0.32, 0).rotation.z = -0.35
      a.piece(0.06, 0.45, 0.06, NOIR, L / 2 - 0.05, jb + H + 0.18, 0).rotation.z = -0.55
      a.piece(0.06, 0.45, 0.06, NOIR, -L / 2 - 0.05, jb + H - 0.2, 0).rotation.z = 0.35
    } else {
      a.box(0.26, 0.24, 0.22, k === 'mouton' ? 0x3a3330 : c, L / 2 + 0.1, jb + H * 0.45, 0)
      if (k === 'vache') {
        a.box(0.3, 0.2, 0.02, NOIR, -0.1, jb + 0.12, W / 2 + 0.005); a.box(0.25, 0.16, 0.02, NOIR, 0.2, jb + 0.18, -W / 2 - 0.005)
        for (const s of [-1, 1]) a.piece(0.04, 0.12, 0.04, TOILE, L / 2 + 0.15, jb + H * 0.45 + 0.28, s * 0.09)
      }
      if (k === 'chevre') for (const s of [-1, 1]) a.piece(0.04, 0.16, 0.04, 0x4a4038, L / 2 + 0.06, jb + H * 0.45 + 0.3, s * 0.07).rotation.z = 0.5
    }
  })
}
export function charrette(f: Fab, x: number, z: number, rot: number, charge?: number, bache = false) {
  f.sous(x, 0, z, rot, a => {
    a.box(1.0, 0.08, 0.6, BOIS, 0, 0.36, 0)
    for (const s of [-1, 1]) { a.box(1.0, 0.18, 0.05, BOIS_F, 0, 0.44, s * 0.28); a.box(0.05, 0.18, 0.6, BOIS_F, s * 0.48, 0.44, 0) }
    for (const s of [-1, 1]) { const r = a.cyl(0.28, 0.28, 0.06, BOIS_F, 0, 0, s * 0.36, 10); r.rotation.x = Math.PI / 2; r.position.y = 0.28 }
    for (const s of [-1, 1]) a.box(0.9, 0.05, 0.05, BOIS, 0.9, 0.3, s * 0.2)
    if (charge != null) a.box(0.8, 0.25, 0.45, charge, 0, 0.44, 0)
    if (bache) { const b = a.cyl(0.32, 0.32, 1.0, TOILE, 0, 0, 0, 8); b.rotation.z = Math.PI / 2; b.position.y = 0.5; b.scale.set(1, 1, 0.95) }
  })
}
export function tablee(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => {
    a.box(1.0, 0.06, 0.45, BOIS, 0, 0.45, 0)
    for (const s of [-1, 1]) { a.box(0.06, 0.45, 0.35, BOIS_F, s * 0.4, 0, 0); a.box(1.0, 0.05, 0.18, BOIS, 0, 0.26, s * 0.38); a.box(0.05, 0.26, 0.15, BOIS_F, s * 0.4, 0, s * 0.38) }
    for (const u of [-0.25, 0.2]) a.cyl(0.04, 0.035, 0.1, 0x9a7a52, u, 0.51, 0.08, 6)
  })
}
export function sac(f: Fab, x: number, z: number, y = 0, c = 0xc9b48a) { f.boule(0.17, c, x, y + 0.14, z).scale.set(1, 1.2, 0.85) }
export function botte(f: Fab, x: number, z: number, y = 0, rot = 0) { f.box(0.5, 0.3, 0.34, PAILLE, x, y, z).rotation.y = rot }
export function cloture(f: Fab, x0: number, z0: number, x1: number, z1: number, porte = false) {
  const pts: [number, number, number, number][] = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]
  pts.forEach(([a, b, c, d], k) => {
    const L = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(L / 0.6))
    for (let i = 0; i < n; i++) f.box(0.07, 0.6, 0.07, BOIS, a + (c - a) * i / n, 0, b + (d - b) * i / n)
    for (const y of [0.22, 0.48]) {
      if (porte && k === 2) {
        const mx = (a + c) / 2
        for (const [p, q] of [[a, mx + 0.45], [mx - 0.45, c]]) { const l = Math.abs(q - p); f.box(l, 0.05, 0.05, BOIS, (p + q) / 2, y, d) }
      } else {
        const r = f.box(L, 0.05, 0.05, BOIS, (a + c) / 2, y, (b + d) / 2); r.rotation.y = -Math.atan2(d - b, c - a)
      }
    }
  })
}
export function auvent(f: Fab, x: number, y: number, zMur: number, w: number, prof: number, c1: number, c2 = TOILE) {
  const n = Math.max(3, Math.round(w / 0.3)), a = 0.45
  for (let i = 0; i < n; i++) {
    const b = f.piece(w / n, 0.04, prof / Math.cos(a), i % 2 ? c2 : c1, x - w / 2 + (i + 0.5) * w / n, y - Math.sin(a) * prof / 2, zMur + prof / 2)
    b.rotation.x = a
  }
  for (const s of [-1, 1]) f.box(0.05, y - Math.sin(a) * prof, 0.05, BOIS_F, x + s * (w / 2 - 0.03), 0, zMur + prof)
}
export function drapeauMat(f: Fab, x: number, z: number, h: number, c: number) {
  f.cyl(0.04, 0.05, h, BOIS_F, x, 0, z, 6)
  f.box(0.03, 0.45, 0.75, c, x, h - 0.55, z + 0.39)
  f.boule(0.06, OR, x, h + 0.04, z)
}
/** roue à aubes animée (axe selon z local) */
export function roue(f: Fab, x: number, y: number, z: number, r: number, larg = 0.35) {
  const g = new THREE.Group()
  const m = (geo: THREE.BufferGeometry, c: number) => { const o = new THREE.Mesh(geo, mat(c)); g.add(o); return o }
  for (const s of [-1, 1]) m(new THREE.TorusGeometry(r, 0.04, 4, 16), BOIS_F).position.z = s * larg / 2
  for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.06, 2 * r, 0.06), BOIS).rotation.z = i * Math.PI / 4
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2
    const p = m(new THREE.BoxGeometry(0.22, 0.04, larg), BOIS)
    p.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); p.rotation.z = a
  }
  const moyeu = m(new THREE.CylinderGeometry(0.1, 0.1, larg + 0.2, 8), 0x3a2a1a); moyeu.rotation.x = Math.PI / 2
  g.position.set(x, y, z)
  f.anime(g)
}
/** ailes de moulin animées (axe selon z local) */
export function ailes(f: Fab, x: number, y: number, z: number, L = 2.2) {
  const g = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const bras = new THREE.Group(); bras.rotation.z = i * Math.PI / 2
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, L, 0.06), mat(BOIS_F)); b.position.y = L / 2
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.46, L * 0.75, 0.03), mat(0xefe6d2, { double: true })); v.position.set(0.27, L * 0.58, 0)
    bras.add(b, v); g.add(bras)
  }
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 8), mat(0x3a2a1a)); moyeu.rotation.x = Math.PI / 2
  g.add(moyeu)
  g.position.set(x, y, z)
  f.anime(g)
}
/** grue à roue de carrier */
export function grue(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => {
    for (const s of [-1, 1]) { a.box(0.12, 1.7, 0.12, BOIS, 0, 0, s * 0.35); a.piece(0.1, 1.0, 0.1, BOIS, s * 0.35, 0.45, s * 0.35).rotation.x = s * 0.4 }
    for (const s of [-1, 1]) a.tore(0.7, 0.04, BOIS_F, 0, 0.95, s * 0.22)
    for (let i = 0; i < 8; i++) { const p = a.piece(0.06, 0.06, 0.48, BOIS, Math.cos(i / 8 * 6.283) * 0.7, 0.95 + Math.sin(i / 8 * 6.283) * 0.7, 0) ; p.castShadow = true }
    const fl = a.piece(0.12, 2.6, 0.12, BOIS, 0.55, 2.2, 0); fl.rotation.z = -0.5
    a.box(0.01, 1.4, 0.01, 0x3a2a1a, 1.18, 1.25, 0)
    a.box(0.3, 0.25, 0.3, MURS.pierre, 1.18, 1.0, 0)
  })
}
export function barque(f: Fab, x: number, z: number, rot: number, L = 1.6, y = 0) {
  f.sous(x, y, z, rot, a => {
    a.box(L, 0.08, 0.42, BOIS_F, 0, 0, 0)
    for (const s of [-1, 1]) a.piece(L, 0.28, 0.06, BOIS, 0, 0.16, s * 0.27).rotation.x = s * 0.35
    const p = a.cone(0.33, 0.6, BOIS, L / 2 + 0.25, 0.04, 0, 4); p.rotation.z = -Math.PI / 2; p.position.set(L / 2 + 0.25, 0.18, 0); p.scale.set(1, 1, 0.9)
    for (const u of [-0.3, 0.3]) a.box(0.08, 0.04, 0.5, BOIS, u, 0.22, 0)
  })
}
export function mannequin(f: Fab, x: number, z: number) {
  f.box(0.08, 1.2, 0.08, BOIS, x, 0, z)
  f.box(0.6, 0.06, 0.06, BOIS, x, 0.95, z)
  f.box(0.3, 0.45, 0.22, PAILLE, x, 0.6, z)
  f.boule(0.13, PAILLE, x, 1.2, z)
}
export function rateliers(f: Fab, x: number, z: number, n = 4) {
  f.box(0.06, 1.1, 0.06, BOIS, x - 0.4, 0, z); f.box(0.06, 1.1, 0.06, BOIS, x + 0.4, 0, z)
  f.box(0.86, 0.05, 0.08, BOIS, x, 0.85, z)
  for (let i = 0; i < n; i++) { const u = x - 0.3 + i * 0.6 / (n - 1); f.box(0.03, 1.3, 0.03, BOIS_F, u, 0, z + 0.05); f.cone(0.04, 0.14, 0xb9bcc0, u, 1.3, z + 0.05, 4) }
}
export function bouclier(f: Fab, x: number, y: number, z: number, c: number) {
  const b = f.cyl(0.2, 0.2, 0.04, c, x, y, z, 10); b.rotation.x = Math.PI / 2; b.position.y = y
  const o = f.cyl(0.06, 0.06, 0.05, 0xb9bcc0, x, y, z + 0.02, 6); o.rotation.x = Math.PI / 2; o.position.y = y
}
export function tente(f: Fab, x: number, z: number, r: number, h: number, c: number, c2 = TOILE) {
  f.cone(r, h, c, x, 0, z, 6, 0)
  f.cone(r * 0.35, h * 0.35, c2, x, h * 0.65, z, 6, 0)
  f.box(0.02, 0.6, 0.02, BOIS_F, x, h - 0.05, z)
  f.box(0.02, 0.2, 0.3, c, x, h + 0.35, z + 0.15)
}
export function bancPierre(f: Fab, x: number, z: number, rot = 0) { f.box(0.9, 0.08, 0.3, MURS.pierre, x, 0.32, z).rotation.y = rot; for (const s of [-1, 1]) f.box(0.12, 0.32, 0.26, SOCLE, x + Math.cos(rot) * s * 0.33, 0, z - Math.sin(rot) * s * 0.33) }
export function rondins(f: Fab, x: number, z: number, n = 3, L = 1.2) {
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    const l = f.cyl(0.12, 0.12, L, 0x7c5533, x, 0, z - (n - 1) * 0.13 + j * 0.26 + i * 0.13, 7); l.rotation.z = Math.PI / 2; l.position.y = 0.12 + i * 0.22
  }
}
export function planches(f: Fab, x: number, z: number, n = 6) { for (let i = 0; i < n; i++) f.box(1.4, 0.05, 0.3, i % 2 ? 0xb08a5a : 0xa07a4a, x, 0.05 + i * 0.055, z) ; f.box(0.1, 0.05, 0.3, BOIS_F, x - 0.6, 0, z); f.box(0.1, 0.05, 0.3, BOIS_F, x + 0.6, 0, z) }
export function lanterne(f: Fab, x: number, y: number, z: number) {
  f.box(0.04, 0.04, 0.3, FER, x, y, z + 0.15)
  f.box(0.12, 0.18, 0.12, matFenetre, x, y - 0.2, z + 0.28)
  f.cone(0.1, 0.08, FER, x, y - 0.02, z + 0.28, 4)
}
export function rocher(f: Fab, x: number, y: number, z: number, r: number, c = 0x8a8477) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat(c)); m.position.set(x, y, z); m.rotation.set(x * 3, z * 2, 0)
  m.castShadow = true; m.receiveShadow = true; f.add(m); return m
}

/* ───────── Terrains ───────── */
export interface Lot { w: number; d: number }
export type ModeleTerrain = (f: Fab, o: ShapeOpt, rnd: Rnd, lot: Lot) => void

/** n positions espacées de pas, centrées sur 0 */
export const rangee = (n: number, pas: number) => Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * pas)
/** positions réparties sur une longueur L (environ tous les pas), sauf autour des x de « sauf » */
export function travees(L: number, pas: number, sauf: number[] = [], ecart = 0.6) {
  const n = Math.max(1, Math.floor(L / pas))
  return rangee(n, L / n).filter(x => sauf.every(s => Math.abs(x - s) > ecart))
}
/** muret ou haie le long d'un segment horizontal ou vertical, avec sa partie pleine */
export function muret(f: Fab, x0: number, z0: number, x1: number, z1: number, h: number, c: number, ep = 0.3) {
  const L = Math.hypot(x1 - x0, z1 - z0)
  if (L < 0.05) return
  const horiz = Math.abs(z1 - z0) < Math.abs(x1 - x0)
  f.box(horiz ? L : ep, h, horiz ? ep : L, c, (x0 + x1) / 2, 0, (z0 + z1) / 2)
  f.plein((x0 + x1) / 2, (z0 + z1) / 2, horiz ? L : ep, horiz ? ep : L, h)
}
/** meule de foin */
export function meule(f: Fab, x: number, z: number, s = 1) {
  f.cyl(0.55 * s, 0.6 * s, 0.7 * s, PAILLE, x, 0, z, 9)
  f.cone(0.62 * s, 0.7 * s, PAILLE, x, 0.7 * s, z, 9, 0)
}
/** abreuvoir */
export function abreuvoir(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => { a.box(1.0, 0.3, 0.32, BOIS_F, 0, 0, 0); a.box(0.9, 0.03, 0.24, matEau, 0, 0.27, 0) })
}

/** hangar ouvert sur poteaux, toit à deux pans (faîtage le long de x) */
export function hangar(f: Fab, x: number, z: number, w: number, d: number, h: number, toit: number, pas = 1.6) {
  for (const px of [-w / 2 + 0.08, w / 2 - 0.08, ...travees(w - 1.6, pas)]) for (const pz of [-d / 2 + 0.08, d / 2 - 0.08]) f.box(0.14, h, 0.14, POUTRE, x + px, 0, z + pz)
  f.toit(w + 0.3, d + 0.5, Math.min(1.4, d * 0.45), toit, x, h, z, POUTRE)
}
/** appentis : poteaux devant, toit qui descend de la hauteur haut (au fond) à bas (devant, vers +z) */
export function appentis(f: Fab, x: number, z: number, w: number, d: number, haut: number, bas: number, toit: number) {
  for (const px of [-w / 2 + 0.08, w / 2 - 0.08]) f.box(0.12, bas, 0.12, POUTRE, x + px, 0, z + d / 2 - 0.08)
  const p = f.piece(w + 0.2, 0.06, Math.hypot(d, haut - bas) + 0.2, toit, x, (haut + bas) / 2, z)
  p.rotation.x = Math.atan2(haut - bas, d)
}
/** jardin de simples clos d'une barrière : touffes d'herbes et fleurs en rangs */
export function jardinSimples(f: Fab, x0: number, z0: number, x1: number, z1: number, porte = false) {
  if (x1 - x0 < 1 || z1 - z0 < 1) return
  cloture(f, x0, z0, x1, z1, porte)
  let k = 0
  for (let z = z0 + 0.4; z < z1 - 0.3; z += 0.45) for (let x = x0 + 0.35; x < x1 - 0.25; x += 0.5, k++) {
    f.boule(0.13, [0x4d7d45, 0x6b9a4a, 0x5a8a6a][k % 3], x, 0.1, z).scale.y = 0.8
    if (k % 3 === 0) f.boule(0.05, [0xb06ad0, 0xe8c25a, 0xd7769a][(k / 3) % 3], x, 0.22, z)
  }
}
