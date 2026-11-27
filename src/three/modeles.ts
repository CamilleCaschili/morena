import * as THREE from 'three'
import { BI, type ShapeOpt } from '../data/catalogue'
import {
  Fab, construireModele, fusionner, mat, matBraise, matEau, matFenetre, fonce,
  MURS, TOITS, POUTRE, SOCLE, CHAINE, FER, type MatMur, type Plein,
} from './batiments'

/* Un modèle propre à chaque bâtiment du catalogue. Les bâtiments sans entrée ici
   retombent sur le modèle générique de leur forme (batiments.ts).
   Mêmes conventions : unités de modèle, emprise ~±2, façade vers +z.
   Sur le village, chaque bâtiment reçoit en plus le terrain que lui donne sa taille (voir Lot, plus bas). */

const BOIS = 0x7c5533, BOIS_F = 0x5c4128, PAILLE = 0xd8bf6a, TOILE = 0xe9dfc7, OR = 0xd4a83a, CUIR = 0x8a5a3a
const NOIR = 0x2a241d

/** Cristaux de la mine précieuse : légèrement lumineux, partagés entre reconstructions. */
const CRISTAUX = [0x9a5ad0, 0x5ad0d0, 0xd05a8a].map(c => {
  const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.3, flatShading: true })
  m.userData.partage = true
  return m
})

type Rnd = (i: number) => number
type Modele = (f: Fab, o: ShapeOpt, rnd: Rnd) => void

function habiller(f: Fab, m: MatMur, w: number, h: number, d: number, y: number, x0 = 0, z0 = 0) {
  if (m === 'enduit') f.colombage(w, h, d, y, x0, z0)
  else if (m === 'bois') f.planches(w, h, d, y, x0, z0)
  else f.chainage(w, h, d, y, x0, z0)
}

interface Corps {
  w: number; d: number; h1: number; h2?: number; j?: number
  mat?: MatMur; haut?: MatMur; toit: number; hr?: number
  forme?: 'deux' | 'croupe' | 'redents' | 'plat'
  x?: number; z?: number; socle?: number
  porte?: number | null; pw?: number; ph?: number
  fen?: number[]; fen2?: number[]; cote?: boolean
  chem?: [number, number]
  /** 'x' : porte et fenêtres sur le pignon +x (à poser dans un sous-ensemble tourné de −π/2) */
  entree?: 'z' | 'x'
}
interface Info { y0: number; y1: number; yt: number; dd: number; hr: number; zf: number; zf2: number; xf: number }

/** Corps de bâtiment : soubassement, rez-de-chaussée, étage éventuel en encorbellement, toit, ouvertures. */
function corps(f: Fab, c: Corps): Info {
  const x0 = c.x ?? 0, z0 = c.z ?? 0, y0 = c.socle ?? 0.3
  const m = c.mat ?? 'enduit', haut = c.haut ?? 'enduit'
  if (y0 > 0) f.socle(c.w + 0.1, c.d + 0.1, y0, x0, z0)
  f.box(c.w, c.h1, c.d, MURS[m], x0, y0, z0); habiller(f, m, c.w, c.h1, c.d, y0, x0, z0)
  f.plein(x0, z0, c.w + 0.1, c.d + 0.1)
  const y1 = y0 + c.h1
  let yt = y1, dd = c.d
  if (c.h2) {
    const j = c.j ?? 0.15
    if (j) f.encorbellement(c.w, c.d, y1, j, x0, z0)
    dd = c.d + 2 * j
    f.box(c.w, c.h2, dd, MURS[haut], x0, y1, z0); habiller(f, haut, c.w, c.h2, dd, y1, x0, z0)
    yt = y1 + c.h2
  }
  const hr = c.hr ?? dd * 0.8
  const mp = c.h2 ? haut : m
  const forme = c.forme ?? 'deux'
  if (forme === 'croupe') f.croupe(c.w + 0.4, dd + 0.5, hr, c.toit, x0, yt, z0)
  else if (forme === 'plat') {
    f.box(c.w + 0.12, 0.16, dd + 0.12, SOCLE, x0, yt, z0)
    f.creneaux(c.w + 0.12, dd + 0.12, yt + 0.16, MURS[mp], x0, z0)
  } else {
    f.toit(c.w + 0.4, dd + 0.5, hr, c.toit, x0, yt, z0, MURS[mp], forme === 'redents' ? c.w - 0.3 : c.w)
    if (forme === 'redents') {
      const n = 4
      for (const s of [-1, 1]) for (let i = 0; i < n; i++)
        f.box(0.24, hr / n + 0.16, (dd + 0.5) * (1 - i / n), MURS[mp], x0 + s * (c.w / 2 - 0.1), yt + i * hr / n, z0)
    } else if (mp === 'enduit') {
      for (const s of [-1, 1]) f.piece(0.035, hr - 0.15, 0.09, POUTRE, x0 + s * (c.w / 2 + 0.02), yt + (hr - 0.15) / 2, z0)
    }
  }
  const ent = c.entree ?? 'z'
  const ouvrir = (u: number, y: number, w: number, h: number, mm: MatMur, prof: number) => {
    const [x, z, face] = ent === 'z' ? [x0 + u, z0 + prof / 2 + 0.01, 'z' as const] : [x0 + c.w / 2 + 0.01, z0 + u, 'x' as const]
    if (mm === 'enduit') f.croisee(x, y, z, w * 0.85, h, face); else f.baie(x, y, z, w, h, face)
  }
  if (c.porte !== null) {
    const u = c.porte ?? 0, pw = c.pw ?? 0.55, ph = c.ph ?? 1.25
    if (ent === 'z') f.porte(x0 + u, z0 + c.d / 2 + 0.01, pw, ph, 'z', y0)
    else f.porte(x0 + c.w / 2 + 0.01, z0 + u, pw, ph, 'x', y0)
  }
  for (const u of c.fen ?? []) ouvrir(u, y0 + 0.6, 0.42, 0.5, m, c.d)
  for (const u of c.fen2 ?? []) ouvrir(u, y1 + 0.4, 0.4, 0.52, haut, dd)
  if (c.cote) {
    if (ent === 'z') f.croisee(x0 + c.w / 2 + 0.01, y0 + 0.6, z0, 0.32, 0.45, 'x')
    else f.croisee(x0, y0 + 0.6, z0 + c.d / 2 + 0.01, 0.32, 0.45)
  }
  if (c.chem) {
    const [cx, cz] = c.chem
    const sous = hr * (1 - Math.abs(cz) / (dd / 2 + 0.25))
    f.cheminee(x0 + cx, yt + 0.05, z0 + cz, Math.max(0.7, sous + 0.55))
  }
  return { y0, y1, yt, dd, hr, zf: z0 + c.d / 2, zf2: z0 + dd / 2, xf: x0 + c.w / 2 }
}

/* ───────── Accessoires ───────── */

/** potence et enseigne perpendiculaires à une façade située en z = zMur ; motif dessiné sur les deux faces */
function panneau(f: Fab, x: number, y: number, zMur: number, couleur = BOIS, motif?: (cx: number, cy: number, cz: number) => void) {
  f.piece(0.05, 0.05, 0.6, FER, x, y, zMur + 0.3)
  f.piece(0.04, 0.44, 0.4, couleur, x, y - 0.27, zMur + 0.36)
  motif?.(x, y - 0.27, zMur + 0.36)
}
function animal(f: Fab, x: number, z: number, rot: number, k: 'cheval' | 'vache' | 'mouton' | 'cochon' | 'chevre', couleur?: number) {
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
function charrette(f: Fab, x: number, z: number, rot: number, charge?: number, bache = false) {
  f.sous(x, 0, z, rot, a => {
    a.box(1.0, 0.08, 0.6, BOIS, 0, 0.36, 0)
    for (const s of [-1, 1]) { a.box(1.0, 0.18, 0.05, BOIS_F, 0, 0.44, s * 0.28); a.box(0.05, 0.18, 0.6, BOIS_F, s * 0.48, 0.44, 0) }
    for (const s of [-1, 1]) { const r = a.cyl(0.28, 0.28, 0.06, BOIS_F, 0, 0, s * 0.36, 10); r.rotation.x = Math.PI / 2; r.position.y = 0.28 }
    for (const s of [-1, 1]) a.box(0.9, 0.05, 0.05, BOIS, 0.9, 0.3, s * 0.2)
    if (charge != null) a.box(0.8, 0.25, 0.45, charge, 0, 0.44, 0)
    if (bache) { const b = a.cyl(0.32, 0.32, 1.0, TOILE, 0, 0, 0, 8); b.rotation.z = Math.PI / 2; b.position.y = 0.5; b.scale.set(1, 1, 0.95) }
  })
}
function tablee(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => {
    a.box(1.0, 0.06, 0.45, BOIS, 0, 0.45, 0)
    for (const s of [-1, 1]) { a.box(0.06, 0.45, 0.35, BOIS_F, s * 0.4, 0, 0); a.box(1.0, 0.05, 0.18, BOIS, 0, 0.26, s * 0.38); a.box(0.05, 0.26, 0.15, BOIS_F, s * 0.4, 0, s * 0.38) }
    for (const u of [-0.25, 0.2]) a.cyl(0.04, 0.035, 0.1, 0x9a7a52, u, 0.51, 0.08, 6)
  })
}
function sac(f: Fab, x: number, z: number, y = 0, c = 0xc9b48a) { f.boule(0.17, c, x, y + 0.14, z).scale.set(1, 1.2, 0.85) }
function botte(f: Fab, x: number, z: number, y = 0, rot = 0) { f.box(0.5, 0.3, 0.34, PAILLE, x, y, z).rotation.y = rot }
function cloture(f: Fab, x0: number, z0: number, x1: number, z1: number, porte = false) {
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
function auvent(f: Fab, x: number, y: number, zMur: number, w: number, prof: number, c1: number, c2 = TOILE) {
  const n = Math.max(3, Math.round(w / 0.3)), a = 0.45
  for (let i = 0; i < n; i++) {
    const b = f.piece(w / n, 0.04, prof / Math.cos(a), i % 2 ? c2 : c1, x - w / 2 + (i + 0.5) * w / n, y - Math.sin(a) * prof / 2, zMur + prof / 2)
    b.rotation.x = a
  }
  for (const s of [-1, 1]) f.box(0.05, y - Math.sin(a) * prof, 0.05, BOIS_F, x + s * (w / 2 - 0.03), 0, zMur + prof)
}
function drapeauMat(f: Fab, x: number, z: number, h: number, c: number) {
  f.cyl(0.04, 0.05, h, BOIS_F, x, 0, z, 6)
  f.box(0.03, 0.45, 0.75, c, x, h - 0.55, z + 0.39)
  f.boule(0.06, OR, x, h + 0.04, z)
}
/** roue à aubes animée (axe selon z local) */
function roue(f: Fab, x: number, y: number, z: number, r: number, larg = 0.35) {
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
function ailes(f: Fab, x: number, y: number, z: number, L = 2.2) {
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
function grue(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => {
    for (const s of [-1, 1]) { a.box(0.12, 1.7, 0.12, BOIS, 0, 0, s * 0.35); a.piece(0.1, 1.0, 0.1, BOIS, s * 0.35, 0.45, s * 0.35).rotation.x = s * 0.4 }
    for (const s of [-1, 1]) a.tore(0.7, 0.04, BOIS_F, 0, 0.95, s * 0.22)
    for (let i = 0; i < 8; i++) { const p = a.piece(0.06, 0.06, 0.48, BOIS, Math.cos(i / 8 * 6.283) * 0.7, 0.95 + Math.sin(i / 8 * 6.283) * 0.7, 0) ; p.castShadow = true }
    const fl = a.piece(0.12, 2.6, 0.12, BOIS, 0.55, 2.2, 0); fl.rotation.z = -0.5
    a.box(0.01, 1.4, 0.01, 0x3a2a1a, 1.18, 1.25, 0)
    a.box(0.3, 0.25, 0.3, MURS.pierre, 1.18, 1.0, 0)
  })
}
function barque(f: Fab, x: number, z: number, rot: number, L = 1.6, y = 0) {
  f.sous(x, y, z, rot, a => {
    a.box(L, 0.08, 0.42, BOIS_F, 0, 0, 0)
    for (const s of [-1, 1]) a.piece(L, 0.28, 0.06, BOIS, 0, 0.16, s * 0.27).rotation.x = s * 0.35
    const p = a.cone(0.33, 0.6, BOIS, L / 2 + 0.25, 0.04, 0, 4); p.rotation.z = -Math.PI / 2; p.position.set(L / 2 + 0.25, 0.18, 0); p.scale.set(1, 1, 0.9)
    for (const u of [-0.3, 0.3]) a.box(0.08, 0.04, 0.5, BOIS, u, 0.22, 0)
  })
}
function mannequin(f: Fab, x: number, z: number) {
  f.box(0.08, 1.2, 0.08, BOIS, x, 0, z)
  f.box(0.6, 0.06, 0.06, BOIS, x, 0.95, z)
  f.box(0.3, 0.45, 0.22, PAILLE, x, 0.6, z)
  f.boule(0.13, PAILLE, x, 1.2, z)
}
function rateliers(f: Fab, x: number, z: number, n = 4) {
  f.box(0.06, 1.1, 0.06, BOIS, x - 0.4, 0, z); f.box(0.06, 1.1, 0.06, BOIS, x + 0.4, 0, z)
  f.box(0.86, 0.05, 0.08, BOIS, x, 0.85, z)
  for (let i = 0; i < n; i++) { const u = x - 0.3 + i * 0.6 / (n - 1); f.box(0.03, 1.3, 0.03, BOIS_F, u, 0, z + 0.05); f.cone(0.04, 0.14, 0xb9bcc0, u, 1.3, z + 0.05, 4) }
}
function bouclier(f: Fab, x: number, y: number, z: number, c: number) {
  const b = f.cyl(0.2, 0.2, 0.04, c, x, y, z, 10); b.rotation.x = Math.PI / 2; b.position.y = y
  const o = f.cyl(0.06, 0.06, 0.05, 0xb9bcc0, x, y, z + 0.02, 6); o.rotation.x = Math.PI / 2; o.position.y = y
}
function tente(f: Fab, x: number, z: number, r: number, h: number, c: number, c2 = TOILE) {
  f.cone(r, h, c, x, 0, z, 6, 0)
  f.cone(r * 0.35, h * 0.35, c2, x, h * 0.65, z, 6, 0)
  f.box(0.02, 0.6, 0.02, BOIS_F, x, h - 0.05, z)
  f.box(0.02, 0.2, 0.3, c, x, h + 0.35, z + 0.15)
}
function bancPierre(f: Fab, x: number, z: number, rot = 0) { f.box(0.9, 0.08, 0.3, MURS.pierre, x, 0.32, z).rotation.y = rot; for (const s of [-1, 1]) f.box(0.12, 0.32, 0.26, SOCLE, x + Math.cos(rot) * s * 0.33, 0, z - Math.sin(rot) * s * 0.33) }
function rondins(f: Fab, x: number, z: number, n = 3, L = 1.2) {
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    const l = f.cyl(0.12, 0.12, L, 0x7c5533, x, 0, z - (n - 1) * 0.13 + j * 0.26 + i * 0.13, 7); l.rotation.z = Math.PI / 2; l.position.y = 0.12 + i * 0.22
  }
}
function planches(f: Fab, x: number, z: number, n = 6) { for (let i = 0; i < n; i++) f.box(1.4, 0.05, 0.3, i % 2 ? 0xb08a5a : 0xa07a4a, x, 0.05 + i * 0.055, z) ; f.box(0.1, 0.05, 0.3, BOIS_F, x - 0.6, 0, z); f.box(0.1, 0.05, 0.3, BOIS_F, x + 0.6, 0, z) }
function lanterne(f: Fab, x: number, y: number, z: number) {
  f.box(0.04, 0.04, 0.3, FER, x, y, z + 0.15)
  f.box(0.12, 0.18, 0.12, matFenetre, x, y - 0.2, z + 0.28)
  f.cone(0.1, 0.08, FER, x, y - 0.02, z + 0.28, 4)
}
function rocher(f: Fab, x: number, y: number, z: number, r: number, c = 0x8a8477) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat(c)); m.position.set(x, y, z); m.rotation.set(x * 3, z * 2, 0)
  m.castShadow = true; m.receiveShadow = true; f.add(m); return m
}

/* ───────── Modèles ───────── */

const MODELES: Record<string, Modele> = {
  /* — Base — */
  conseil(f) {
    const i = corps(f, { w: 3.3, d: 2.1, h1: 2.0, h2: 1.6, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 1.7, forme: 'croupe', z: -0.3, porte: 0, pw: 0.8, ph: 1.6, fen2: [-1.15, -0.4, 0.4, 1.15], chem: [-1.1, -0.5] })
    for (const x of [-1.15, -0.55, 0.55, 1.15]) f.arche(x, i.y0, i.zf + 0.01, 0.42, 0.75, 0.03, NOIR)
    for (const x of [-1.6, -0.85, 0.85, 1.6]) f.box(0.16, 3.6, 0.1, MURS.pierre, x, i.y0, i.zf + 0.04)
    // campanile sur le faîtage
    const yb = i.yt + i.hr - 0.15
    f.box(0.6, 0.75, 0.6, MURS.enduit, 0, yb, -0.3)
    f.arche(0, yb + 0.12, -0.3 + 0.31, 0.3, 0.3, 0.03, NOIR); f.arche(0.31, yb + 0.12, -0.3, 0.3, 0.3, 0.03, NOIR, 'x')
    f.cyl(0.06, 0.13, 0.2, OR, 0, yb + 0.25, -0.3, 8)
    f.pyr(0.9, 0.9, TOITS.bleu, 0, yb + 0.75, -0.3)
    for (let k = 0; k < 3; k++) f.box(2.0 - k * 0.3, 0.1, 0.3, CHAINE, 0, k * 0.1, i.zf + 0.2 + (2 - k) * 0.25)
    drapeauMat(f, -1.95, 1.2, 3.0, TOITS.bleu); drapeauMat(f, 1.95, 1.2, 3.0, 0xc9a34a)
  },
  maison_pierre(f, o, rnd) {
    corps(f, { w: 2.2, d: 1.8, h1: 1.6, h2: 1.4, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 1.9, forme: 'redents', fen: [-0.55], porte: 0.45, fen2: [-0.5, 0.5], cote: true })
    f.cheminee(1.0, 4.4, 0, 0.9)
    if (rnd(4) > 0.5) f.tonneau(1.45, 0.7)
    bancPierre(f, -0.5, 1.25)
  },
  entrepot(f) {
    const i = corps(f, { w: 3.3, d: 2.2, h1: 2.3, mat: 'bois', toit: TOITS.ardoise, hr: 1.6, porte: null, z: -0.3 })
    f.box(1.3, 1.7, 0.06, BOIS_F, 0, i.y0, i.zf + 0.02)
    f.piece(0.04, 1.7, 0.08, POUTRE, 0, i.y0 + 0.85, i.zf + 0.06)
    for (const s of [-1, 1]) f.piece(0.04, 2.0, 0.08, POUTRE, s * 0.33, i.y0 + 0.85, i.zf + 0.06).rotation.z = s * 0.6
    // gerbière et poulie
    f.box(0.8, 0.9, 0.5, MURS.bois, 0, i.yt - 0.3, i.zf - 0.2)
    f.gable(0.8, 1.0, 0.45, TOITS.ardoise, 0, i.yt + 0.6, i.zf - 0.15, MURS.bois, Math.PI / 2)
    f.box(0.5, 0.6, 0.04, NOIR, 0, i.yt - 0.2, i.zf + 0.06)
    f.piece(0.12, 0.12, 1.0, POUTRE, 0, i.yt + 0.55, i.zf + 0.3)
    f.box(0.01, 1.0, 0.01, 0x3a2a1a, 0, i.yt - 0.45, i.zf + 0.75); f.caisse(0, i.zf + 0.75, i.yt - 0.85, 0.35)
    for (const [x, z] of [[-1.2, 1.3], [-0.85, 1.55], [1.2, 1.35]]) f.caisse(x, z)
    f.caisse(-1.0, 1.4, 0.36, 0.3)
    for (const [x, z] of [[1.6, 0.9], [1.5, 1.6], [1.7, 1.3]]) sac(f, x, z)
  },
  cimetiere(f) {
    f.sol(3.6, 3.6, 0x6f8a4f)
    const m = 1.75
    for (const [a, b, c, d] of [[-m, -m, m, -m], [m, -m, m, m], [-m, -m, -m, m]]) { const L = Math.hypot(c - a, d - b); f.box(c === a ? 0.25 : L, 0.5, c === a ? L : 0.25, MURS.pierre, (a + c) / 2, 0, (b + d) / 2) }
    for (const s of [-1, 1]) { f.box(1.25, 0.5, 0.25, MURS.pierre, s * 1.12, 0, m); f.box(0.3, 1.1, 0.3, MURS.pierre, s * 0.5, 0, m); f.boule(0.12, CHAINE, s * 0.5, 1.2, m) }
    for (const [x, z] of [[-1.1, -1.0], [-0.4, -1.1], [0.9, -1.0], [-1.2, 0.0], [1.1, 0.1], [-0.9, 0.9], [1.0, 1.0]]) f.arche(x, 0, z, 0.32, 0.3, 0.08, 0x9b968a)
    for (const [x, z] of [[0.3, -1.0], [-0.3, 0.6], [0.6, 0.9]]) { f.box(0.07, 0.7, 0.07, 0x9b968a, x, 0, z); f.piece(0.32, 0.07, 0.07, 0x9b968a, x, 0.5, z) }
    // calvaire
    f.box(0.6, 0.2, 0.6, SOCLE); f.box(0.4, 0.2, 0.4, SOCLE, 0, 0.2); f.box(0.12, 1.8, 0.12, MURS.pierre, 0, 0.4); f.piece(0.6, 0.12, 0.12, MURS.pierre, 0, 1.85, 0)
    f.cone(0.5, 2.0, 0x24452f, 1.25, 0.3, -0.35, 7, 0); f.cyl(0.08, 0.1, 0.4, 0x4a3222, 1.25, 0, -0.35, 5)
  },
  ecole(f) {
    const i = corps(f, { w: 2.9, d: 1.9, h1: 1.8, mat: 'enduit', toit: TOITS.bleu, hr: 1.5, porte: 0.29, fen: [-0.87, -0.29, 0.87], cote: true })
    // clocheton-mur sur le pignon
    const x = 1.25, y = i.yt + i.hr - 0.35
    f.box(0.22, 0.9, 0.7, MURS.pierre, x, y, 0)
    f.arche(x + 0.12, y + 0.2, 0, 0.36, 0.25, 0.02, NOIR, 'x')
    f.cyl(0.06, 0.13, 0.18, OR, x + 0.12, y + 0.25, 0, 8)
    f.gable(0.3, 0.8, 0.25, TOITS.bleu, x, y + 0.9, 0)
    for (const z of [1.35, 1.75]) f.box(1.4, 0.06, 0.25, BOIS, -0.5, 0.3, z)
    f.box(0.8, 0.55, 0.06, 0x2f3b33, 1.3, 0.5, 1.4); f.box(0.06, 1.05, 0.06, BOIS_F, 1.3, 0, 1.36)
    f.arbre(-1.6, 1.4, 0.8)
  },
  ecuries(f) {
    const i = corps(f, { w: 3.4, d: 1.7, h1: 1.5, mat: 'bois', toit: TOITS.chaume, hr: 1.3, porte: null, z: -0.6 })
    for (const x of [-1.2, -0.4, 0.4, 1.2]) { f.box(0.55, 0.65, 0.05, BOIS_F, x, i.y0, i.zf + 0.02); f.box(0.55, 0.5, 0.04, NOIR, x, i.y0 + 0.7, i.zf + 0.01) }
    animal(f, -0.8, 1.25, -Math.PI / 2, 'cheval'); animal(f, 0.9, 1.3, -Math.PI / 2 + 0.3, 'cheval', 0x3d2a1b)
    f.box(0.9, 0.3, 0.3, BOIS_F, 0.0, 0, 0.6); f.box(0.8, 0.04, 0.22, matEau, 0.0, 0.27, 0.6)
    botte(f, 1.7, 0.6); botte(f, 1.7, 1.1); botte(f, 1.7, 0.85, 0.3, 0.2)
  },
  /* — Santé — */
  medecin(f) {
    const i = corps(f, { w: 2.3, d: 1.8, h1: 1.7, h2: 1.4, j: 0.15, mat: 'pierre', toit: TOITS.vert, hr: 1.6, porte: 0.35, fen: [-0.6], fen2: [-0.29, 0.29], chem: [-0.7, -0.4] })
    // porche
    for (const s of [-1, 1]) f.box(0.1, 1.5, 0.1, BOIS, 0.35 + s * 0.45, 0, i.zf + 0.75)
    const p = f.piece(1.1, 0.05, 0.9, TOITS.vert, 0.35, i.y0 + 1.5, i.zf + 0.4); p.rotation.x = 0.3
    panneau(f, -1.0, i.y0 + 1.5, i.zf, 0x2f6a4a, (x, y, z) => { f.piece(0.1, 0.26, 0.07, 0xffffff, x, y, z); f.piece(0.1, 0.07, 0.26, 0xffffff, x, y, z) })
    bancPierre(f, -0.55, i.zf + 0.55)
    for (const [x, c] of [[1.4, 0x9a6b40], [1.6, 0x6f8f4d], [1.5, 0xa8603a]] as const) f.vase(x, i.zf + 0.3 + (x - 1.4), 1.3, c)
  },
  barbier(f) {
    const i = corps(f, { w: 1.6, d: 1.6, h1: 1.6, h2: 1.4, j: 0.12, mat: 'enduit', toit: TOITS.bleu, hr: 2.0, porte: 0.3, ph: 1.2, fen2: [0], x: -0.4 })
    // perche rayée
    for (let k = 0; k < 8; k++) f.cyl(0.07, 0.07, 0.2, k % 2 ? 0xffffff : 0xb3352b, 0.55, 0.3 + k * 0.2, i.zf + 0.1, 8)
    f.boule(0.1, OR, 0.55, 1.98, i.zf + 0.1)
    // bassins de barbier suspendus (l'enseigne traditionnelle)
    f.piece(0.05, 0.05, 0.6, FER, -0.95, i.y0 + 1.5, i.zf + 0.3)
    for (const z of [0.2, 0.45]) { const b = f.cyl(0.15, 0.08, 0.06, OR, -0.95, i.y0 + 1.2, i.zf + z, 10); b.rotation.x = Math.PI / 2; b.position.y = i.y0 + 1.2 }
    // fauteuil et bassin dehors
    f.box(0.45, 0.06, 0.45, BOIS, 1.0, 0.4, 0.9); f.box(0.45, 0.5, 0.06, BOIS, 1.0, 0.4, 0.69)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.05, 0.4, 0.05, BOIS_F, 1.0 + sx * 0.19, 0, 0.9 + sz * 0.19)
    f.cyl(0.06, 0.06, 0.7, BOIS_F, 1.6, 0, 0.5, 6); f.cyl(0.22, 0.12, 0.1, 0xb07a3a, 1.6, 0.7, 0.5, 10)
    f.sous(1.3, 0, -0.7, 0, a => corps(a, { w: 1.0, d: 1.2, h1: 1.2, mat: 'bois', toit: TOITS.chaume, hr: 0.7, porte: null, socle: 0.15 }))
  },
  /* — Commerces — */
  auberge(f, _o, rnd) {
    const i = corps(f, { w: 3.0, d: 1.9, h1: 1.8, h2: 1.6, j: 0.18, mat: 'pierre', toit: TOITS.rouge, hr: 1.9, x: -0.4, z: -0.6, porte: -0.4, pw: 0.7, ph: 1.45, fen: [-1.35, 0.55], fen2: [-1.25, -0.4, 0.45], chem: [-1.1, -0.5] })
    f.sous(1.45, 0, 0.55, -Math.PI / 2, a => corps(a, { w: 2.1, d: 1.3, h1: 1.6, h2: 1.2, j: 0.12, mat: 'bois', haut: 'enduit', toit: TOITS.rouge, hr: 1.4, porte: 0.2, fen: [-0.6], fen2: [-0.5, 0.5] }))
    panneau(f, -1.4, i.y0 + 1.7, i.zf, 0x6b2e1e, (x, y, z) => f.boule(0.1, OR, x, y, z))
    lanterne(f, 0.3, i.y0 + 1.4, i.zf)
    charrette(f, -0.9, 1.45, 0.3, 0x9a7a52)
    f.tonneau(-1.95, 0.6); f.tonneau(-1.95, 1.05); f.tonneau(-1.95, 0.83, 0.5, rnd(1) > 0.5)
    f.box(0.7, 0.3, 0.25, BOIS_F, 0.55, 0, 1.6); f.box(0.6, 0.03, 0.17, matEau, 0.55, 0.27, 1.6)
  },
  comptoir(f) {
    const i = corps(f, { w: 2.7, d: 1.9, h1: 1.9, h2: 1.3, j: 0.15, mat: 'pierre', toit: TOITS.vert, hr: 1.6, porte: -0.95, fen2: [-0.65, 0.65], chem: [0.9, -0.4] })
    for (const x of [-0.1, 0.8]) {
      f.arche(x, i.y0 + 0.3, i.zf + 0.01, 0.7, 0.7, 0.03, NOIR)
      f.box(0.78, 0.07, 0.4, BOIS, x, i.y0 + 0.5, i.zf + 0.2)
      for (const [u, c] of [[-0.2, 0xc04a3a], [0, 0xd3a03a], [0.2, 0x5a7a9a]] as const) f.box(0.14, 0.1, 0.14, c, x + u, i.y0 + 0.57, i.zf + 0.2)
    }
    auvent(f, 0.35, i.y0 + 1.7, i.zf, 2.0, 0.7, TOITS.vert)
    for (const [x, z] of [[-1.5, 1.3], [1.6, 1.3], [1.5, 1.7]]) f.caisse(x, z)
    sac(f, -1.6, 1.8); sac(f, -1.3, 1.75)
    // balance
    f.box(0.06, 0.8, 0.06, FER, -1.4, 0, 0.9 + 0.3); f.piece(0.6, 0.03, 0.03, FER, -1.4, 0.8, 1.2)
    for (const s of [-1, 1]) f.cyl(0.1, 0.08, 0.03, OR, -1.4 + s * 0.28, 0.55, 1.2, 8)
  },
  banque(f) {
    const i = corps(f, { w: 2.8, d: 2.1, h1: 2.0, h2: 1.6, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 1.8, forme: 'croupe', porte: 0, pw: 0.7, ph: 1.5, fen: [-0.9, 0.9], fen2: [-0.9, 0, 0.9] })
    for (const x of [-1.35, -0.45, 0.45, 1.35]) { f.box(0.18, 3.6, 0.1, CHAINE, x, i.y0, i.zf + 0.05); f.box(0.26, 0.15, 0.16, CHAINE, x, i.y0 + 3.5, i.zf + 0.06) }
    for (const x of [-0.9, 0.9]) for (let k = 0; k < 4; k++) f.box(0.025, 0.5, 0.025, FER, x - 0.15 + k * 0.1, i.y0 + 0.6, i.zf + 0.08)
    // échauguette d'angle
    f.cone(0.38, 0.6, MURS.pierre, 1.45, i.y1 - 0.3, i.zf + 0.05, 8, 0).rotation.x = Math.PI
    f.cyl(0.38, 0.38, 1.3, MURS.pierre, 1.45, i.y1, i.zf + 0.05, 8)
    f.cone(0.45, 1.1, TOITS.ardoise, 1.45, i.y1 + 1.3, i.zf + 0.05, 8, 0)
    f.meurtriere(1.45, i.y1 + 0.5, i.zf + 0.44)
    const d = f.cyl(0.26, 0.26, 0.05, OR, 0, i.y0 + 1.75, i.zf + 0.05, 14); d.rotation.x = Math.PI / 2; d.position.y = i.y0 + 1.75
    for (let k = 0; k < 3; k++) f.box(1.4 - k * 0.3, 0.1, 0.25, CHAINE, 0, k * 0.1, i.zf + 0.15 + (2 - k) * 0.2)
  },
  guilde(f) {
    // haute maison à pignon sur rue, bannières des métiers
    f.sous(0, 0, -0.1, -Math.PI / 2, a => {
      const i = corps(a, { w: 2.6, d: 2.4, h1: 1.8, h2: 1.6, j: 0.18, mat: 'pierre', haut: 'enduit', toit: TOITS.vert, hr: 2.4, entree: 'x', porte: 0, pw: 0.7, ph: 1.45, fen: [-0.75, 0.75], fen2: [-0.85, -0.3, 0.3, 0.85], chem: [-0.9, 0.6] })
      a.croisee(i.xf + 0.01, i.yt + 0.5, 0, 0.4, 0.6, 'x')
      a.croisee(i.xf + 0.01, i.yt + 1.3, 0, 0.26, 0.4, 'x')
      for (const [u, c] of [[-1.05, 0xb3352b], [1.05, 0x3f5f80]] as const) {
        a.box(0.04, 1.1, 0.34, c, i.xf + 0.06, i.y1 + 0.25, u)
        a.boule(0.08, OR, i.xf + 0.08, i.y1 + 0.85, u)
      }
    })
    panneau(f, 1.0, 1.9, 1.2, 0x2e5a3c, (x, y, z) => { f.piece(0.1, 0.24, 0.05, OR, x, y, z).rotation.x = 0.7; f.piece(0.1, 0.24, 0.05, 0xb9bcc0, x, y, z).rotation.x = -0.7 })
    f.caisse(-1.5, 1.3); f.tonneau(-1.5, 1.75)
  },
  cordonnier(f) {
    const i = corps(f, { w: 2.1, d: 1.7, h1: 1.7, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.rouge, hr: 1.5, porte: 0.55, fen2: [-0.29, 0.29], chem: [-0.6, -0.4] })
    f.box(0.8, 0.65, 0.04, NOIR, -0.4, i.y0 + 0.45, i.zf + 0.02)
    f.box(0.86, 0.06, 0.4, BOIS, -0.4, i.y0 + 0.4, i.zf + 0.2)
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { f.box(0.08, 0.1, 0.16, CUIR, -0.65 + k * 0.25 + s * 0.05, i.y0 + 0.46, i.zf + 0.22); f.box(0.08, 0.12, 0.06, CUIR, -0.65 + k * 0.25 + s * 0.05, i.y0 + 0.5, i.zf + 0.16) }
    panneau(f, -1.0, i.y0 + 1.6, i.zf, 0xe0d2b0, (x, y, z) => { f.piece(0.1, 0.24, 0.1, NOIR, x, y + 0.04, z - 0.05); f.piece(0.1, 0.08, 0.2, NOIR, x, y - 0.1, z) })
    f.box(0.3, 0.4, 0.3, BOIS_F, 1.4, 0, 1.2); f.box(0.06, 0.25, 0.06, FER, 1.4, 0.4, 1.2)
  },
  menuisier(f) {
    const i = corps(f, { w: 2.2, d: 1.9, h1: 1.8, mat: 'bois', toit: TOITS.chaume, hr: 1.7, x: -0.6, porte: 0.29, fen: [-0.45], chem: [-0.6, -0.4] })
    // hangar ouvert
    for (const [x, z] of [[1.7, -0.85], [1.7, 0.85]]) f.box(0.12, 1.4, 0.12, POUTRE, x, 0, z)
    const pan = f.piece(1.35, 0.06, 2.1, TOITS.chaume, 1.1, 1.7, 0); pan.rotation.z = -0.4
    f.box(1.0, 0.08, 0.45, BOIS, 1.05, 0.7, 0); for (const s of [-1, 1]) f.box(0.08, 0.7, 0.4, BOIS_F, 1.05 + s * 0.42, 0, 0)
    for (const s of [-1, 1]) { f.box(0.06, 0.5, 0.5, BOIS_F, -0.4 + s * 0.45, 0, 1.35); }
    f.box(1.3, 0.05, 0.25, 0xb08a5a, -0.4, 0.5, 1.35)
    planches(f, 1.2, 1.5)
    // une chaise finie
    f.box(0.35, 0.05, 0.35, BOIS, -1.5, 0.4, 1.3); f.box(0.35, 0.45, 0.05, BOIS, -1.5, 0.4, 1.13)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.04, 0.4, 0.04, BOIS_F, -1.5 + sx * 0.14, 0, 1.3 + sz * 0.14)
    void i
  },
  teinturier(f) {
    const i = corps(f, { w: 2.2, d: 1.7, h1: 1.8, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.bleu, hr: 1.5, x: -0.6, z: -0.8, porte: 0.29, fen: [-0.29], fen2: [-0.29, 0.29], chem: [0.6, -0.3] })
    for (const [x, c] of [[-1.3, 0xa8322b], [-0.5, 0x2f4f8f], [0.3, 0xd4a02a]] as const) {
      f.cyl(0.33, 0.3, 0.55, BOIS_F, x, 0, 0.75, 10); f.cyl(0.36, 0.36, 0.04, FER, x, 0.4, 0.75, 10)
      f.cyl(0.29, 0.29, 0.02, c, x, 0.53, 0.75, 10)
    }
    // séchoir à étoffes
    for (const x of [0.8, 1.95]) f.box(0.1, 1.9, 0.1, BOIS, x, 0, 1.45)
    f.box(1.3, 0.07, 0.07, BOIS, 1.37, 1.85, 1.45)
    for (const [k, c] of [[0, 0xa8322b], [1, 0x2f4f8f], [2, 0xd4a02a], [3, 0x5f8a3a]] as const) f.box(0.25, 1.0, 0.03, c, 0.98 + k * 0.28, 0.85, 1.45)
    f.box(1.3, 0.07, 0.07, BOIS, 1.37, 1.85, 0.5); for (const x of [0.8, 1.95]) f.box(0.1, 1.9, 0.1, BOIS, x, 0, 0.5)
    for (const [k, c] of [[0, 0x7a3a8a], [1, 0xd06a2a], [2, 0x2f6f6f]] as const) f.box(0.3, 0.9, 0.03, c, 1.05 + k * 0.33, 0.95, 0.5)
    void i
  },
  ceinturier(f) {
    const i = corps(f, { w: 1.9, d: 1.7, h1: 1.6, h2: 1.3, j: 0.15, mat: 'bois', haut: 'bois', toit: TOITS.chaume, hr: 1.7, x: -0.4, porte: 0.3, fen: [-0.4], fen2: [-0.35, 0.35] })
    for (const x of [0.9, 1.8]) f.box(0.08, 1.5, 0.08, BOIS, x, 0, 0.9)
    f.box(1.0, 0.06, 0.06, BOIS, 1.35, 1.45, 0.9)
    for (let k = 0; k < 6; k++) { f.box(0.07, 0.8 + (k % 3) * 0.12, 0.02, k % 2 ? CUIR : 0x5a3a24, 0.98 + k * 0.15, 1.45 - 0.8 - (k % 3) * 0.12, 0.92); f.box(0.1, 0.06, 0.03, OR, 0.98 + k * 0.15, 0.6 - (k % 3) * 0.12, 0.93) }
    panneau(f, -1.2, i.y0 + 1.5, i.zf, 0x5a3a24, (x, y, z) => { const t = f.tore(0.1, 0.025, OR, x, y, z); t.rotation.y = Math.PI / 2 })
    f.box(0.6, 0.4, 0.4, BOIS_F, 1.3, 0, -0.5); f.box(0.5, 0.05, 0.35, CUIR, 1.3, 0.4, -0.5)
  },
  boulangerie(f) {
    const i = corps(f, { w: 2.2, d: 1.8, h1: 1.7, h2: 1.3, j: 0.12, mat: 'enduit', toit: TOITS.rouge, hr: 1.5, x: -0.55, porte: 0.29, fen: [-0.29], fen2: [-0.29, 0.29] })
    // four à pain en dôme
    f.box(1.4, 0.45, 1.5, SOCLE, 1.25, 0, -0.25)
    f.dome(0.68, 0xb7a58a, 1.25, 0.45, -0.25)
    f.arche(1.25, 0.5, 0.45, 0.3, 0.12, 0.05, matBraise)
    f.cheminee(1.25, 0.9, -0.65, 0.9)
    rondins(f, 1.3, 1.0, 2, 0.8)
    // étal de pains
    f.box(0.9, 0.06, 0.4, BOIS, -0.55, i.y0 + 0.45, i.zf + 0.3); f.box(0.06, 0.75, 0.06, BOIS_F, -0.95, 0, i.zf + 0.45); f.box(0.06, 0.75, 0.06, BOIS_F, -0.15, 0, i.zf + 0.45)
    for (let k = 0; k < 4; k++) f.boule(0.1, 0xc08a4a, -0.85 + k * 0.2, i.y0 + 0.55, i.zf + 0.3).scale.set(1.4, 0.7, 1)
    panneau(f, -1.5, i.y0 + 1.5, i.zf, 0x7a4a2a, (x, y, z) => { const t = f.tore(0.09, 0.03, 0xc08a4a, x, y, z); t.rotation.y = Math.PI / 2 })
  },
  parfumerie(f) {
    const i = corps(f, { w: 2.1, d: 1.7, h1: 1.7, h2: 1.4, j: 0.12, mat: 'enduit', haut: 'enduit', toit: TOITS.bleu, hr: 1.5, x: 0.3, porte: 0.6, fen: [0], fen2: [-0.29, 0.29] })
    // tourelle d'angle
    f.cyl(0.5, 0.5, 3.7, MURS.enduit, -0.95, 0, 0.55, 10)
    f.cone(0.62, 1.7, TOITS.bleu, -0.95, 3.7, 0.55, 10, 0); f.boule(0.08, OR, -0.95, 5.45, 0.55)
    for (const y of [1.0, 2.4]) f.fenetre(-0.95, y, 1.05, 0.2, 0.45)
    // jardinières fleuries
    for (const u of [-0.29, 0.29]) {
      f.box(0.45, 0.12, 0.16, BOIS, 0.3 + u, i.y1 + 0.27, i.zf2 + 0.08)
      for (let k = 0; k < 3; k++) f.boule(0.07, [0xd7769a, 0xb06ad0, 0xe8c25a][k], 0.3 + u - 0.14 + k * 0.14, i.y1 + 0.43, i.zf2 + 0.08)
    }
    for (const x of [1.3, 1.55]) for (const c of [0x8a6ad0]) f.vase(x, 1.3, 1.1, c)
  },
  herboristerie(f) {
    const i = corps(f, { w: 2.2, d: 1.6, h1: 1.8, mat: 'bois', toit: TOITS.vert, hr: 1.8, z: -0.9, porte: 0.5, fen: [-0.5], chem: [-0.7, -0.3] })
    // bouquets d'herbes qui sèchent sous l'avant-toit
    for (let k = 0; k < 6; k++) { f.box(0.01, 0.15, 0.01, 0x3a2a1a, -1.0 + k * 0.4, i.yt - 0.2, i.zf + 0.3); f.cone(0.07, 0.22, k % 2 ? 0x6b8a3a : 0x8a9a4a, -1.0 + k * 0.4, i.yt - 0.42, i.zf + 0.3, 5, 0).rotation.x = Math.PI }
    // jardin de simples
    cloture(f, -1.9, 0.15, 1.9, 1.95, true)
    for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) {
      const x = -1.5 + k * 0.6, z = 0.5 + r * 0.45
      if (Math.abs(x) < 0.4 && r === 2) continue
      f.boule(0.13, [0x4d7d45, 0x6b9a4a, 0x5a8a6a][(k + r) % 3], x, 0.1, z).scale.y = 0.8
      if ((k + r) % 3 === 0) f.boule(0.05, [0xb06ad0, 0xe8c25a][r % 2], x, 0.22, z)
    }
  },
  alchimiste(f) {
    // tour ronde de travers, fumées colorées
    f.cyl(1.0, 1.1, 0.4, SOCLE, -0.3, 0, -0.3, 10)
    f.cyl(0.92, 1.0, 3.6, MURS.enduit, -0.3, 0.4, -0.3, 10)
    for (const y of [1.4, 2.6]) f.cyl(0.98 - y * 0.02, 0.98 - y * 0.02, 0.08, POUTRE, -0.3, y, -0.3, 10)
    const t = f.cone(1.2, 2.2, TOITS.vert, -0.3, 4.0, -0.3, 10, 0); t.rotation.z = 0.12
    f.boule(0.1, OR, -0.15, 6.2, -0.3)
    f.porte(-0.3, 0.68, 0.55, 1.2, 'z', 0.4)
    for (const [y, a] of [[1.8, 0.5], [3.0, -0.4]]) f.fenetre(-0.3 + Math.sin(a) * 0.98, y, -0.3 + Math.cos(a) * 0.98, 0.3, 0.5)
    f.cheminee(0.0, 3.6, -0.9, 1.8)
    // chaudron
    f.cyl(0.35, 0.25, 0.4, NOIR, 1.2, 0.12, 0.9, 10); f.cyl(0.3, 0.3, 0.02, 0x5ad06a, 1.2, 0.5, 0.9, 10)
    for (const a of [0, 2.1, 4.2]) f.box(0.05, 0.15, 0.05, NOIR, 1.2 + Math.cos(a) * 0.25, 0, 0.9 + Math.sin(a) * 0.25)
    f.box(0.5, 0.1, 0.4, matBraise, 1.2, 0, 0.9)
    f.smoke.push(new THREE.Vector3(1.2, 0.6, 0.9))
    for (const [x, c] of [[1.4, 0x5ad06a], [1.6, 0x8a5ad0], [1.5, 0xd05a8a]] as const) f.vase(x, -0.6 - (x - 1.4), 0.9, c)
  },
  /* — Industries & artisanat — */
  forge(f) {
    const i = corps(f, { w: 2.2, d: 2.0, h1: 1.9, mat: 'pierre', toit: TOITS.ardoise, hr: 1.6, x: -0.65, porte: 0.29, fen: [-0.45] })
    for (const z of [-0.85, 0.85]) f.box(0.14, 1.6, 0.14, POUTRE, 1.75, 0, z)
    const pan = f.piece(1.4, 0.06, 2.2, TOITS.ardoise, 1.1, 1.85, 0); pan.rotation.z = -0.35
    // foyer et hotte
    f.box(0.8, 0.7, 0.8, SOCLE, 0.85, 0, -0.5); f.box(0.6, 0.06, 0.6, matBraise, 0.85, 0.7, -0.5)
    f.box(0.7, 0.5, 0.7, SOCLE, 0.85, 1.6, -0.5); f.cheminee(0.85, 2.1, -0.5, 1.8)
    f.box(0.5, 0.2, 0.3, CUIR, 0.25, 0.6, -0.5)
    f.box(0.3, 0.45, 0.3, BOIS_F, 1.1, 0, 0.5); f.box(0.45, 0.14, 0.2, FER, 1.1, 0.45, 0.5); f.cone(0.08, 0.2, FER, 1.4, 0.48, 0.5, 4).rotation.z = -Math.PI / 2
    f.tonneau(1.6, 0.3)
    f.smoke.push(new THREE.Vector3(0.85, 0.8, -0.5))
    void i
  },
  charbonniere(f) {
    f.sol(3.6, 3.6, 0x4a4036)
    f.dome(1.15, 0x3a342e, -0.2, 0, -0.2, 9)
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; f.box(0.25, 0.08, 0.25, 0x5a4a3a, -0.2 + Math.cos(a) * 1.0, 0.2, -0.2 + Math.sin(a) * 1.0).rotation.y = a }
    for (const [x, z] of [[-0.2, -0.2], [0.4, 0.3], [-0.7, 0.2]]) f.smoke.push(new THREE.Vector3(x, 1.0, z))
    f.box(0.15, 0.06, 0.15, matBraise, -0.2, 1.12, -0.2)
    rondins(f, 1.3, -1.0, 3, 1.1); rondins(f, -1.3, 1.3, 2, 0.9)
    tente(f, 1.3, 1.2, 0.7, 1.3, 0x7a6448, 0x5a4a3a)
    f.box(0.04, 1.3, 0.04, BOIS, 0.6, 0, 1.4).rotation.z = 0.2
  },
  moulin_eau(f) {
    const i = corps(f, { w: 2.2, d: 1.9, h1: 1.9, h2: 1.2, j: 0, mat: 'pierre', haut: 'enduit', toit: TOITS.rouge, hr: 1.6, x: -0.65, porte: 0.29, fen: [-0.5], fen2: [-0.29, 0.29], chem: [-0.6, -0.4] })
    // bief
    f.box(0.95, 0.06, 3.6, 0x4a3d2c, 1.4, 0, 0); f.box(0.85, 0.04, 3.6, matEau, 1.4, 0.04, 0)
    for (const s of [-1, 1]) f.box(0.12, 0.3, 3.6, SOCLE, 1.4 + s * 0.48, 0, 0)
    f.sous(1.4, 0, 0, Math.PI / 2, a => roue(a, 0, 0.95, 0, 0.9, 0.5))
    f.box(0.2, 0.2, 0.4, BOIS_F, 0.65, 0.85, 0)
    sac(f, -1.2, 1.4); sac(f, -0.9, 1.5); sac(f, -1.05, 1.45, 0.25)
    void i
  },
  moulin_vent(f) {
    // moulin sur pivot : cabine de bois sur un chevalet
    f.box(2.0, 0.14, 0.14, BOIS); f.box(0.14, 0.14, 2.0, BOIS)
    for (const s of [-1, 1]) {
      f.piece(0.1, 1.2, 0.1, BOIS, s * 0.4, 0.55, 0).rotation.z = s * 0.6
      f.piece(0.1, 1.2, 0.1, BOIS, 0, 0.55, s * 0.4).rotation.x = -s * 0.6
    }
    f.cyl(0.18, 0.2, 1.5, BOIS_F, 0, 0, 0, 8)
    f.box(1.3, 1.6, 1.1, MURS.bois, 0, 1.4, 0); f.planches(1.3, 1.6, 1.1, 1.4)
    f.toit(1.6, 1.4, 0.8, TOITS.chaume, 0, 3.0, 0, MURS.bois, 1.3)
    f.fenetre(0.66, 2.3, 0, 0.3, 0.35, 'x')
    ailes(f, 0, 2.5, 0.65, 2.0)
    f.piece(0.1, 0.1, 1.9, BOIS, 0, 1.0, -1.1).rotation.x = 0.6
    for (let k = 0; k < 5; k++) f.piece(0.5, 0.04, 0.08, BOIS, 0, 0.3 + k * 0.25, -0.75 - k * 0.15)
    sac(f, 1.0, 1.0); sac(f, 1.3, 0.8)
  },
  tannerie(f) {
    const i = corps(f, { w: 2.4, d: 1.6, h1: 1.8, mat: 'bois', toit: TOITS.chaume, hr: 1.6, x: -0.3, z: -0.95, porte: 0.6, fen: [-0.6] })
    // fosses de tannage
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
      const x = -1.45 + k * 0.62, z = 0.45 + r * 0.62, c = [0x6a4a2a, 0x8a7a3a, 0x5a5048][(k + r) % 3]
      f.box(0.56, 0.14, 0.56, SOCLE, x, 0, z); f.box(0.42, 0.02, 0.42, c, x, 0.14, z)
    }
    // peaux tendues
    for (const [x, z] of [[1.3, 0.3], [1.5, 1.2]]) {
      for (const s of [-1, 1]) f.box(0.07, 1.2, 0.07, BOIS, x + s * 0.4, 0, z)
      f.box(0.85, 0.05, 0.05, BOIS, x, 1.15, z); f.box(0.85, 0.05, 0.05, BOIS, x, 0.2, z)
      f.box(0.65, 0.8, 0.02, 0xc8a070, x, 0.3, z)
    }
    void i
  },
  tissage(f) {
    const i = corps(f, { w: 3.3, d: 1.9, h1: 1.8, h2: 1.5, j: 0.15, mat: 'bois', haut: 'enduit', toit: TOITS.chaume, hr: 1.8, z: -0.4, porte: -0.3, fen: [-1.2, 0.5, 1.2], fen2: [-1.35, -0.8, -0.27, 0.27, 0.8, 1.35] })
    // métier à tisser sous auvent
    f.box(0.9, 0.06, 0.6, BOIS, 0.8, 0.7, 1.3)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.06, 1.2, 0.06, BOIS_F, 0.8 + sx * 0.42, 0, 1.3 + sz * 0.27)
    f.box(0.84, 0.5, 0.02, 0xc04a3a, 0.8, 0.75, 1.3)
    for (const [x, z] of [[-1.4, 1.3], [-1.05, 1.5], [-1.25, 1.6]]) f.box(0.45, 0.35, 0.4, 0xf0ece0, x, z === 1.6 ? 0.35 : 0, z)
    for (let k = 0; k < 4; k++) f.tore(0.08, 0.04, [0xc04a3a, 0x3f5f80, 0xd4a02a, 0x5f8a3a][k], -0.3 + k * 0.2, i.y0 + 1.2, i.zf + 0.06)
  },
  boucher(f) {
    const i = corps(f, { w: 2.3, d: 1.7, h1: 1.7, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.rouge, hr: 1.5, z: -0.4, porte: 0.6, fen2: [-0.29, 0.29], chem: [-0.7, -0.4] })
    f.box(1.0, 0.6, 0.04, NOIR, -0.35, i.y0 + 0.5, i.zf + 0.02)
    f.box(1.1, 0.07, 0.45, 0xd8d2c4, -0.35, i.y0 + 0.45, i.zf + 0.22)
    auvent(f, -0.2, i.y0 + 1.55, i.zf, 1.8, 0.75, 0xb3352b)
    f.box(1.5, 0.04, 0.04, FER, -0.2, i.y0 + 1.25, i.zf + 0.5)
    for (let k = 0; k < 5; k++) f.cone(0.1, 0.32, k % 2 ? 0x9a4a3a : 0xb0604a, -0.8 + k * 0.3, i.y0 + 0.9, i.zf + 0.5, 6, 0).rotation.x = Math.PI
    f.cyl(0.25, 0.28, 0.6, BOIS_F, 1.2, 0, 1.3, 8); f.box(0.2, 0.12, 0.03, 0xb9bcc0, 1.2, 0.62, 1.3)
    cloture(f, 0.9, -1.4, 1.9, -0.3); animal(f, 1.4, -0.85, 0.4, 'cochon')
  },
  maconnerie(f) {
    corps(f, { w: 1.9, d: 1.6, h1: 1.6, mat: 'pierre', toit: TOITS.rouge, hr: 1.3, x: -0.95, z: -0.9, porte: 0.3, fen: [-0.4] })
    grue(f, 1.0, -0.6, -0.3)
    for (const [x, z, y] of [[-1.3, 0.8, 0], [-0.75, 0.8, 0], [-1.05, 0.8, 0.4], [-1.3, 1.35, 0], [0.2, 1.4, 0]]) f.box(0.5, 0.4, 0.4, 0xc4bfb4, x, y, z)
    f.box(0.8, 0.25, 0.45, BOIS_F, 0.9, 0, 1.4); f.box(0.7, 0.03, 0.35, 0xd8d4c8, 0.9, 0.24, 1.4)
    // échafaudage
    for (const x of [-1.9, -0.1]) f.box(0.07, 2.2, 0.07, BOIS, x, 0, -0.0)
    for (const y of [0.9, 1.8]) f.box(1.85, 0.06, 0.35, BOIS, -1.0, y, -0.1)
  },
  armurerie(f) {
    const i = corps(f, { w: 2.4, d: 1.9, h1: 1.9, h2: 1.2, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 1.3, forme: 'plat', x: -0.4, z: -0.5, porte: 0.3, fen: [-0.6], fen2: [-0.6, 0.6], chem: [0.6, -0.3] })
    for (const [x, c] of [[-0.9, 0xb3352b], [0.1, 0x3f5f80], [0.9, 0xd4a02a]] as const) bouclier(f, x, i.y1 + 0.2, i.zf + 0.04, c)
    // armures sur mannequins
    for (const x of [1.3, 1.75]) {
      f.box(0.06, 1.0, 0.06, BOIS, x, 0, 1.0); f.box(0.36, 0.5, 0.24, 0xa0a4a8, x, 0.85, 1.0)
      f.dome(0.13, 0xa0a4a8, x, 1.38, 1.0); f.box(0.5, 0.07, 0.07, 0xa0a4a8, x, 1.25, 1.0)
    }
    rateliers(f, -1.1, 1.2, 5)
    panneau(f, 0.85, i.y0 + 1.6, i.zf, NOIR, (x, y, z) => { f.piece(0.1, 0.34, 0.03, 0xb9bcc0, x, y, z).rotation.x = 0.7; f.piece(0.1, 0.34, 0.03, 0xb9bcc0, x, y, z).rotation.x = -0.7 })
  },
  marechal(f) {
    // forge ouverte et travail à ferrer
    for (const [x, z] of [[-1.6, -1.2], [0.2, -1.2], [-1.6, 0.4], [0.2, 0.4]]) f.box(0.14, 1.8, 0.14, POUTRE, x, 0, z)
    f.toit(2.3, 2.2, 1.0, TOITS.ardoise, -0.7, 1.8, -0.4, POUTRE)
    f.box(0.8, 0.7, 0.7, SOCLE, -1.2, 0, -0.8); f.box(0.6, 0.06, 0.5, matBraise, -1.2, 0.7, -0.8); f.cheminee(-1.2, 0.76, -0.95, 2.6)
    f.box(0.3, 0.45, 0.3, BOIS_F, -0.4, 0, -0.3); f.box(0.45, 0.14, 0.2, FER, -0.4, 0.45, -0.3)
    for (const [x, z] of [[0.75, -0.2], [1.95, -0.2], [0.75, 0.6], [1.95, 0.6]]) f.box(0.12, 1.4, 0.12, BOIS, x, 0, z)
    for (const z of [-0.2, 0.6]) f.box(1.3, 0.1, 0.1, BOIS, 1.35, 1.3, z)
    for (const z of [-0.2, 0.6]) f.box(1.3, 0.08, 0.08, BOIS, 1.35, 0.7, z)
    animal(f, 1.35, 0.2, 0, 'cheval', 0xa8a098)
    panneau(f, -1.6, 1.6, 0.47, 0x6b4a2e, (x, y, z) => { const t = f.tore(0.1, 0.03, FER, x, y, z, Math.PI * 1.4); t.rotation.set(0, Math.PI / 2, 2.4) })
    f.smoke.push(new THREE.Vector3(-1.2, 0.8, -0.8))
    for (let k = 0; k < 3; k++) { const t = f.tore(0.08, 0.025, FER, -1.6 + k * 0.05, 1.0 + k * 0.12, 0.48, Math.PI * 1.4); t.rotation.z = 2.4 }
  },
  tonnelier(f) {
    corps(f, { w: 2.0, d: 1.7, h1: 1.7, mat: 'bois', toit: TOITS.chaume, hr: 1.6, x: -0.85, z: -0.7, porte: 0.29, fen: [-0.4], chem: [-0.5, -0.3] })
    // pyramide de tonneaux
    for (const [z, y] of [[0.35, 0], [0.8, 0], [1.25, 0], [0.58, 0.38], [1.03, 0.38], [0.8, 0.76]]) f.tonneau(1.2, z, y, true)
    for (const [x, z] of [[0.3, 1.4], [0.65, 1.6], [-1.6, 1.0]]) f.tonneau(x, z)
    // tonneau en cours : douelles ouvertes et cercles au sol
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; const d = f.piece(0.06, 0.55, 0.03, 0xb08a5a, -0.7 + Math.cos(a) * 0.2, 0.28, 1.0 + Math.sin(a) * 0.2); d.rotation.set(Math.sin(a) * 0.15, -a, -Math.cos(a) * 0.15) }
    f.tore(0.22, 0.02, FER, -0.7, 0.1, 1.0).rotation.x = Math.PI / 2
    for (const z of [1.55, 1.75]) f.tore(0.2, 0.02, FER, -0.1, 0.02, z).rotation.x = Math.PI / 2
  },
  brasseur(f) {
    const i = corps(f, { w: 2.4, d: 1.9, h1: 1.9, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.chaume, hr: 1.7, x: -0.5, z: -0.6, porte: 0.29, fen: [-0.29], fen2: [-0.85, -0.29, 0.29, 0.85] })
    // lanterneau d'aération sur le faîtage
    f.box(0.6, 0.35, 0.4, MURS.enduit, -0.5, i.yt + i.hr - 0.15, -0.6)
    f.gable(0.8, 0.7, 0.3, TOITS.chaume, -0.5, i.yt + i.hr + 0.2, -0.6)
    f.smoke.push(new THREE.Vector3(-0.5, i.yt + i.hr + 0.3, -0.6))
    for (const z of [-0.6, 0.4]) { f.cyl(0.45, 0.45, 1.2, BOIS_F, 1.35, 0, z, 10); for (const y of [0.25, 0.95]) f.cyl(0.47, 0.47, 0.06, FER, 1.35, y, z, 10) }
    f.box(0.06, 1.3, 0.06, BOIS, 1.35, 0, 1.0); f.box(0.5, 0.06, 0.06, BOIS, 1.35, 1.25, 1.0)
    panneau(f, -1.3, i.y0 + 1.6, i.zf, 0x3a5a2a, (x, y, z) => { const t = f.tore(0.11, 0.04, 0x6b9a3a, x, y, z); t.rotation.y = Math.PI / 2 })
    f.tonneau(-0.1, 1.3); f.tonneau(0.3, 1.45); sac(f, -1.5, 1.2); sac(f, -1.2, 1.35)
  },
  scierie(f) {
    // hangar ouvert, cadre de scie, troncs et planches
    for (const x of [-1.5, -0.25, 1.0]) for (const z of [-0.85, 0.85]) f.box(0.14, 1.9, 0.14, POUTRE, x, 0, z - 0.3)
    f.toit(3.3, 2.3, 1.1, TOITS.chaume, -0.25, 1.9, -0.3, POUTRE)
    f.box(2.4, 0.4, 0.4, BOIS_F, -0.25, 0, -0.3)
    const t = f.cyl(0.18, 0.18, 2.2, 0x7c5533, -0.25, 0, -0.3, 8); t.rotation.z = Math.PI / 2; t.position.y = 0.58
    for (const x of [-0.45, -0.05]) f.box(0.08, 1.7, 0.08, BOIS, x, 0, -0.3)
    f.box(0.5, 0.08, 0.08, BOIS, -0.25, 1.65, -0.3); f.box(0.02, 1.1, 0.06, 0xb9bcc0, -0.25, 0.5, -0.3)
    rondins(f, 1.7, -0.2, 3, 1.3)
    planches(f, -0.6, 1.35); planches(f, 0.95, 1.4, 4)
  },
  scierie_ind(f) {
    corps(f, { w: 2.6, d: 1.9, h1: 2.1, h2: 1.0, j: 0, mat: 'bois', haut: 'bois', toit: TOITS.ardoise, hr: 1.5, x: -0.5, z: -0.8, porte: -0.3, pw: 0.9, ph: 1.5, fen: [0.6], fen2: [-0.6, 0.6] })
    f.box(0.9, 0.06, 3.6, 0x4a3d2c, 1.55, 0, 0); f.box(0.8, 0.04, 3.6, matEau, 1.55, 0.04, 0)
    for (const s of [-1, 1]) f.box(0.1, 0.3, 3.6, SOCLE, 1.55 + s * 0.45, 0, 0)
    f.sous(1.55, 0, -0.8, Math.PI / 2, a => roue(a, 0, 1.0, 0, 0.95, 0.5))
    rondins(f, -0.8, 1.0, 3, 1.4); rondins(f, 0.6, 1.25, 2, 1.0)
    planches(f, -0.8, 1.75, 4)
  },
  tailleur(f) {
    for (const [x, z] of [[-1.7, -1.3], [-0.1, -1.3], [-1.7, -0.1], [-0.1, -0.1]]) f.box(0.12, 1.7, 0.12, POUTRE, x, 0, z)
    f.toit(2.0, 1.6, 0.9, TOITS.rouge, -0.9, 1.7, -0.7, POUTRE)
    f.box(1.4, 0.6, 0.5, BOIS_F, -0.9, 0, -0.9)
    for (const [x, c] of [[-1.3, 0x9a9a9a], [-0.9, BOIS], [-0.5, 0x9a9a9a]] as const) f.box(0.05, 0.05, 0.3, c, x, 0.62, -0.9)
    // colonne en cours et chapiteau
    for (let k = 0; k < 3; k++) f.cyl(0.25, 0.25, 0.45, 0xd0cabd, 0.9, k * 0.45, -0.6, 10)
    f.box(0.7, 0.25, 0.7, 0xd0cabd, 0.9, 1.35, -0.6)
    f.box(0.7, 0.6, 0.6, 0xc4bfb4, 1.4, 0, 0.7); f.boule(0.3, 0xd0cabd, 1.4, 0.85, 0.7, 0)
    for (const [x, z] of [[-1.2, 0.9], [-0.6, 1.1], [0.2, 1.4]]) f.box(0.5, 0.35, 0.4, 0xc4bfb4, x, 0, z)
    charrette(f, -1.0, 1.65, 0.1, 0xc4bfb4)
  },
  verrerie(f) {
    corps(f, { w: 2.0, d: 1.7, h1: 1.7, mat: 'enduit', toit: TOITS.bleu, hr: 1.5, x: -0.95, z: -0.8, porte: 0.29, fen: [-0.29] })
    // four de verrier en ruche
    f.cyl(0.95, 1.0, 0.5, 0x8a4a32, 1.0, 0, -0.3, 10)
    f.dome(0.95, 0x9a5a3a, 1.0, 0.5, -0.3)
    for (const a of [0.4, 1.4, 2.5]) f.arche(1.0 + Math.sin(a) * 0.98, 0.25, -0.3 + Math.cos(a) * 0.98, 0.22, 0.12, 0.05, matBraise)
    f.cheminee(1.0, 1.3, -0.3, 0.9)
    // étagère de verreries
    f.box(1.6, 0.05, 0.35, BOIS, -0.6, 0.55, 1.1); f.box(1.6, 0.05, 0.35, BOIS, -0.6, 1.0, 1.1)
    for (const s of [-1, 1]) f.box(0.05, 1.05, 0.35, BOIS_F, -0.6 + s * 0.78, 0, 1.1)
    for (let k = 0; k < 6; k++) for (const y of [0.6, 1.05]) f.vase(-1.25 + k * 0.26, 1.1, 0.7, [0x5aa07a, 0x5a8ac0, 0x9ad0c0, 0x7a5ac0][(k + (y > 1 ? 1 : 0)) % 4], y)
  },
  poterie(f) {
    corps(f, { w: 2.0, d: 1.7, h1: 1.6, mat: 'enduit', toit: TOITS.rouge, hr: 1.5, x: -0.9, z: -0.8, porte: 0.29, fen: [-0.29] })
    // four bouteille
    f.cyl(0.45, 0.85, 1.6, 0x9a5a3a, 1.1, 0, -0.5, 10); f.cyl(0.3, 0.45, 0.8, 0x9a5a3a, 1.1, 1.6, -0.5, 10)
    f.arche(1.1, 0, 0.3, 0.3, 0.25, 0.05, matBraise)
    f.smoke.push(new THREE.Vector3(1.1, 2.5, -0.5))
    for (let k = 0; k < 5; k++) for (let r = 0; r < 2; r++) f.vase(-1.5 + k * 0.32, 0.9 + r * 0.4, 1.1 + (k % 2) * 0.3, [0xa8603a, 0xc07a4a, 0x8a4a2a][(k + r) % 3])
    f.box(1.8, 0.05, 0.25, BOIS, -0.85, 0.0, 1.1)
    f.cyl(0.25, 0.2, 0.5, BOIS_F, 0.7, 0, 1.3, 8); f.cyl(0.2, 0.2, 0.04, 0xa8603a, 0.7, 0.5, 1.3, 10); f.vase(0.7, 1.3, 0.8, 0xa8603a, 0.54)
  },
  chandelle(f) {
    const i = corps(f, { w: 2.0, d: 1.6, h1: 1.6, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.chaume, hr: 1.7, x: -0.3, z: -0.6, porte: 0.29, fen: [-0.29], fen2: [-0.29, 0.29] })
    // séchoir à chandelles
    for (const x of [0.6, 1.9]) f.box(0.08, 1.4, 0.08, BOIS, x, 0, 1.0)
    for (const y of [1.35, 0.95]) {
      f.box(1.35, 0.05, 0.05, BOIS, 1.25, y, 1.0)
      for (let k = 0; k < 9; k++) f.cyl(0.025, 0.03, 0.32, 0xf2ead4, 0.72 + k * 0.13, y - 0.33, 1.0, 5)
    }
    f.cyl(0.3, 0.3, 0.5, FER, -1.3, 0, 1.0, 10); f.cyl(0.27, 0.27, 0.02, 0xefe6c8, -1.3, 0.5, 1.0, 10)
    // grosse chandelle-enseigne
    f.cyl(0.1, 0.1, 0.5, 0xf2ead4, -1.25, i.y0 + 1.5, i.zf + 0.15, 8); f.boule(0.06, matBraise, -1.25, i.y0 + 2.06, i.zf + 0.15).scale.y = 1.6
    f.box(0.3, 0.04, 0.3, FER, -1.25, i.y0 + 1.46, i.zf + 0.15)
  },
  /* — Agriculture — */
  fromagerie(f) {
    const i = corps(f, { w: 2.3, d: 1.8, h1: 1.6, mat: 'pierre', toit: TOITS.chaume, hr: 1.9, z: -0.7, porte: -0.3, fen: [0.6], chem: [0.7, -0.3] })
    // porte de cave en pente
    f.piece(0.7, 0.06, 0.9, BOIS_F, -1.45, 0.25, 0.35).rotation.x = -0.45
    f.box(0.8, 0.45, 0.06, SOCLE, -1.45, 0, 0.8)
    // claies de fromages
    for (const y of [0.4, 0.8]) {
      f.box(1.4, 0.05, 0.45, BOIS, 0.5, y, 1.2)
      for (let k = 0; k < 5; k++) f.cyl(0.11, 0.11, 0.09, k % 2 ? 0xe8c25a : 0xd8b04a, -0.05 + k * 0.27, y + 0.05, 1.2, 10)
    }
    for (const s of [-1, 1]) f.box(0.05, 0.85, 0.45, BOIS_F, 0.5 + s * 0.7, 0, 1.2)
    for (const x of [1.5, 1.75]) { f.cyl(0.13, 0.15, 0.45, 0xb9bcc0, x, 0, 0.4, 8); f.cyl(0.07, 0.07, 0.08, 0xb9bcc0, x, 0.45, 0.4, 8) }
    animal(f, -0.9, 1.4, 0.4, 'chevre'); animal(f, 1.5, -1.1, -0.5, 'chevre', 0xe8e2d6)
    void i
  },
  elevage(f) {
    const i = corps(f, { w: 2.8, d: 1.6, h1: 1.8, mat: 'bois', toit: TOITS.rouge, hr: 1.7, z: -1.1, porte: null })
    f.box(1.1, 1.5, 0.06, BOIS_F, 0, i.y0, i.zf + 0.02)
    for (const s of [-1, 1]) f.piece(0.04, 1.8, 0.08, POUTRE, s * 0.27, i.y0 + 0.75, i.zf + 0.06).rotation.z = s * 0.63
    cloture(f, -1.95, -0.2, 1.95, 1.95, true)
    animal(f, -1.0, 0.6, 0.3, 'vache'); animal(f, 0.9, 1.2, 2.7, 'vache'); animal(f, 0.3, 0.4, -0.6, 'vache', 0x8a5a3a)
    f.box(1.0, 0.3, 0.3, BOIS_F, -1.0, 0, 1.55); botte(f, 1.4, 0.1)
  },
  elevage_ext(f) {
    f.sol(3.6, 3.6, 0x7d9a52)
    cloture(f, -1.95, -1.95, 1.95, 1.95, true)
    for (const [x, z] of [[-1.6, -1.6], [-0.2, -1.6], [-1.6, -0.6], [-0.2, -0.6]]) f.box(0.1, 1.4, 0.1, BOIS, x, 0, z)
    f.gable(1.8, 1.4, 0.6, TOITS.chaume, -0.9, 1.4, -1.1, BOIS)
    botte(f, -1.2, -1.2); botte(f, -0.6, -1.2); botte(f, -0.9, -1.2, 0.3)
    for (const [x, z, r] of [[0.8, -1.0, 0.2], [1.3, -0.3, 1.2], [0.5, 0.2, 2.6], [1.2, 0.8, -0.4], [-0.6, 0.9, 0.9], [-1.3, 0.4, 2.0]]) animal(f, x, z, r, 'mouton')
    animal(f, 0.2, 1.4, 0.2, 'vache'); animal(f, -1.1, 1.5, 3.0, 'vache', 0x8a5a3a)
  },
  horticulteur(f) {
    f.sol(3.6, 3.6, 0x6f8f4d)
    for (const [x, z] of [[-1.0, -0.4], [1.0, -0.4], [-1.0, 1.0], [1.0, 1.0]]) {
      f.box(1.3, 0.18, 0.9, BOIS_F, x, 0, z); f.box(1.2, 0.04, 0.8, 0x5a4030, x, 0.15, z)
      const cs = [0xd7769a, 0xe8c25a, 0xb06ad0, 0xe86a4a, 0xffffff]
      for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
        f.box(0.03, 0.12, 0.03, 0x4d7d45, x - 0.48 + k * 0.24, 0.18, z - 0.25 + r * 0.25)
        f.boule(0.07, cs[(k + r + Math.round(x + z)) % 5], x - 0.48 + k * 0.24, 0.33, z - 0.25 + r * 0.25)
      }
    }
    // pergola fleurie
    for (const s of [-1, 1]) f.box(0.08, 1.6, 0.08, BOIS, s * 0.4, 0, 1.75)
    f.box(0.95, 0.08, 0.15, BOIS, 0, 1.6, 1.75)
    for (let k = 0; k < 7; k++) f.boule(0.1, k % 2 ? 0xd7769a : 0x4d7d45, -0.42 + (k % 2) * 0.84, 0.3 + k * 0.2, 1.75)
    for (let k = 0; k < 5; k++) f.boule(0.1, k % 2 ? 0xd7769a : 0x4d7d45, -0.4 + k * 0.2, 1.72, 1.75)
    // cabane de jardin
    f.box(0.9, 1.1, 0.8, MURS.bois, 0, 0, -1.55); f.planches(0.9, 1.1, 0.8, 0, 0, -1.55)
    f.gable(1.1, 1.0, 0.5, TOITS.vert, 0, 1.1, -1.55, MURS.bois)
    // brouette
    f.box(0.5, 0.2, 0.35, BOIS, 1.6, 0.22, -1.4); const r = f.cyl(0.12, 0.12, 0.05, BOIS_F, 1.9, 0, -1.4, 8); r.rotation.x = Math.PI / 2; r.position.y = 0.12
  },
  /* — Défenses — */
  caserne(f) {
    const i = corps(f, { w: 3.3, d: 1.9, h1: 2.3, mat: 'pierre', toit: TOITS.rouge, hr: 1.2, forme: 'plat', z: -0.75, porte: 0, pw: 0.7, ph: 1.45, fen: [-1.15, -0.6, 0.6, 1.15], chem: [0.9, -0.4] })
    for (const x of [-1.15, -0.6, 0.6, 1.15]) f.meurtriere(x, i.y0 + 1.5, i.zf + 0.01)
    // tourelle d'angle
    f.cyl(0.5, 0.55, 3.3, MURS.pierre, 1.6, 0, 0.15, 10)
    f.sous(1.6, 0, 0.15, 0, a => { a.creneauxRond(0.55, 3.3, 7, MURS.pierre) })
    f.cone(0.45, 1.1, TOITS.rouge, 1.6, 3.3, 0.15, 10, 0)
    // cour d'exercice
    mannequin(f, -1.2, 1.1); mannequin(f, -0.3, 1.5)
    rateliers(f, 0.8, 1.4)
    drapeauMat(f, -1.85, 0.3, 3.6, TOITS.rouge)
  },
  /* — Loisirs — */
  taverne(f, o) {
    const m: MatMur = o.mat === 'bois' ? 'bois' : 'enduit'
    const i = corps(f, { w: 2.9, d: 1.8, h1: 1.8, h2: 1.5, j: 0.15, mat: 'pierre', haut: m, toit: TOITS.rouge, hr: 1.8, z: -0.7, porte: 0.29, pw: 0.65, ph: 1.4, fen: [-0.85, 0.87], fen2: [-0.87, -0.29, 0.29, 0.87], chem: [-1.0, -0.4] })
    // balcon de bois
    f.box(2.6, 0.08, 0.45, BOIS, 0, i.y1 + 0.02, i.zf2 + 0.22)
    for (let k = 0; k <= 12; k++) f.box(0.04, 0.45, 0.04, BOIS_F, -1.28 + k * 0.213, i.y1 + 0.1, i.zf2 + 0.42)
    f.box(2.62, 0.05, 0.06, BOIS_F, 0, i.y1 + 0.55, i.zf2 + 0.42)
    for (const s of [-1, 1]) f.piece(0.07, 0.6, 0.07, POUTRE, s * 1.2, i.y1 - 0.2, i.zf2 + 0.18).rotation.x = -0.6
    // grande enseigne : chope
    panneau(f, 1.55, i.y0 + 1.6, i.zf - 0.0, 0x6b2e1e, (x, y, z) => { f.cyl(0.08, 0.07, 0.18, OR, x, y - 0.1, z, 8); f.tore(0.05, 0.015, OR, x, y, z + 0.1).rotation.y = Math.PI / 2 })
    tablee(f, -0.9, 1.25, 0.1); tablee(f, 0.9, 1.4, -0.15)
    lanterne(f, -0.4, i.y0 + 1.4, i.zf)
    f.tonneau(1.85, 0.35); f.tonneau(1.85, 0.8, 0, true)
  },
  theatre(f) {
    f.box(2.6, 0.6, 1.4, BOIS, 0, 0, -0.9)
    for (let k = 0; k < 9; k++) f.box(0.02, 0.6, 0.02, BOIS_F, -1.28 + k * 0.32, 0, -0.19)
    for (const s of [-1, 1]) f.box(0.12, 2.4, 0.12, BOIS_F, s * 1.25, 0.6, -1.55)
    f.box(2.6, 0.12, 0.14, BOIS_F, 0, 2.95, -1.55)
    f.box(2.4, 2.2, 0.04, 0x8a2a2a, 0, 0.75, -1.58)
    for (const s of [-1, 1]) f.box(0.5, 2.3, 0.05, 0xb3352b, s * 0.95, 0.65, -1.45)
    for (let k = 0; k < 8; k++) f.cone(0.12, 0.2, k % 2 ? 0xd4a02a : 0x3f5f80, -1.1 + k * 0.32, 2.75, -1.45, 3, 0).rotation.x = Math.PI
    // bancs en arc
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) {
      const a = -0.6 + k * 0.4, R = 1.5 + r * 0.45
      const b = f.box(0.55, 0.3, 0.2, BOIS, Math.sin(a) * R, 0, -0.9 + Math.cos(a) * R); b.rotation.y = a
    }
    charrette(f, 1.65, -0.2, Math.PI / 2, undefined, true)
  },
  bains(f) {
    const i = corps(f, { w: 3.0, d: 1.9, h1: 1.9, mat: 'pierre', toit: TOITS.bleu, hr: 1.4, forme: 'croupe', z: -0.75, porte: 0, pw: 0.7, ph: 1.4, fen: [-1.0, 1.0] })
    for (const x of [-0.8, 0.8]) { f.box(0.3, 0.6, 0.3, SOCLE, x, i.yt + 0.6, -0.75); f.smoke.push(new THREE.Vector3(x, i.yt + 1.3, -0.75)) }
    for (const [x, z] of [[-1.1, 1.0], [0.0, 1.35], [1.1, 1.0]]) {
      f.cyl(0.42, 0.38, 0.45, BOIS_F, x, 0, z, 10); f.cyl(0.44, 0.44, 0.05, FER, x, 0.3, z, 10)
      f.cyl(0.38, 0.38, 0.02, matEau, x, 0.42, z, 10)
    }
    f.box(0.06, 1.1, 0.06, BOIS, 1.75, 0, 0.3); f.box(0.06, 1.1, 0.06, BOIS, 1.75, 0, 1.4); f.box(0.06, 0.06, 1.1, BOIS, 1.75, 1.05, 0.85)
    for (const z of [0.55, 0.85, 1.15]) f.box(0.02, 0.5, 0.25, TOILE, 1.75, 0.55, z)
  },
  bibliotheque(f) {
    f.sous(0, 0, -0.2, -Math.PI / 2, a => {
      const i = corps(a, { w: 2.6, d: 2.3, h1: 2.4, h2: 1.4, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 2.3, entree: 'x', porte: 0, pw: 0.7, ph: 1.5 })
      const r = a.cyl(0.36, 0.36, 0.06, matFenetre, i.xf + 0.03, i.yt + 0.7, 0, 12); r.rotation.z = Math.PI / 2; r.position.y = i.yt + 0.7
      for (const s of [-1, 1]) for (const x of [-0.75, 0.0, 0.75]) {
        a.fenetre(x, i.y0 + 0.7, s * (1.15 + 0.01), 0.3, 1.5)
        a.cone(0.15, 0.3, 0x3a3226, x, i.y0 + 2.2, s * 1.16, 3, Math.PI / 2)
      }
      for (const x of [-0.38, 0.38]) for (const s of [-1, 1]) a.box(0.2, 1.8, 0.25, MURS.pierre, x, 0, s * 1.25)
    })
    // tourelle d'escalier
    f.cyl(0.45, 0.45, 4.6, MURS.pierre, -1.35, 0, 1.0, 10)
    f.cone(0.55, 1.6, TOITS.ardoise, -1.35, 4.6, 1.0, 10, 0)
    for (const y of [1.0, 2.0, 3.0, 4.0]) f.meurtriere(-1.35 + Math.sin(0.5) * 0.46, y, 1.0 + Math.cos(0.5) * 0.46)
    panneau(f, 1.0, 1.9, 1.15, 0x3f3a5a, (x, y, z) => { f.piece(0.1, 0.2, 0.14, 0xf0ece0, x, y, z - 0.07).rotation.x = 0.3; f.piece(0.1, 0.2, 0.14, 0xf0ece0, x, y, z + 0.07).rotation.x = -0.3 })
  },
  /* — Spécifique emplacement — */
  chasseurs(f) {
    f.add(construireModele('camp', { cabin: true }, f.seed))
    // bois de cerf au-dessus de la porte, peaux qui sèchent
    for (const s of [-1, 1]) { f.piece(0.04, 0.35, 0.04, 0xe0d2b0, -0.4 + s * 0.12, 1.55, 0.98).rotation.z = s * 0.5; f.piece(0.03, 0.18, 0.03, 0xe0d2b0, -0.4 + s * 0.22, 1.72, 0.98).rotation.z = -s * 0.2 }
    f.box(0.18, 0.15, 0.08, 0x8a6a48, -0.4, 1.38, 0.98)
    for (const x of [0.9, 1.9]) f.box(0.07, 1.3, 0.07, BOIS, x, 0, 0.25)
    f.box(1.1, 0.05, 0.05, BOIS, 1.4, 1.25, 0.25)
    for (let k = 0; k < 3; k++) f.box(0.25, 0.5, 0.02, [0x8a6a48, 0x6b4a2e, 0xa08060][k], 1.05 + k * 0.32, 0.7, 0.25)
    f.box(0.04, 1.4, 0.04, BOIS_F, -1.5, 0, 1.2).rotation.z = 0.15
  },
  trappeurs(f) {
    // cabane en rondins au toit de mottes
    const W = 2.0, D = 1.5, x0 = -0.4, z0 = -0.6
    for (let k = 0; k < 7; k++) {
      const y = 0.11 + k * 0.2
      for (const s of [-1, 1]) {
        const a = f.cyl(0.11, 0.11, W + 0.3, 0x7c5533, x0, 0, z0 + s * D / 2, 7); a.rotation.z = Math.PI / 2; a.position.y = y
        const b = f.cyl(0.11, 0.11, D + 0.3, 0x6b4a2e, x0 + s * W / 2, 0, z0, 7); b.rotation.x = Math.PI / 2; b.position.y = y + 0.1
      }
    }
    f.box(W, 1.4, D, BOIS_F, x0, 0, z0)
    f.gable(W + 0.6, D + 0.6, 0.8, 0x5f7d48, x0, 1.45, z0, 0x6b4a2e)
    f.box(0.5, 0.95, 0.06, NOIR, x0 + 0.3, 0, z0 + D / 2 + 0.12)
    f.cheminee(x0 - 0.7, 1.4, z0 - 0.2, 1.0)
    // canoë et cadres à fourrures
    f.sous(1.1, 0.0, 1.3, 0.4, a => { const c = a.cyl(0.18, 0.18, 2.0, 0xb0703a, 0, 0, 0, 8); c.rotation.z = Math.PI / 2; c.position.y = 0.15; c.scale.set(1, 1, 0.5) })
    for (const [x, z] of [[1.3, -0.3], [1.7, 0.3]]) { const t = f.tore(0.35, 0.03, BOIS, x, 0.45, z); t.rotation.y = 1.2; const p = f.cyl(0.3, 0.3, 0.02, 0x8a6a48, x, 0.45, z, 10); p.rotation.set(Math.PI / 2, 0, -1.2 + Math.PI / 2); p.position.y = 0.45 }
    for (const [x, z] of [[-1.4, 1.2], [0.0, 1.5]]) { f.box(0.3, 0.05, 0.2, FER, x, 0, z); f.tore(0.12, 0.015, FER, x, 0.05, z).rotation.x = Math.PI / 2 }
    f.sapin(-1.6, 0.6, 0.9)
  },
  mine_precieuse(f) {
    f.add(construireModele('mine', {}, f.seed))
    const cris = CRISTAUX
    for (let k = 0; k < 6; k++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), cris[k % 3]); o.position.set(0.15 + (k % 3) * 0.2, 0.78, 2.15 + Math.floor(k / 3) * 0.25); o.scale.y = 1.6; f.add(o) }
    for (const [x, z, s] of [[-0.6, 0.9, 1.4], [-0.9, 1.1, 1.0], [1.3, 0.7, 1.2], [1.5, 1.0, 0.8]]) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.15 * s), cris[Math.round(x * 3 + 9) % 3]); o.position.set(x, 0.15 * s, z); o.scale.y = 1.8; f.add(o) }
    // portail ouvragé
    f.box(1.5, 0.3, 0.3, MURS.pierre, 0.35, 1.3, 1.3)
    for (const s of [-1, 1]) { f.box(0.3, 1.3, 0.3, MURS.pierre, 0.35 + s * 0.6, 0, 1.3); lanterne(f, 0.35 + s * 0.6, 1.2, 1.45) }
  },
  orfevrerie(f) {
    const i = corps(f, { w: 1.9, d: 1.7, h1: 1.8, h2: 1.5, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 2.2, porte: 0.45, fen2: [-0.4, 0.4] })
    f.box(0.6, 0.6, 0.04, NOIR, -0.4, i.y0 + 0.5, i.zf + 0.02)
    for (let k = 0; k < 5; k++) f.box(0.025, 0.6, 0.025, FER, -0.65 + k * 0.125, i.y0 + 0.5, i.zf + 0.06)
    for (let k = 0; k < 3; k++) f.boule(0.06, OR, -0.55 + k * 0.15, i.y0 + 0.62, i.zf + 0.0)
    f.box(0.1, 0.4, 0.1, OR, 0, i.yt + i.hr, 0); f.boule(0.1, OR, 0, i.yt + i.hr + 0.45, 0)
    panneau(f, -0.95, i.y0 + 1.7, i.zf, NOIR, (x, y, z) => { const t = f.tore(0.1, 0.03, OR, x, y, z); t.rotation.y = Math.PI / 2; f.boule(0.05, 0x5ad0d0, x, y + 0.12, z) })
    f.box(0.6, 0.4, 0.4, BOIS_F, 1.3, 0, 1.1); for (const s of [-1, 1]) f.box(0.62, 0.05, 0.05, FER, 1.3, 0.12 + (s + 1) * 0.12, 1.31)
    f.box(0.5, 0.5, 0.5, SOCLE, -1.4, 0, -0.3); f.box(0.3, 0.05, 0.3, matBraise, -1.4, 0.5, -0.3)
  },
  bastion_roc(f) {
    rocher(f, 0, 0.5, 0, 1.6, 0x6e6a60).scale.set(1.15, 0.7, 1.15)
    rocher(f, 1.1, 0.3, 0.9, 0.8, 0x7a756a)
    rocher(f, -1.2, 0.25, 0.7, 0.7, 0x7a756a)
    const t = construireModele('tour', { mat: 'sombre', roof: 'ardoise', big: true }, f.seed)
    t.position.y = 0.95; t.scale.setScalar(0.85)
    f.add(t)
    for (let k = 0; k < 6; k++) f.box(0.6, 0.12, 0.35, MURS.sombre, 0.25 + k * 0.12, k * 0.16, 1.3 - k * 0.05)
  },
  carriere_ind(f) {
    f.add(construireModele('carriere', {}, f.seed))
    grue(f, 1.4, 0.6, Math.PI / 2)
    charrette(f, -1.2, 1.6, 0.2, 0xc4bfb4)
    for (const [x, z] of [[-1.5, 0.7], [-1.5, 1.1]]) f.box(0.5, 0.4, 0.35, 0xd0cabd, x, 0, z)
  },
  forge_maitre(f) {
    const i = corps(f, { w: 2.6, d: 2.0, h1: 2.2, mat: 'sombre', toit: TOITS.rouge, hr: 1.8, x: -0.55, z: -0.6, porte: 0.6, pw: 0.8, ph: 1.6, fen: [-0.6] })
    for (const x of [-1.3, 0.2]) f.cheminee(x, i.yt + 0.05, -1.0, 2.3)
    // martinet hydraulique
    f.box(0.5, 0.06, 3.6, matEau, 1.6, 0.02, 0)
    for (const s of [-1, 1]) f.box(0.08, 0.25, 3.6, SOCLE, 1.6 + s * 0.3, 0, 0)
    f.sous(1.6, 0, -0.9, Math.PI / 2, a => roue(a, 0, 0.8, 0, 0.7, 0.35))
    for (const z of [0.3, 0.9]) f.box(0.15, 1.3, 0.15, POUTRE, 1.05, 0, z)
    f.box(0.15, 0.15, 0.8, POUTRE, 1.05, 1.2, 0.6)
    const m = f.piece(1.3, 0.12, 0.12, BOIS, 0.75, 1.0, 0.6); m.rotation.z = -0.2
    f.box(0.3, 0.3, 0.3, FER, 0.2, 0.55, 0.6); f.box(0.4, 0.55, 0.4, FER, 0.2, 0, 0.6)
    f.box(0.8, 0.12, 0.6, matBraise, -1.2, i.y0, i.zf + 0.35); f.box(0.9, 0.3, 0.7, SOCLE, -1.2, 0, i.zf + 0.35)
    rateliers(f, -0.5, 1.6, 4)
  },
  silos(f) {
    for (const [x, z, h] of [[-0.9, -0.6, 2.8], [0.6, -0.8, 3.2], [-0.1, 0.8, 2.5]]) {
      f.cyl(0.62, 0.66, 0.3, SOCLE, x, 0, z, 10)
      f.cyl(0.58, 0.58, h, MURS.bois, x, 0.3, z, 10)
      for (let y = 0.8; y < h; y += 0.7) f.cyl(0.6, 0.6, 0.06, POUTRE, x, y, z, 10)
      f.cone(0.8, 1.0, TOITS.chaume, x, h + 0.3, z, 10, 0)
      f.box(0.3, 0.4, 0.04, NOIR, x, h - 0.4, z + 0.58)
    }
    for (let k = 0; k < 9; k++) f.piece(0.4, 0.04, 0.06, BOIS, 0.6, 0.3 + k * 0.32, -0.15)
    for (const s of [-1, 1]) f.box(0.05, 3.0, 0.05, BOIS, 0.6 + s * 0.2, 0, -0.15)
    for (const [x, z] of [[1.3, 0.6], [1.5, 0.9], [1.2, 1.1]]) sac(f, x, z)
    charrette(f, 1.4, 1.6, 0.2, PAILLE)
  },
  relais(f) {
    const i = corps(f, { w: 2.5, d: 1.8, h1: 1.8, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.ardoise, hr: 1.6, x: -0.55, z: -0.75, porte: 0.29, fen: [-0.29, 0.87], fen2: [-0.87, -0.29, 0.29, 0.87], chem: [-0.8, -0.4] })
    // écurie en appentis
    for (const z of [-1.5, 0.1]) f.box(0.12, 1.4, 0.12, POUTRE, 1.9, 0, z)
    const p = f.piece(1.3, 0.06, 1.9, TOITS.ardoise, 1.3, 1.7, -0.7); p.rotation.z = -0.35
    animal(f, 1.3, -0.7, Math.PI / 2, 'cheval')
    // diligence
    charrette(f, -0.5, 1.4, 0, undefined, true)
    // poteau indicateur
    f.box(0.08, 1.8, 0.08, BOIS, 1.5, 0, 1.3)
    for (const [y, a] of [[1.55, 0.3], [1.3, -0.5]]) f.piece(0.6, 0.14, 0.04, 0xd8c8a0, 1.5 + Math.cos(a) * 0.25, y, 1.3 - Math.sin(a) * 0.25).rotation.y = a
    panneau(f, 0.9, i.y0 + 1.6, i.zf, 0x2f4f6f, (x, y, z) => { const c = f.cone(0.07, 0.3, OR, x, y - 0.15, z, 8, 0); c.rotation.x = Math.PI / 2; c.position.set(x, y, z) })
  },
  peage(f) {
    f.box(3.6, 0.04, 1.4, 0xbdb3a2, 0, 0, 0.9).castShadow = false
    const s = 1.3, h = 3.2, x = -1.3, z = -0.6
    f.box(s + 0.2, 0.4, s + 0.2, SOCLE, x, 0, z)
    f.box(s, h, s, MURS.pierre, x, 0, z); f.chainage(s, h - 0.4, s, 0.4, x, z)
    f.box(s + 0.2, 0.3, s + 0.2, MURS.pierre, x, h, z); f.creneaux(s + 0.2, s + 0.2, h + 0.3, MURS.pierre, x, z)
    f.pyr(s - 0.3, 1.6, TOITS.rouge, x, h + 0.35, z)
    f.porte(x, z + s / 2 + 0.01, 0.5, 1.1); f.croisee(x + s / 2 + 0.01, 1.6, z, 0.3, 0.45, 'x')
    // barrière
    f.box(0.2, 1.0, 0.2, BOIS_F, -0.45, 0, 0.9)
    for (let k = 0; k < 6; k++) f.piece(0.4, 0.08, 0.08, k % 2 ? 0xffffff : 0xb3352b, -0.2 + k * 0.4, 0.95, 0.9)
    f.box(0.12, 0.85, 0.12, BOIS_F, 1.95, 0, 0.9)
    // guérite et coffre
    f.box(0.7, 1.3, 0.6, MURS.bois, 1.3, 0, -0.6); f.gable(0.9, 0.8, 0.4, TOITS.rouge, 1.3, 1.3, -0.6, MURS.bois); f.fenetre(1.3, 0.7, -0.29, 0.35, 0.35)
    f.box(0.4, 0.3, 0.3, BOIS_F, 0.4, 0, -0.3); f.box(0.42, 0.05, 0.05, FER, 0.4, 0.2, -0.14)
    drapeauMat(f, -0.45, 0.4, 2.2, TOITS.rouge)
  },
  port(f) {
    f.box(3.6, 0.04, 2.4, 0x3a4a52, 0, -0.03, -0.6); const e = f.box(3.6, 0.04, 2.4, matEau, 0, 0.0, -0.6); e.castShadow = false
    f.box(3.6, 0.3, 1.2, SOCLE, 0, 0, 1.2)
    // ponton
    f.box(1.0, 0.08, 2.4, BOIS, 0.6, 0.3, -0.6)
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) f.cyl(0.07, 0.07, 0.6, BOIS_F, 0.6 + s * 0.45, -0.2, 0.4 - k * 0.65, 6)
    for (const z of [-1.0, -0.2]) f.cyl(0.08, 0.1, 0.25, NOIR, 1.05, 0.38, z, 6)
    barque(f, 1.65, -0.8, Math.PI / 2, 1.5, 0.02); barque(f, -0.6, -1.1, Math.PI / 2 + 0.2, 1.3, 0.02)
    // mât
    f.box(0.06, 1.8, 0.06, BOIS_F, 1.65, 0.2, -0.8); f.box(0.02, 1.0, 0.7, TOILE, 1.65, 0.8, -0.45)
    for (const [x, z] of [[-1.2, 1.2], [-0.8, 1.3], [1.4, 1.2]]) f.caisse(x, z, 0.3)
    f.tonneau(-1.5, 1.5, 0.3); sac(f, 0.1, 1.3, 0.3)
  },
  chantier_naval(f) {
    f.box(3.6, 0.04, 1.6, matEau, 0, 0.0, -1.0).castShadow = false
    // cale inclinée
    const c = f.piece(1.2, 0.08, 3.4, BOIS_F, -0.3, 0.15, 0); c.rotation.x = 0.08
    // coque en construction : quille et membrures
    f.box(0.12, 0.15, 3.0, BOIS, -0.3, 0.25, 0)
    for (let k = 0; k < 8; k++) {
      const z = -1.2 + k * 0.35, l = 0.75 - Math.abs(k - 3.5) * 0.08
      for (const s of [-1, 1]) f.piece(0.07, l, 0.07, 0xb08a5a, -0.3 + s * 0.32, 0.3 + l / 2, z).rotation.z = -s * 0.5
      f.box(0.6, 0.06, 0.07, 0xb08a5a, -0.3, 0.3, z)
    }
    f.piece(0.12, 0.9, 0.12, BOIS, -0.3, 0.75, 1.55).rotation.x = -0.4
    // échafaudage et grue
    for (const z of [-0.8, 0.4]) for (const s of [-1, 1]) f.box(0.07, 1.6, 0.07, BOIS, -0.3 + s * 0.85, 0, z)
    for (const s of [-1, 1]) f.box(0.3, 0.05, 1.5, BOIS, -0.3 + s * 0.85, 1.0, -0.2)
    planches(f, 1.4, 0.8); rondins(f, 1.4, -0.4, 2, 1.0)
    f.box(0.9, 1.0, 0.8, MURS.bois, 1.4, 0, 1.4); f.gable(1.1, 1.0, 0.45, TOITS.ardoise, 1.4, 1.0, 1.4, MURS.bois)
  },
  phare(f) {
    rocher(f, 0, 0.2, 0, 1.4, 0x6e6a60).scale.set(1.3, 0.4, 1.3)
    const h = 4.6, seg = 6
    for (let k = 0; k < seg; k++) {
      const r0 = 0.85 - k * 0.04, r1 = 0.85 - (k + 1) * 0.04
      f.cyl(r1, r0, h / seg, k % 2 ? 0xb3352b : 0xf0ece0, 0, 0.5 + k * h / seg, 0, 12)
    }
    const yt = 0.5 + h
    f.cyl(0.85, 0.85, 0.12, MURS.pierre, 0, yt, 0, 12)
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; f.box(0.04, 0.35, 0.04, FER, Math.cos(a) * 0.8, yt + 0.12, Math.sin(a) * 0.8) }
    f.tore(0.8, 0.025, FER, 0, yt + 0.47, 0).rotation.x = Math.PI / 2
    f.cyl(0.45, 0.45, 0.7, matFenetre, 0, yt + 0.12, 0, 10)
    f.box(0.3, 0.3, 0.3, matBraise, 0, yt + 0.3, 0)
    f.dome(0.5, 0xb3352b, 0, yt + 0.82, 0)
    f.porte(0, 0.82, 0.5, 1.1, 'z', 0.5)
    for (const y of [2.0, 3.4]) f.fenetre(0, y, 0.78, 0.2, 0.35)
    f.box(1.0, 1.0, 0.8, MURS.enduit, 1.3, 0, 1.2); f.gable(1.2, 1.0, 0.45, TOITS.rouge, 1.3, 1.0, 1.2, MURS.enduit)
  },
  route_com(f) {
    f.add(construireModele('route', {}, f.seed))
    // borne milliaire, poteau indicateur, oratoire, chariot
    f.box(0.3, 0.6, 0.2, CHAINE, -1.4, 0, -1.2); f.dome(0.15, CHAINE, -1.4, 0.6, -1.2)
    f.box(0.08, 1.8, 0.08, BOIS, 1.4, 0, -1.2)
    for (const [y, a] of [[1.6, 0.4], [1.35, -0.6], [1.1, 2.6]]) f.piece(0.65, 0.14, 0.04, 0xd8c8a0, 1.4 + Math.cos(a) * 0.28, y, -1.2 - Math.sin(a) * 0.28).rotation.y = a
    f.box(0.12, 1.3, 0.12, MURS.pierre, -1.4, 0, 1.3); f.box(0.4, 0.45, 0.3, MURS.pierre, -1.4, 1.3, 1.3); f.gable(0.55, 0.45, 0.25, TOITS.ardoise, -1.4, 1.75, 1.3)
    f.box(0.2, 0.25, 0.02, matFenetre, -1.4, 1.4, 1.46)
    charrette(f, 0.4, 0.3, 0.05, 0xc04a3a, false)
  },
  garnison(f) {
    // cour fortifiée : enceinte basse, tentes, mât
    const m = 1.85
    for (const [a, b, c, d] of [[-m, -m, m, -m], [m, -m, m, m], [-m, -m, -m, m]]) { const L = Math.hypot(c - a, d - b); f.box(c === a ? 0.3 : L, 1.1, c === a ? L : 0.3, MURS.pierre, (a + c) / 2, 0, (b + d) / 2) }
    for (const s of [-1, 1]) f.box(1.2, 1.1, 0.3, MURS.pierre, s * 1.25, 0, m)
    f.sous(0, 0, 0, 0, a => { for (let k = 0; k < 5; k++) for (const s of [-1, 1]) a.box(0.22, 0.25, 0.3, MURS.pierre, s * (m), 1.1, -m + 0.3 + k * 0.75) })
    for (const s of [-1, 1]) { f.box(0.5, 1.8, 0.5, MURS.pierre, s * 0.6, 0, m); f.creneaux(0.5, 0.5, 1.8, MURS.pierre, s * 0.6, m, 0.15, 0.25) }
    f.cyl(0.55, 0.6, 2.6, MURS.pierre, -m + 0.2, 0, -m + 0.2, 10); f.cone(0.7, 1.2, TOITS.rouge, -m + 0.2, 2.6, -m + 0.2, 10, 0)
    tente(f, 0.8, -0.9, 0.65, 1.2, 0xe9dfc7, 0xb3352b); tente(f, -0.6, 0.0, 0.6, 1.1, 0xe9dfc7, 0x3f5f80)
    drapeauMat(f, 0.3, 0.6, 3.4, TOITS.rouge)
    rateliers(f, 1.1, 0.6, 4)
  },
  antenne(f) {
    const i = corps(f, { w: 2.5, d: 1.8, h1: 1.8, h2: 1.4, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 1.5, forme: 'croupe', z: -0.6, porte: 0, pw: 0.65, ph: 1.4, fen: [-0.85, 0.85], fen2: [-0.85, 0, 0.85] })
    // blason
    f.box(0.5, 0.6, 0.05, 0x3f5f80, 0, i.y1 - 0.1, i.zf + 0.03)
    f.piece(0.5, 0.08, 0.06, OR, 0, i.y1 + 0.25, i.zf + 0.05)
    f.cone(0.25, 0.25, 0x3f5f80, 0, i.y1 - 0.35, i.zf + 0.03, 4, Math.PI / 4).rotation.x = Math.PI
    for (const [s, c] of [[-1, 0x7a3a8a], [1, 0x2f6f4f]] as const) { f.piece(0.04, 0.04, 0.9, BOIS_F, s * 0.55, i.y0 + 1.6, i.zf + 0.45).rotation.x = -0.5; f.box(0.6, 0.45, 0.02, c, s * 0.55 + 0.3 * s * 0, i.y0 + 1.25, i.zf + 0.8) }
    // jardin d'apparat
    for (const s of [-1, 1]) { f.box(1.2, 0.35, 0.3, 0x3f6e3a, s * 1.15, 0, 1.45); for (const x of [0.75, 1.55]) { f.cyl(0.04, 0.04, 0.5, BOIS_F, s * x, 0, 0.85, 5); f.boule(0.22, 0x3f6e3a, s * x, 0.65, 0.85, 1) } }
  },
}

/* ───────── Bâtiments à la taille de leur terrain ─────────
   Le tableur du MJ donne une taille à chaque bâtiment (plan.ts) ; la scène passe ici son terrain, en unités
   du modèle (1 unité = 1,6 m), façade vers +z, centré sur l'origine. Les grands bâtiments et les cultures sont
   dessinés pour leur terrain, portes à hauteur d'homme ; les autres gardent leur modèle, ajusté au terrain,
   avec une cour autour. */
export interface Lot { w: number; d: number }
type ModeleTerrain = (f: Fab, o: ShapeOpt, rnd: Rnd, lot: Lot) => void

/** n positions espacées de pas, centrées sur 0 */
const rangee = (n: number, pas: number) => Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * pas)
/** positions réparties sur une longueur L (environ tous les pas), sauf autour des x de « sauf » */
function travees(L: number, pas: number, sauf: number[] = [], ecart = 0.6) {
  const n = Math.max(1, Math.floor(L / pas))
  return rangee(n, L / n).filter(x => sauf.every(s => Math.abs(x - s) > ecart))
}
/** muret ou haie le long d'un segment horizontal ou vertical, avec sa partie pleine */
function muret(f: Fab, x0: number, z0: number, x1: number, z1: number, h: number, c: number, ep = 0.3) {
  const L = Math.hypot(x1 - x0, z1 - z0)
  if (L < 0.05) return
  const horiz = Math.abs(z1 - z0) < Math.abs(x1 - x0)
  f.box(horiz ? L : ep, h, horiz ? ep : L, c, (x0 + x1) / 2, 0, (z0 + z1) / 2)
  f.plein((x0 + x1) / 2, (z0 + z1) / 2, horiz ? L : ep, horiz ? ep : L)
}
/** meule de foin */
function meule(f: Fab, x: number, z: number, s = 1) {
  f.cyl(0.55 * s, 0.6 * s, 0.7 * s, PAILLE, x, 0, z, 9)
  f.cone(0.62 * s, 0.7 * s, PAILLE, x, 0.7 * s, z, 9, 0)
}
/** abreuvoir */
function abreuvoir(f: Fab, x: number, z: number, rot = 0) {
  f.sous(x, 0, z, rot, a => { a.box(1.0, 0.3, 0.32, BOIS_F, 0, 0, 0); a.box(0.9, 0.03, 0.24, matEau, 0, 0.27, 0) })
}

/** hangar ouvert sur poteaux, toit à deux pans (faîtage le long de x) */
function hangar(f: Fab, x: number, z: number, w: number, d: number, h: number, toit: number, pas = 1.6) {
  for (const px of [-w / 2 + 0.08, w / 2 - 0.08, ...travees(w - 1.6, pas)]) for (const pz of [-d / 2 + 0.08, d / 2 - 0.08]) f.box(0.14, h, 0.14, POUTRE, x + px, 0, z + pz)
  f.toit(w + 0.3, d + 0.5, Math.min(1.4, d * 0.45), toit, x, h, z, POUTRE)
}
/** appentis : poteaux devant, toit qui descend de la hauteur haut (au fond) à bas (devant, vers +z) */
function appentis(f: Fab, x: number, z: number, w: number, d: number, haut: number, bas: number, toit: number) {
  for (const px of [-w / 2 + 0.08, w / 2 - 0.08]) f.box(0.12, bas, 0.12, POUTRE, x + px, 0, z + d / 2 - 0.08)
  const p = f.piece(w + 0.2, 0.06, Math.hypot(d, haut - bas) + 0.2, toit, x, (haut + bas) / 2, z)
  p.rotation.x = Math.atan2(haut - bas, d)
}
/** jardin de simples clos d'une barrière : touffes d'herbes et fleurs en rangs */
function jardinSimples(f: Fab, x0: number, z0: number, x1: number, z1: number, porte = false) {
  if (x1 - x0 < 1 || z1 - z0 < 1) return
  cloture(f, x0, z0, x1, z1, porte)
  let k = 0
  for (let z = z0 + 0.4; z < z1 - 0.3; z += 0.45) for (let x = x0 + 0.35; x < x1 - 0.25; x += 0.5, k++) {
    f.boule(0.13, [0x4d7d45, 0x6b9a4a, 0x5a8a6a][k % 3], x, 0.1, z).scale.y = 0.8
    if (k % 3 === 0) f.boule(0.05, [0xb06ad0, 0xe8c25a, 0xd7769a][(k / 3) % 3], x, 0.22, z)
  }
}
/** Forteresse sur tout le terrain : courtines crénelées, tours rondes aux angles, châtelet sur la rue,
 * donjon au milieu, casernement au fond. roc : bâtie sur des rochers, en pierre sombre. */
function forteresse(f: Fab, lot: Lot, roc: boolean) {
  const W = lot.w - 0.4, D = lot.d - 0.4, h = 2.8, m = roc ? MURS.sombre : MURS.pierre
  if (roc) for (const [x, z, r] of [[-W / 2, -D / 2, 2.2], [W / 2, -D / 2, 2.0], [-W / 2, D / 2, 1.8], [W / 2, D / 2, 2.1], [0, -D / 2, 1.9], [-W / 2, 0, 1.6], [W / 2, 0, 1.7]] as const)
    rocher(f, x, 0.1, z, r, 0x6e6a60).scale.set(1.3, 0.5, 1.3)
  const y0 = 0
  const murs: [number, number, number, number][] = [[-W / 2, -D / 2, W / 2, -D / 2], [-W / 2, -D / 2, -W / 2, D / 2], [W / 2, -D / 2, W / 2, D / 2], [-W / 2, D / 2, -2.0, D / 2], [2.0, D / 2, W / 2, D / 2]]
  for (const [x0, z0, x1, z1] of murs) {
    const L = Math.hypot(x1 - x0, z1 - z0), horiz = Math.abs(z1 - z0) < 0.01
    f.box(horiz ? L : 0.8, h + y0, horiz ? 0.8 : L, m, (x0 + x1) / 2, 0, (z0 + z1) / 2)
    f.plein((x0 + x1) / 2, (z0 + z1) / 2, horiz ? L : 0.8, horiz ? 0.8 : L)
    const n = Math.max(2, Math.floor(L / 0.7))
    for (let k = 0; k <= n; k += 2) f.box(0.35, 0.4, 0.35, m, x0 + (x1 - x0) * k / n, h + y0, z0 + (z1 - z0) * k / n)
  }
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) {
    f.cyl(1.5, 1.7, 4.0 + y0, m, x, 0, z, 12); f.plein(x, z, 3.2, 3.2)
    f.sous(x, 0, z, 0, a => a.creneauxRond(1.5, 4.0 + y0, 10, m))
    f.cone(1.3, 2.0, TOITS.ardoise, x, 4.0 + y0, z, 12, 0)
    f.meurtriere(x, 2.2 + y0, z + (z > 0 ? 1.51 : -1.51))
  }
  // châtelet d'entrée sur la rue et donjon carré
  f.sous(0, y0, D / 2, 0, a => { a.add(construireModele('porte', {}, 3)) }, 1.15)
  f.plein(-1.5, D / 2, 1.4, 1.8); f.plein(1.5, D / 2, 1.4, 1.8)
  f.sous(0, y0, -D / 6, 0, a => { a.add(construireModele('tour', { mat: roc ? 'sombre' : 'pierre', roof: 'ardoise' }, 5)) }, 1.45)
  f.plein(0, -D / 6, 2.8, 2.8)
  // casernement contre la courtine du fond, râteliers, mât
  const cw = Math.min(W * 0.38, 12)
  corps(f, { w: cw, d: 2.6, h1: 1.8, mat: roc ? 'sombre' : 'pierre', toit: TOITS.ardoise, hr: 1.0, forme: 'plat', x: -W / 4, z: -D / 2 + 1.9, socle: y0 + 0.3, porte: 0, fen: travees(cw - 1, 1.2, [0], 0.8) })
  rateliers(f, W / 4, -D / 2 + 1.7, 5); rateliers(f, W / 4 + 1.2, -D / 2 + 1.7, 5)
  drapeauMat(f, W / 4, D / 6, 4.5 + y0, TOITS.rouge)
}

const TERRAINS: Record<string, ModeleTerrain> = {
  conseil(f, _o, _r, lot) {
    // grande halle de pierre à deux niveaux sur la largeur du terrain, pavillon central sous un beffroi,
    // arcades au rez-de-chaussée ; devant, un parvis avec perron, drapeaux et bancs
    const W = Math.min(lot.w - 0.6, 12.5), D = Math.min(lot.d - 1.9, 3.4), z0 = -lot.d / 2 + 0.3 + D / 2
    const baies = travees(W - 0.8, 0.85, [0], 1.6)
    const i = corps(f, { w: W, d: D, h1: 2.0, h2: 1.6, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 1.7, forme: 'croupe', z: z0, porte: null, fen2: baies, chem: [-W / 2 + 1.0, -0.5] })
    for (const x of baies) f.arche(x, i.y0, i.zf + 0.01, 0.46, 0.8, 0.03, NOIR)
    // pavillon central en avant-corps, plus haut
    const pw = 2.6, pd = D + 0.6, pz = z0 + 0.3, ph = 4.4
    f.box(pw, ph, pd, MURS.pierre, 0, i.y0, pz); f.chainage(pw, ph, pd, i.y0, 0, pz); f.plein(0, pz, pw, pd)
    const zp = pz + pd / 2
    f.porte(0, zp + 0.01, 0.95, 1.75, 'z', i.y0)
    f.box(1.2, 0.08, 0.4, CHAINE, 0, i.y1 + 0.25, zp + 0.18)
    for (const s of [-1, 1]) f.box(0.05, 0.4, 0.05, FER, s * 0.55, i.y1 + 0.33, zp + 0.36)
    f.baie(0, i.y1 + 0.45, zp + 0.01, 0.5, 0.75)
    for (const s of [-1, 1]) f.baie(s * 0.85, i.y1 + 0.5, zp + 0.01, 0.36, 0.6)
    f.arche(0, i.y0 + ph - 0.9, zp + 0.02, 0.5, 0.15, 0.03, matFenetre)
    const yt = i.y0 + ph
    f.box(pw + 0.2, 0.14, pd + 0.2, CHAINE, 0, yt - 0.05, pz)
    f.croupe(pw + 0.4, pd + 0.4, 1.6, TOITS.bleu, 0, yt + 0.09, pz)
    // beffroi au faîte du pavillon
    const yb = yt + 0.9
    f.box(1.0, 1.2, 1.0, MURS.pierre, 0, yb, pz)
    for (const s of [-1, 1]) { f.arche(0, yb + 0.3, pz + s * 0.51, 0.4, 0.35, 0.03, NOIR); f.arche(s * 0.51, yb + 0.3, pz, 0.4, 0.35, 0.03, NOIR, 'x') }
    f.cyl(0.08, 0.16, 0.26, OR, 0, yb + 0.35, pz, 8)
    f.pyr(1.3, 1.3, TOITS.bleu, 0, yb + 1.2, pz)
    f.boule(0.09, OR, 0, yb + 2.55, pz)
    // perron et parvis
    for (let k = 0; k < 3; k++) f.box(2.2 - k * 0.3, 0.1, 0.3, CHAINE, 0, k * 0.1, zp + 0.15 + (2 - k) * 0.3)
    for (const s of [-1, 1]) drapeauMat(f, s * 2.1, zp + 0.9, 3.2, s < 0 ? TOITS.bleu : 0xc9a34a)
    for (const s of [-1, 1]) { bancPierre(f, s * (W / 2 - 1.4), lot.d / 2 - 0.45); lanterne(f, s * (pw / 2 + 0.3), i.y0 + 1.9, i.zf) }
  },
  chapelle(f, _o, rnd, lot) {
    // église de village : nef à contreforts, chevet arrondi, clocher-porche à flèche ;
    // dessinée le long de x, façade en +x, puis tournée pour regarder la rue
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, tw = 1.8, y0 = 0.25, h = 2.9
      const nw = Math.min(l - 1.4, 3.3), nl = Math.min(L - tw - 1.2 - nw / 2, 9.5)
      const xf = L / 2 - 0.5 - tw, nx = xf - nl / 2
      a.socle(nl + 0.1, nw + 0.1, y0, nx)
      a.box(nl, h, nw, MURS.pierre, nx, y0, 0); a.chainage(nl, h, nw, y0, nx); a.plein(nx, 0, nl, nw)
      a.toit(nl + 0.3, nw + 0.6, 2.2, TOITS.ardoise, nx, y0 + h, 0, MURS.pierre, nl)
      for (const x of travees(nl - 0.6, 1.35)) for (const s of [-1, 1]) {
        a.fenetre(nx + x, y0 + 0.9, s * (nw / 2 + 0.01), 0.26, 1.05)
        a.cone(0.13, 0.24, 0x3a3226, nx + x, y0 + 1.95, s * (nw / 2 + 0.01), 3, Math.PI / 2)
      }
      for (const x of travees(nl, 1.35).map(x => x + 0.68).filter(x => x < nl / 2 - 0.2)) for (const s of [-1, 1]) {
        a.box(0.26, 1.6, 0.34, MURS.pierre, nx + x, 0, s * (nw / 2 + 0.17))
        a.box(0.26, 0.7, 0.2, MURS.pierre, nx + x, 1.6, s * (nw / 2 + 0.1))
      }
      // chevet en demi-cercle
      const xa = nx - nl / 2
      a.cyl(nw / 2, nw / 2 + 0.05, h + y0, MURS.pierre, xa, 0, 0, 12); a.plein(xa - nw / 4, 0, nw / 2, nw)
      a.cone(nw / 2 + 0.3, 1.7, TOITS.ardoise, xa, y0 + h, 0, 12, 0)
      for (const z of [-0.6, 0.6]) a.fenetre(xa - nw / 2 * 0.8, y0 + 0.9, z, 0.22, 0.9, 'x')
      // clocher-porche
      const tx = xf + tw / 2, th = 6.0
      a.box(tw + 0.16, 0.45, tw + 0.16, SOCLE, tx, 0, 0)
      a.box(tw, th, tw, MURS.pierre, tx, 0, 0); a.chainage(tw, th - 0.45, tw, 0.45, tx); a.plein(tx, 0, tw, tw)
      for (const s of [-1, 1]) {
        a.arche(tx, th - 1.2, s * (tw / 2 + 0.01), 0.46, 0.6, 0.04, 0x221d18)
        a.arche(tx + s * (tw / 2 + 0.01), th - 1.2, 0, 0.46, 0.6, 0.04, 0x221d18, 'x')
      }
      a.meurtriere(tx + tw / 2 + 0.01, th - 2.6, 0, 'x')
      a.box(tw + 0.24, 0.18, tw + 0.24, CHAINE, tx, th, 0)
      a.cone(tw * 0.74, 4.2, TOITS.ardoise, tx, th + 0.18, 0, 8, Math.PI / 8)
      a.piece(0.06, 0.6, 0.06, 0xc9a34a, tx, th + 4.6, 0); a.piece(0.34, 0.06, 0.06, 0xc9a34a, tx, th + 4.7, 0)
      a.porte(tx + tw / 2 + 0.01, 0, 0.75, 1.6, 'x')
      for (let k = 0; k < 2; k++) a.box(0.3, 0.1, 1.4 - k * 0.3, CHAINE, tx + tw / 2 + 0.3 - k * 0.15, k * 0.1, 0)
      // deux ifs de part et d'autre
      for (const s of [-1, 1]) { a.cone(0.45, 1.9, 0x24452f, tx + tw / 2 + 0.6, 0.3, s * (tw / 2 + 0.7), 7, 0); a.cyl(0.07, 0.09, 0.35, 0x4a3222, tx + tw / 2 + 0.6, 0, s * (tw / 2 + 0.7), 5) }
      if (rnd(3) > 0.5) bancPierre(a, nx + nl / 4, nw / 2 + 0.9)
    })
  },
  ecole(f, _o, rnd, lot) {
    // longue maison d'école à étage, entrée sur le pignon côté rue sous un clocheton ;
    // au fond, la cour de récréation fermée d'une barrière ; dessinée le long de x puis tournée
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w
      const bw = Math.min(L * 0.62, 8.5), bd = Math.min(l - 1.4, 3.4), bx = L / 2 - 0.3 - bw / 2
      const i = corps(a, { w: bw, d: bd, h1: 1.8, h2: 1.4, j: 0.15, mat: 'enduit', toit: TOITS.bleu, hr: 1.8, x: bx, porte: 0, entree: 'x', fen: [-0.95, 0.95], fen2: [-0.75, 0, 0.75] })
      for (const x of travees(bw - 1.0, 1.0)) for (const s of [-1, 1]) {
        a.croisee(bx + x, i.y0 + 0.6, s * (bd / 2 + 0.01), 0.36, 0.55)
        a.croisee(bx + x, i.y1 + 0.4, s * (i.dd / 2 + 0.01), 0.34, 0.55)
      }
      // clocheton sur le faîtage, côté rue
      const xc = bx + bw / 2 - 0.5, yc = i.yt + i.hr - 0.3
      a.box(0.6, 0.8, 0.6, MURS.enduit, xc, yc, 0)
      a.arche(xc + 0.31, yc + 0.2, 0, 0.3, 0.25, 0.02, NOIR, 'x'); a.arche(xc, yc + 0.2, 0.31, 0.3, 0.25, 0.02, NOIR)
      a.cyl(0.06, 0.13, 0.18, OR, xc, yc + 0.25, 0, 8)
      a.pyr(0.85, 0.8, TOITS.bleu, xc, yc + 0.8, 0)
      // auvent d'entrée
      for (const s of [-1, 1]) a.box(0.08, 1.4, 0.08, BOIS, bx + bw / 2 + 0.75, 0, s * 0.55)
      a.piece(0.9, 0.06, 1.4, TOITS.bleu, bx + bw / 2 + 0.4, i.y0 + 1.45, 0).rotation.z = -0.3
      // cour de récréation
      const cx0 = -L / 2 + 0.25, cx1 = bx - bw / 2 - 0.3
      if (cx1 - cx0 > 1.5) {
        cloture(a, cx0, -l / 2 + 0.25, cx1, l / 2 - 0.25)
        a.arbre((cx0 + cx1) / 2, -l / 4, 1.1, 0x5a8a4b)
        for (const z of [l / 4]) a.box(1.2, 0.06, 0.3, BOIS, (cx0 + cx1) / 2, 0.4, z)
        a.box(0.06, 0.4, 0.06, BOIS_F, (cx0 + cx1) / 2 - 0.5, 0, l / 4); a.box(0.06, 0.4, 0.06, BOIS_F, (cx0 + cx1) / 2 + 0.5, 0, l / 4)
        a.box(0.9, 0.6, 0.06, 0x2f3b33, cx1 - 0.6, 0.5, 0); a.box(0.06, 1.1, 0.06, BOIS_F, cx1 - 0.6, 0, -0.03)
      }
      if (rnd(2) > 0.3) a.arbre(bx + bw / 2 + 0.6, l / 2 - 0.5, 0.75)
    })
  },
  auberge(f, _o, rnd, lot) {
    // auberge : corps de logis à étage et, accolée, l'écurie des voyageurs ; terrasse et charrette devant
    const W = lot.w - 0.4, D = Math.min(lot.d - 1.9, 3.6), z0 = -lot.d / 2 + 0.3 + D / 2
    const wl = Math.min(W * 0.58, 7.2), we = Math.min(W - wl - 0.15, 5.5)
    const xl = -W / 2 + wl / 2, xe = W / 2 - we / 2
    const i = corps(f, { w: wl, d: D, h1: 1.8, h2: 1.6, j: 0.18, mat: 'pierre', toit: TOITS.rouge, hr: 2.0, x: xl, z: z0, porte: -0.4, pw: 0.75, ph: 1.5,
      fen: travees(wl - 0.8, 1.0, [-0.4], 0.7), fen2: travees(wl - 0.6, 0.85), chem: [wl / 2 - 0.8, -0.5] })
    panneau(f, xl - wl / 2 + 0.6, i.y0 + 1.7, i.zf, 0x6b2e1e, (x, y, z) => f.boule(0.1, OR, x, y, z))
    lanterne(f, xl + 0.4, i.y0 + 1.4, i.zf)
    // écurie : stalles ouvertes sous un toit de chaume
    const de = D - 0.3, ze = z0 - 0.15
    const ie = corps(f, { w: we, d: de, h1: 1.6, mat: 'bois', toit: TOITS.chaume, hr: 1.5, x: xe, z: ze, porte: null })
    const stalles = travees(we - 0.5, 1.05)
    for (const x of stalles) { f.box(0.62, 0.7, 0.05, BOIS_F, xe + x, ie.y0, ie.zf + 0.02); f.box(0.62, 0.55, 0.04, NOIR, xe + x, ie.y0 + 0.75, ie.zf + 0.01) }
    for (const [k, x] of stalles.slice(0, 3).entries()) animal(f, xe + x, ie.zf + 0.8, -Math.PI / 2 + (k - 1) * 0.25, 'cheval', [0x6b4423, 0x3d2a1b, 0xa8a098][k])
    botte(f, xe + we / 2 - 0.4, ie.zf + 0.5); botte(f, xe + we / 2 - 0.4, ie.zf + 0.9); botte(f, xe + we / 2 - 0.4, ie.zf + 0.7, 0.3, 0.2)
    abreuvoir(f, xe - 0.4, lot.d / 2 - 0.45)
    // terrasse : tables et tonneaux
    for (const x of travees(wl - 1.2, 1.7)) tablee(f, xl + x, lot.d / 2 - 0.7)
    f.tonneau(xl - wl / 2 + 0.3, i.zf + 0.45); f.tonneau(xl - wl / 2 + 0.3, i.zf + 0.9); f.tonneau(xl - wl / 2 + 0.3, i.zf + 0.68, 0.5, rnd(1) > 0.5)
    charrette(f, xe + we / 2 - 1.0, lot.d / 2 - 0.55, Math.PI + 0.2, 0x9a7a52)
  },
  comptoir(f, _o, rnd, lot) {
    // comptoir de commerce : maison du marchand sur la rue, grand entrepôt au fond,
    // cour fermée d'un mur avec son portail ; caisses, sacs, balance et charrettes dans la cour
    const W = lot.w - 0.3, D = lot.d - 0.3
    const mw = Math.min(W * 0.55, 6.8), md = 3.4, mx = -W / 2 + mw / 2, mz = D / 2 - md / 2
    const i = corps(f, { w: mw, d: md, h1: 1.9, h2: 1.4, j: 0.15, mat: 'pierre', toit: TOITS.vert, hr: 1.7, x: mx, z: mz, porte: -mw / 2 + 0.7, fen2: travees(mw - 0.6, 0.85), chem: [mw / 2 - 0.7, -0.4] })
    for (const x of travees(mw - 2.2, 1.1).map(x => x + 0.5)) {
      f.arche(mx + x, i.y0 + 0.3, i.zf + 0.01, 0.7, 0.7, 0.03, NOIR)
      f.box(0.78, 0.07, 0.4, BOIS, mx + x, i.y0 + 0.5, i.zf + 0.2)
      for (const [u, c] of [[-0.2, 0xc04a3a], [0, 0xd3a03a], [0.2, 0x5a7a9a]] as const) f.box(0.14, 0.1, 0.14, c, mx + x + u, i.y0 + 0.57, i.zf + 0.2)
    }
    auvent(f, mx + 0.5, i.y0 + 1.7, i.zf, mw - 1.6, 0.7, TOITS.vert)
    // entrepôt au fond, sur toute la largeur
    const ew = W - 0.4, ed = Math.min(3.6, D * 0.32), ez = -D / 2 + ed / 2
    const ie = corps(f, { w: ew, d: ed, h1: 2.4, mat: 'bois', toit: TOITS.ardoise, hr: 1.8, z: ez, porte: null })
    for (const x of [-ew / 4, ew / 4]) {
      f.box(1.4, 1.8, 0.06, BOIS_F, x, ie.y0, ie.zf + 0.02)
      for (const s of [-1, 1]) f.piece(0.04, 2.2, 0.08, POUTRE, x, ie.y0 + 0.9, ie.zf + 0.06).rotation.z = s * 0.66
    }
    f.box(0.9, 0.9, 0.5, MURS.bois, 0, ie.yt - 0.3, ie.zf - 0.2)
    f.gable(0.9, 1.0, 0.45, TOITS.ardoise, 0, ie.yt + 0.6, ie.zf - 0.15, MURS.bois, Math.PI / 2)
    f.piece(0.12, 0.12, 1.0, POUTRE, 0, ie.yt + 0.55, ie.zf + 0.3)
    f.box(0.01, 1.0, 0.01, 0x3a2a1a, 0, ie.yt - 0.45, ie.zf + 0.75); f.caisse(0, ie.zf + 0.75, ie.yt - 0.85, 0.35)
    // mur de la cour et portail
    const mh = 1.0, xd = mx + mw / 2 + 0.1
    muret(f, -W / 2, ez + ed / 2, -W / 2, mz - md / 2, mh, MURS.pierre)
    muret(f, W / 2, ez + ed / 2, W / 2, D / 2, mh, MURS.pierre)
    const xp = (xd + W / 2) / 2
    muret(f, xd, D / 2, xp - 0.9, D / 2, mh, MURS.pierre); muret(f, xp + 0.9, D / 2, W / 2, D / 2, mh, MURS.pierre)
    for (const s of [-1, 1]) { f.box(0.4, 1.5, 0.4, MURS.pierre, xp + s * 0.95, 0, D / 2); f.boule(0.14, CHAINE, xp + s * 0.95, 1.6, D / 2) }
    // la cour
    const cz0 = ez + ed / 2 + 0.6, cz1 = mz - md / 2 - 0.3
    for (const [x, z] of [[0.3, 0.2], [0.65, 0.35], [0.35, 0.55]]) f.caisse(-W / 2 + 0.6 + x, cz0 + z)
    f.caisse(-W / 2 + 0.75, cz0 + 0.4, 0.36, 0.3)
    for (const [x, z] of [[0.2, 0.0], [0.5, 0.15], [0.3, 0.3]]) sac(f, W / 2 - 1.0 + x, cz0 + 0.3 + z)
    f.tonneau(W / 2 - 0.5, (cz0 + cz1) / 2); f.tonneau(W / 2 - 0.5, (cz0 + cz1) / 2 + 0.45)
    charrette(f, 0.6, (cz0 + cz1) / 2 + 0.4, 0.3, 0xc9b48a, true)
    if (cz1 - cz0 > 3) charrette(f, -1.2, (cz0 + cz1) / 2 - 0.9, -0.4, 0x9a7a52)
    f.box(0.06, 0.8, 0.06, FER, xp - 1.6, 0, D / 2 - 0.9); f.piece(0.6, 0.03, 0.03, FER, xp - 1.6, 0.8, D / 2 - 0.9)
    for (const s of [-1, 1]) f.cyl(0.1, 0.08, 0.03, OR, xp - 1.6 + s * 0.28, 0.55, D / 2 - 0.9, 8)
    if (rnd(4) > 0.4) f.arbre(-W / 2 + 1.0, cz1 - 0.6, 0.9)
  },
  forge(f, _o, _r, lot) {
    // logis du forgeron en pierre et, accolée, la forge ouverte : foyer et hotte contre le mur du fond,
    // enclume, soufflet, baquet de trempe ; tas de charbon et barres de fer dans la cour
    const W = lot.w - 0.3, D = Math.min(lot.d - 1.1, 3.6), z0 = -lot.d / 2 + 0.3 + D / 2
    const lw = Math.min(W * 0.45, 4.2), lx = -W / 2 + lw / 2
    corps(f, { w: lw, d: D, h1: 1.9, h2: 1.2, j: 0.12, mat: 'pierre', haut: 'enduit', toit: TOITS.ardoise, hr: 1.7, x: lx, z: z0, porte: lw / 2 - 0.65, fen: [-lw / 2 + 0.7], fen2: travees(lw - 0.6, 0.85), chem: [-lw / 2 + 0.6, -0.4] })
    const fw = Math.min(W - lw - 0.2, 5.5), fx = lx + lw / 2 + 0.1 + fw / 2, fd = D
    for (const x of [fx - fw / 2 + 0.08, fx + fw / 2 - 0.08]) f.box(0.16, 2.2, 0.16, POUTRE, x, 0, z0 + fd / 2 - 0.1)
    f.box(fw, 2.0, 0.24, MURS.pierre, fx, 0, z0 - fd / 2 + 0.12); f.plein(fx, z0 - fd / 2 + 0.12, fw, 0.3)
    f.box(0.24, 2.0, fd, MURS.pierre, fx + fw / 2 - 0.12, 0, z0); f.plein(fx + fw / 2 - 0.12, z0, 0.3, fd)
    f.toit(fw + 0.3, fd + 0.5, 1.3, TOITS.ardoise, fx, 2.2, z0, MURS.pierre)
    // foyer, hotte et cheminée
    const hx = fx - fw / 4, hz = z0 - fd / 2 + 0.65
    f.box(1.1, 0.75, 0.9, SOCLE, hx, 0, hz); f.box(0.85, 0.06, 0.65, matBraise, hx, 0.75, hz); f.plein(hx, hz, 1.1, 0.9)
    f.box(1.1, 0.7, 0.9, SOCLE, hx, 1.55, hz - 0.05); f.cheminee(hx, 2.25, hz - 0.15, 2.0)
    f.box(0.55, 0.25, 0.35, CUIR, hx + 0.85, 0.55, hz)
    f.smoke.push(new THREE.Vector3(hx, 0.9, hz))
    // enclume, trempe, râtelier d'outils
    f.box(0.32, 0.5, 0.32, BOIS_F, hx, 0, hz + 1.1); f.box(0.5, 0.15, 0.22, FER, hx, 0.5, hz + 1.1); f.cone(0.08, 0.22, FER, hx + 0.33, 0.53, hz + 1.1, 4).rotation.z = -Math.PI / 2
    f.cyl(0.32, 0.28, 0.42, BOIS_F, fx + fw / 4, 0, hz + 0.1, 10); f.cyl(0.28, 0.28, 0.02, matEau, fx + fw / 4, 0.41, hz + 0.1, 10)
    rateliers(f, fx + fw / 4, z0 - fd / 2 + 0.35, 4)
    // charbon et fer dans la cour
    f.dome(0.6, 0x2e2a26, fx + fw / 2 - 1.0, 0, lot.d / 2 - 0.6, 8)
    for (let k = 0; k < 4; k++) f.box(1.3, 0.06, 0.06, FER, -W / 2 + 1.2, 0.05 + (k % 2) * 0.06, lot.d / 2 - 0.5 - k * 0.09)
    f.tonneau(fx - fw / 2 + 0.3, lot.d / 2 - 0.5)
  },
  cimetiere(f, _o, rnd, lot) {
    // enclos de pierre sur tout le terrain, portail sur la rue ; tombes en rangées de part et d'autre
    // de l'allée, calvaire au fond, ifs dans les coins
    const W = lot.w - 0.2, D = lot.d - 0.2, mh = 0.55
    muret(f, -W / 2, -D / 2, W / 2, -D / 2, mh, MURS.pierre, 0.25)
    for (const s of [-1, 1]) muret(f, s * W / 2, -D / 2, s * W / 2, D / 2, mh, MURS.pierre, 0.25)
    for (const s of [-1, 1]) {
      muret(f, s * 0.75, D / 2, s * W / 2, D / 2, mh, MURS.pierre, 0.25)
      f.box(0.32, 1.15, 0.32, MURS.pierre, s * 0.6, 0, D / 2); f.boule(0.13, CHAINE, s * 0.6, 1.27, D / 2)
    }
    const rangs = travees(D - 2.2, 1.0).map(z => z - 0.2)
    let k = 0
    for (const z of rangs) for (const x of travees(W - 0.8, 0.8, [0], 0.7)) {
      if (rnd(k++) < 0.18) continue
      if (rnd(k + 50) > 0.45) f.arche(x, 0, z, 0.32, 0.3, 0.08, 0x9b968a)
      else { f.box(0.07, 0.7, 0.07, 0x9b968a, x, 0, z); f.piece(0.32, 0.07, 0.07, 0x9b968a, x, 0.5, z) }
      f.box(0.32, 0.05, 0.55, 0x6f6447, x, 0, z + 0.35).castShadow = false
    }
    // calvaire au fond de l'allée
    const zc = -D / 2 + 0.8
    f.box(0.7, 0.2, 0.7, SOCLE, 0, 0, zc); f.box(0.45, 0.2, 0.45, SOCLE, 0, 0.2, zc)
    f.box(0.13, 2.0, 0.13, MURS.pierre, 0, 0.4, zc); f.piece(0.7, 0.13, 0.13, MURS.pierre, 0, 2.0, zc)
    for (const s of [-1, 1]) { f.cone(0.5, 2.1, 0x24452f, s * (W / 2 - 0.6), 0.3, -D / 2 + 0.6, 7, 0); f.cyl(0.08, 0.1, 0.4, 0x4a3222, s * (W / 2 - 0.6), 0, -D / 2 + 0.6, 5) }
  },
  theatre(f, _o, _r, lot) {
    // théâtre de plein air : estrade couverte au fond, décor et rideaux, mâts à bannières ;
    // les bancs du public font face à la scène, côté rue
    const W = lot.w - 0.3, D = lot.d - 0.3
    const sw = Math.min(W * 0.72, 6.8), sd = 2.3, sz = -D / 2 + sd / 2, sh = 0.75
    f.box(sw, sh, sd, BOIS, 0, 0, sz); f.plein(0, sz, sw, sd)
    for (const x of travees(sw, 0.5)) f.box(0.03, 0.01, sd, BOIS_F, x, sh, sz)
    f.box(sw, 0.55, 0.04, 0x8a2a2a, 0, 0.1, sz + sd / 2 + 0.02)
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) f.box(0.7, 0.25, 0.3, BOIS_F, s * (sw / 2 - 0.5), k * 0.25, sz + sd / 2 + 0.2 + (2 - k) * 0.3)
    // décor du fond et rideaux
    const zd = sz - sd / 2 + 0.08
    f.box(sw, 2.6, 0.1, 0x5a3a2a, 0, sh, zd)
    for (const s of [-1, 1]) { f.box(sw * 0.22, 2.3, 0.06, 0xa8302a, s * (sw / 2 - sw * 0.11), sh, zd + 0.1); f.box(0.1, 2.3, 0.08, OR, s * (sw / 2 - sw * 0.22), sh, zd + 0.12) }
    f.box(sw * 0.5, 1.4, 0.05, 0x3f6c96, 0, sh + 0.5, zd + 0.08)
    f.box(sw + 0.2, 0.3, 0.14, 0x8a2a2a, 0, sh + 2.45, zd + 0.1)
    // toit de toile au-dessus de la scène
    for (const s of [-1, 1]) { f.box(0.14, sh + 2.9, 0.14, POUTRE, s * (sw / 2 - 0.07), 0, sz + sd / 2 - 0.1); f.box(0.14, sh + 2.9, 0.14, POUTRE, s * (sw / 2 - 0.07), 0, zd) }
    const n = 7
    for (let k = 0; k < n; k++) { const b = f.piece(sw / n, 0.05, sd + 0.3, k % 2 ? TOILE : 0xa8302a, -sw / 2 + (k + 0.5) * sw / n, sh + 2.95, sz); b.rotation.x = -0.12 }
    for (const s of [-1, 1]) drapeauMat(f, s * (sw / 2 + 0.4), sz + sd / 2, 3.8, s < 0 ? 0xa8302a : 0xd4a02a)
    // bancs du public, une allée au milieu
    for (let z = sz + sd / 2 + 1.1; z < D / 2 - 0.3; z += 0.85) for (const s of [-1, 1]) {
      const bw = Math.min(sw / 2 - 0.5, 2.6), bx = s * (0.45 + bw / 2)
      f.box(bw, 0.08, 0.28, BOIS, bx, 0.38, z)
      for (const u of [-1, 1]) f.box(0.07, 0.38, 0.22, BOIS_F, bx + u * (bw / 2 - 0.15), 0, z)
    }
  },
  scierie(f, _o, rnd, lot) {
    // hangar ouvert sur poteaux, scie de long sur son chevalet ; grumes et planches empilées dans la cour
    const W = lot.w - 0.3, D = lot.d - 0.3
    const hw = Math.min(W * 0.55, 6.2), hd = Math.min(D - 1.6, 3.2), hx = -W / 2 + hw / 2, hz = -D / 2 + hd / 2
    for (const x of [-hw / 2 + 0.08, hw / 2 - 0.08, ...travees(hw - 1.6, 1.8)]) for (const z of [hz - hd / 2 + 0.08, hz + hd / 2 - 0.08]) f.box(0.15, 2.0, 0.15, POUTRE, hx + x, 0, z)
    f.toit(hw + 0.3, hd + 0.6, 1.2, TOITS.chaume, hx, 2.0, hz, POUTRE)
    f.box(hw * 0.7, 0.42, 0.42, BOIS_F, hx, 0, hz)
    const t = f.cyl(0.2, 0.2, hw * 0.65, 0x7c5533, hx, 0, hz, 8); t.rotation.z = Math.PI / 2; t.position.y = 0.62
    for (const x of [-0.25, 0.25]) f.box(0.09, 1.8, 0.09, BOIS, hx + x, 0, hz)
    f.box(0.6, 0.09, 0.09, BOIS, hx, 1.75, hz); f.box(0.02, 1.15, 0.06, 0xb9bcc0, hx, 0.55, hz)
    f.plein(hx, hz, hw * 0.7, 0.5)
    // grumes, planches, sciure
    const yx = hx + hw / 2 + 0.6
    rondins(f, (yx + W / 2) / 2, -D / 2 + 0.9, 4, Math.max(1, Math.min(2.4, W / 2 - yx - 0.4)))
    rondins(f, (yx + W / 2) / 2, 0.6, 3, 2.0)
    planches(f, hx - hw / 4, D / 2 - 0.5, 6); planches(f, hx + hw / 4, D / 2 - 0.5, 4)
    f.boule(0.55, 0xd8c08a, hx + hw / 4, -0.05, hz + hd / 2 + 0.5).scale.set(1.3, 0.45, 1)
    charrette(f, W / 2 - 1.0, D / 2 - 0.7, Math.PI * 0.85, 0x7c5533)
    if (rnd(2) > 0.4) f.sapin(-W / 2 + 0.5, D / 2 - 0.5, 1.1)
  },
  /* — 1 × 2 : maisons étroites sur la rue, jardin ou atelier derrière — */
  medecin(f, _o, _r, lot) {
    // maison de pierre à étage, porche et enseigne à la croix sur la rue ; derrière, le jardin des simples
    const W = lot.w, D = lot.d, w = W - 0.25, d = Math.min(3.0, D * 0.5), z0 = D / 2 - 0.85 - d / 2
    const i = corps(f, { w, d, h1: 1.7, h2: 1.4, j: 0.15, mat: 'pierre', toit: TOITS.vert, hr: 1.8, z: z0, porte: w / 2 - 0.55, fen: [-w / 2 + 0.55], fen2: travees(w - 0.5, 0.8), chem: [-w / 2 + 0.5, -0.4] })
    for (const s of [-1, 1]) f.box(0.1, 1.5, 0.1, BOIS, w / 2 - 0.55 + s * 0.42, 0, i.zf + 0.7)
    f.piece(1.0, 0.05, 0.85, TOITS.vert, w / 2 - 0.55, i.y0 + 1.5, i.zf + 0.38).rotation.x = 0.3
    panneau(f, -w / 2 + 0.4, i.y0 + 1.5, i.zf, 0x2f6a4a, (x, y, z) => { f.piece(0.1, 0.26, 0.07, 0xffffff, x, y, z); f.piece(0.1, 0.07, 0.26, 0xffffff, x, y, z) })
    jardinSimples(f, -W / 2 + 0.15, -D / 2 + 0.15, W / 2 - 0.15, z0 - d / 2 - 0.2)
  },
  barbier(f, _o, _r, lot) {
    // étroite maison à pans de bois, perche rayée et bassins à l'enseigne, fauteuil devant la porte ;
    // derrière, la cour où sèche le linge et un appentis
    const W = lot.w, D = lot.d, w = W - 0.25, d = Math.min(2.8, D * 0.45), z0 = D / 2 - 0.9 - d / 2
    const i = corps(f, { w, d, h1: 1.6, h2: 1.4, j: 0.12, mat: 'enduit', toit: TOITS.bleu, hr: 2.0, z: z0, porte: 0.35, fen2: travees(w - 0.5, 0.8), chem: [-w / 2 + 0.5, -0.4] })
    for (let k = 0; k < 8; k++) f.cyl(0.07, 0.07, 0.2, k % 2 ? 0xffffff : 0xb3352b, -w / 2 + 0.3, 0.3 + k * 0.2, i.zf + 0.15, 8)
    f.boule(0.1, OR, -w / 2 + 0.3, 1.98, i.zf + 0.15)
    f.piece(0.05, 0.05, 0.6, FER, w / 2 - 0.3, i.y0 + 1.5, i.zf + 0.3)
    for (const z of [0.2, 0.45]) { const b = f.cyl(0.15, 0.08, 0.06, OR, w / 2 - 0.3, i.y0 + 1.2, i.zf + z, 10); b.rotation.x = Math.PI / 2; b.position.y = i.y0 + 1.2 }
    f.box(0.45, 0.06, 0.45, BOIS, -0.35, 0.4, i.zf + 0.55); f.box(0.45, 0.5, 0.06, BOIS, -0.35, 0.4, i.zf + 0.34)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.05, 0.4, 0.05, BOIS_F, -0.35 + sx * 0.19, 0, i.zf + 0.55 + sz * 0.19)
    const zc = (z0 - d / 2 - D / 2) / 2
    for (const x of [-W / 2 + 0.35, W / 2 - 0.35]) f.box(0.07, 1.5, 0.07, BOIS, x, 0, zc + 0.4)
    f.box(W - 0.7, 0.02, 0.02, 0xd8d0c0, 0, 1.45, zc + 0.4)
    for (let k = 0; k < 3; k++) f.box(0.35, 0.5, 0.02, [TOILE, 0xffffff, 0xd8e0e8][k], -W / 2 + 0.7 + k * (W - 1.4) / 2, 0.95, zc + 0.4)
    corps(f, { w: W - 0.6, d: 1.0, h1: 1.2, mat: 'bois', toit: TOITS.chaume, hr: 0.7, z: -D / 2 + 0.65, porte: null, socle: 0.15 })
  },
  ceinturier(f, _o, _r, lot) {
    // maison de bois à étage, boucle dorée à l'enseigne ; derrière, l'atelier : ceintures et harnais qui sèchent, établi
    const W = lot.w, D = lot.d, w = W - 0.25, d = Math.min(2.8, D * 0.45), z0 = D / 2 - 0.4 - d / 2
    const i = corps(f, { w, d, h1: 1.6, h2: 1.3, j: 0.15, mat: 'bois', haut: 'bois', toit: TOITS.chaume, hr: 1.7, z: z0, porte: 0.35, fen: [-0.45], fen2: travees(w - 0.5, 0.8) })
    panneau(f, -w / 2 + 0.35, i.y0 + 1.5, i.zf, 0x5a3a24, (x, y, z) => { const t = f.tore(0.1, 0.025, OR, x, y, z); t.rotation.y = Math.PI / 2 })
    const zc = (z0 - d / 2 - D / 2) / 2
    for (const x of [-W / 2 + 0.35, W / 2 - 0.35]) f.box(0.08, 1.5, 0.08, BOIS, x, 0, zc)
    f.box(W - 0.7, 0.06, 0.06, BOIS, 0, 1.45, zc)
    for (let k = 0; k < 7; k++) { const x = -W / 2 + 0.55 + k * (W - 1.1) / 6; f.box(0.07, 0.8 + (k % 3) * 0.12, 0.02, k % 2 ? CUIR : 0x5a3a24, x, 1.45 - 0.8 - (k % 3) * 0.12, zc + 0.02); f.box(0.1, 0.06, 0.03, OR, x, 0.6 - (k % 3) * 0.12, zc + 0.03) }
    f.box(0.9, 0.4, 0.45, BOIS_F, 0, 0, -D / 2 + 0.6); f.box(0.8, 0.05, 0.4, CUIR, 0, 0.4, -D / 2 + 0.6)
  },
  /* — 2 × 1 : boutiques tout en largeur sur la rue — */
  herboristerie(f, _o, _r, lot) {
    // boutique de bois tout en largeur, bouquets d'herbes qui sèchent sous l'avant-toit ; à côté, le jardin des simples
    const W = lot.w, D = lot.d, d = Math.min(2.2, D - 0.3), w = Math.min(W * 0.62, 4.6), x0 = -W / 2 + w / 2 + 0.1, z0 = -D / 2 + 0.15 + d / 2
    const i = corps(f, { w, d, h1: 1.8, mat: 'bois', toit: TOITS.vert, hr: 1.7, x: x0, z: z0, porte: w / 2 - 0.6, fen: travees(w - 1.6, 0.95).map(x => x - 0.4), chem: [-w / 2 + 0.6, -0.3] })
    for (let k = 0; k < Math.floor(w / 0.4); k++) {
      const x = x0 - w / 2 + 0.25 + k * 0.4
      f.box(0.01, 0.15, 0.01, 0x3a2a1a, x, i.yt - 0.2, i.zf + 0.3)
      f.cone(0.07, 0.22, k % 2 ? 0x6b8a3a : 0x8a9a4a, x, i.yt - 0.42, i.zf + 0.3, 5, 0).rotation.x = Math.PI
    }
    jardinSimples(f, x0 + w / 2 + 0.25, -D / 2 + 0.15, W / 2 - 0.1, D / 2 - 0.15, true)
  },
  parfumerie(f, _o, _r, lot) {
    // boutique à étage tout en largeur, tourelle d'angle à poivrière, jardinières fleuries ; flacons sur l'étal
    const W = lot.w, D = lot.d, d = Math.min(2.0, D - 0.5), w = W - 1.6, x0 = 0.7, z0 = -D / 2 + 0.15 + d / 2
    const i = corps(f, { w, d, h1: 1.7, h2: 1.4, j: 0.12, mat: 'enduit', haut: 'enduit', toit: TOITS.bleu, hr: 1.5, x: x0, z: z0, porte: w / 2 - 0.6, fen: travees(w - 1.6, 1.0).map(x => x - 0.4), fen2: travees(w - 0.6, 0.85) })
    const tx = x0 - w / 2 - 0.35, tz = z0 + 0.15
    f.cyl(0.55, 0.55, 3.8, MURS.enduit, tx, 0, tz, 10); f.plein(tx, tz, 1.1, 1.1)
    f.cone(0.68, 1.8, TOITS.bleu, tx, 3.8, tz, 10, 0); f.boule(0.08, OR, tx, 5.65, tz)
    for (const y of [1.0, 2.4]) f.fenetre(tx, y, tz + 0.55, 0.2, 0.45)
    for (const u of travees(w - 0.6, 0.85)) {
      f.box(0.45, 0.12, 0.16, BOIS, x0 + u, i.y1 + 0.27, i.zf2 + 0.08)
      for (let k = 0; k < 3; k++) f.boule(0.07, [0xd7769a, 0xb06ad0, 0xe8c25a][k], x0 + u - 0.14 + k * 0.14, i.y1 + 0.43, i.zf2 + 0.08)
    }
    f.box(1.4, 0.06, 0.35, BOIS, x0 - 0.7, i.y0 + 0.45, i.zf + 0.2)
    for (let k = 0; k < 5; k++) f.vase(x0 - 1.2 + k * 0.25, i.zf + 0.2, 0.7, [0x8a6ad0, 0xd7769a, 0x5aa07a, 0xe8c25a, 0x5a8ac0][k], i.y0 + 0.48)
  },
  chandelle(f, _o, _r, lot) {
    // fabrique à étage tout en largeur, grosse chandelle pour enseigne ; à côté, le séchoir et la cuve de cire
    const W = lot.w, D = lot.d, d = Math.min(2.0, D - 0.4), w = Math.min(W * 0.6, 4.2), x0 = -W / 2 + w / 2 + 0.1, z0 = -D / 2 + 0.15 + d / 2
    const i = corps(f, { w, d, h1: 1.6, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.chaume, hr: 1.7, x: x0, z: z0, porte: w / 2 - 0.55, fen: travees(w - 1.4, 0.95).map(x => x - 0.35), fen2: travees(w - 0.6, 0.85) })
    const xe = x0 - w / 2 + 0.4
    f.cyl(0.1, 0.1, 0.5, 0xf2ead4, xe, i.y0 + 1.5, i.zf + 0.15, 8); f.boule(0.06, matBraise, xe, i.y0 + 2.06, i.zf + 0.15).scale.y = 1.6
    f.box(0.3, 0.04, 0.3, FER, xe, i.y0 + 1.46, i.zf + 0.15)
    const sx0 = x0 + w / 2 + 0.4, sx1 = W / 2 - 0.3
    for (const x of [sx0, sx1]) f.box(0.08, 1.4, 0.08, BOIS, x, 0, -0.2)
    for (const y of [1.35, 0.95]) {
      f.box(sx1 - sx0, 0.05, 0.05, BOIS, (sx0 + sx1) / 2, y, -0.2)
      for (let x = sx0 + 0.15; x < sx1 - 0.1; x += 0.13) f.cyl(0.025, 0.03, 0.32, 0xf2ead4, x, y - 0.33, -0.2, 5)
    }
    f.cyl(0.3, 0.3, 0.5, FER, (sx0 + sx1) / 2, 0, D / 2 - 0.4, 10); f.cyl(0.27, 0.27, 0.02, 0xefe6c8, (sx0 + sx1) / 2, 0.5, D / 2 - 0.4, 10)
  },
  /* — 2 × 2 : une case entière — */
  entrepot(f, _o, _r, lot) {
    // grand entrepôt de bois sur presque tout le terrain : deux portes charretières, gerbière et poulie ;
    // devant, caisses, sacs et une charrette qu'on décharge
    const W = lot.w, D = lot.d, w = W - 0.4, d = Math.min(D - 2.0, 4.0), z0 = -D / 2 + 0.2 + d / 2
    const i = corps(f, { w, d, h1: 2.5, mat: 'bois', toit: TOITS.ardoise, hr: 1.8, z: z0, porte: null })
    for (const x of [-w / 4, w / 4]) {
      f.box(1.3, 1.8, 0.06, BOIS_F, x, i.y0, i.zf + 0.02)
      for (const s of [-1, 1]) f.piece(0.04, 2.15, 0.08, POUTRE, x, i.y0 + 0.9, i.zf + 0.06).rotation.z = s * 0.62
    }
    f.box(0.8, 0.9, 0.5, MURS.bois, 0, i.yt - 0.3, i.zf - 0.2)
    f.gable(0.8, 1.0, 0.45, TOITS.ardoise, 0, i.yt + 0.6, i.zf - 0.15, MURS.bois, Math.PI / 2)
    f.box(0.5, 0.6, 0.04, NOIR, 0, i.yt - 0.2, i.zf + 0.06)
    f.piece(0.12, 0.12, 1.0, POUTRE, 0, i.yt + 0.55, i.zf + 0.3)
    f.box(0.01, 1.0, 0.01, 0x3a2a1a, 0, i.yt - 0.45, i.zf + 0.75); f.caisse(0, i.zf + 0.75, i.yt - 0.85, 0.35)
    const zc = (i.zf + D / 2) / 2
    for (const [x, z] of [[0.5, -0.2], [0.85, 0], [0.55, 0.25]]) f.caisse(-W / 2 + x, zc + z)
    f.caisse(-W / 2 + 0.7, zc, 0.36, 0.3)
    for (const [x, z] of [[0, -0.3], [0.3, -0.15], [0.12, 0]]) sac(f, W / 2 - 0.9 + x, zc + z)
    charrette(f, 0.2, zc + 0.1, 0.1, 0xc9b48a, true)
  },
  grenier(f, _o, _r, lot) {
    // grenier à grain monté sur des dés de pierre (les rats n'y grimpent pas), escalier de bois, toit de chaume ;
    // sacs de grain et charrette de blé devant
    const W = lot.w, D = lot.d, w = W - 0.6, d = Math.min(D - 2.4, 3.4), z0 = -D / 2 + 0.3 + d / 2, y0 = 0.63, h = 2.0
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25, ...travees(w - 1.4, 1.3)]) for (const z of [-d / 2 + 0.25, d / 2 - 0.25]) {
      f.cyl(0.14, 0.18, 0.55, SOCLE, x, 0, z0 + z, 6); f.cyl(0.26, 0.26, 0.08, CHAINE, x, 0.55, z0 + z, 6)
    }
    f.box(w, h, d, MURS.bois, 0, y0, z0); f.planches(w, h, d, y0, 0, z0); f.plein(0, z0, w, d)
    f.toit(w + 0.5, d + 0.8, 2.0, TOITS.chaume, 0, y0 + h, z0, MURS.bois, w)
    f.box(0.7, 1.3, 0.06, BOIS_F, 0, y0, z0 + d / 2 + 0.02)
    for (let k = 0; k < 4; k++) f.box(0.7, 0.08, 0.28, BOIS, 0, k * 0.16, z0 + d / 2 + 0.25 + (3 - k) * 0.26)
    f.croisee(-w / 2 + 0.7, y0 + 1.0, z0 + d / 2 + 0.01, 0.34, 0.4); f.croisee(w / 2 - 0.7, y0 + 1.0, z0 + d / 2 + 0.01, 0.34, 0.4)
    const zc = (z0 + d / 2 + 1.1 + D / 2) / 2
    for (const [x, z] of [[0, 0], [0.3, 0.15], [0.15, 0.3], [-0.15, 0.25]]) sac(f, -W / 2 + 0.8 + x, zc + z - 0.2)
    charrette(f, W / 2 - 1.1, zc, Math.PI + 0.15, PAILLE)
  },
  ecuries(f, _o, _r, lot) {
    // longue écurie de bois au fond du terrain, une stalle par cheval ; devant, le paddock, l'abreuvoir et le foin
    const W = lot.w, D = lot.d, w = W - 0.4, d = Math.min(2.8, D * 0.45), z0 = -D / 2 + 0.2 + d / 2
    const i = corps(f, { w, d, h1: 1.6, mat: 'bois', toit: TOITS.chaume, hr: 1.5, z: z0, porte: null })
    const st = travees(w - 0.4, 0.95)
    for (const x of st) { f.box(0.6, 0.7, 0.05, BOIS_F, x, i.y0, i.zf + 0.02); f.box(0.6, 0.55, 0.04, NOIR, x, i.y0 + 0.75, i.zf + 0.01) }
    const zp0 = i.zf + 0.3, zp1 = D / 2 - 0.15
    cloture(f, -W / 2 + 0.15, zp0, W / 2 - 0.15, zp1, true)
    for (const [k, x] of st.slice(0, 3).entries()) animal(f, x * 0.8, (zp0 + zp1) / 2 + (k % 2 ? 0.3 : -0.3), -Math.PI / 2 + (k - 1) * 0.4, 'cheval', [0x6b4423, 0x3d2a1b, 0xa8a098][k])
    abreuvoir(f, -W / 2 + 1.0, zp1 - 0.5)
    botte(f, W / 2 - 0.6, zp0 + 0.4); botte(f, W / 2 - 0.6, zp0 + 0.8); botte(f, W / 2 - 0.6, zp0 + 0.6, 0.3, 0.2)
  },
  guilde(f, _o, _r, lot) {
    // haute maison de la guilde, pierre et pans de bois, lucarne à pignon, bannières des métiers sur la façade ; perron
    const W = lot.w, D = lot.d, w = W - 0.6, d = Math.min(D - 1.8, 3.6), z0 = -D / 2 + 0.3 + d / 2
    const i = corps(f, { w, d, h1: 1.9, h2: 1.7, j: 0.18, mat: 'pierre', haut: 'enduit', toit: TOITS.vert, hr: 2.4, z: z0, porte: 0, pw: 0.75, ph: 1.5, fen: travees(w - 0.8, 1.0, [0], 0.7), fen2: travees(w - 0.6, 0.85), chem: [-w / 2 + 0.6, -0.5] })
    const yl = i.yt, zl = i.zf2 - 0.4
    f.box(1.0, 0.9, 0.8, MURS.enduit, 0, yl, zl); f.gable(1.25, 0.95, 0.55, TOITS.vert, 0, yl + 0.9, zl + 0.05, MURS.enduit, Math.PI / 2); f.croisee(0, yl + 0.3, zl + 0.41, 0.36, 0.45)
    for (const [u, c] of [[-1, 0xb3352b], [1, 0x3f5f80]] as const) { f.box(0.34, 1.1, 0.04, c, u * (w / 2 - 0.5), i.y1 + 0.25, i.zf2 + 0.05); f.boule(0.08, OR, u * (w / 2 - 0.5), i.y1 + 1.42, i.zf2 + 0.05) }
    panneau(f, w / 2 - 1.2, i.y0 + 1.7, i.zf, 0x2e5a3c, (x, y, z) => { f.piece(0.1, 0.24, 0.05, OR, x, y, z).rotation.x = 0.7; f.piece(0.1, 0.24, 0.05, 0xb9bcc0, x, y, z).rotation.x = -0.7 })
    for (let k = 0; k < 3; k++) f.box(1.6 - k * 0.3, 0.1, 0.3, CHAINE, 0, k * 0.1, i.zf + 0.15 + (2 - k) * 0.3)
    f.caisse(-W / 2 + 0.5, D / 2 - 0.5); f.tonneau(-W / 2 + 0.95, D / 2 - 0.45); f.tonneau(W / 2 - 0.5, D / 2 - 0.5)
  },
  menuisier(f, _o, _r, lot) {
    // logis de bois et grand hangar ouvert où l'on rabote ; devant : planches, une chaise et un coffre finis
    const W = lot.w, D = lot.d, d = Math.min(D - 2.0, 3.4), z0 = -D / 2 + 0.2 + d / 2
    const lw = W * 0.5, lx = -W / 2 + lw / 2 + 0.1
    corps(f, { w: lw, d, h1: 1.8, h2: 1.2, j: 0.12, mat: 'bois', haut: 'bois', toit: TOITS.chaume, hr: 1.8, x: lx, z: z0, porte: lw / 2 - 0.55, fen: [-lw / 2 + 0.55], fen2: travees(lw - 0.5, 0.85), chem: [-lw / 2 + 0.5, -0.4] })
    const hw = W - lw - 0.35, hx = W / 2 - hw / 2 - 0.1
    hangar(f, hx, z0, hw, d, 1.9, TOITS.chaume)
    f.box(1.2, 0.08, 0.5, BOIS, hx, 0.75, z0); for (const s of [-1, 1]) f.box(0.08, 0.75, 0.45, BOIS_F, hx + s * 0.5, 0, z0)
    rondins(f, hx, z0 - d / 2 + 0.5, 2, Math.min(1.6, hw - 0.4))
    const zc = (z0 + d / 2 + D / 2) / 2
    planches(f, hx, zc, 6)
    f.box(0.35, 0.05, 0.35, BOIS, lx - 0.4, 0.4, zc); f.box(0.35, 0.45, 0.05, BOIS, lx - 0.4, 0.4, zc - 0.17)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.04, 0.4, 0.04, BOIS_F, lx - 0.4 + sx * 0.14, 0, zc + sz * 0.14)
    f.box(0.8, 0.45, 0.45, 0x8a6a48, lx + 0.6, 0, zc); f.box(0.82, 0.05, 0.47, FER, lx + 0.6, 0.38, zc)
  },
  teinturier(f, _o, _r, lot) {
    // atelier à étage au fond ; devant, les cuves de teinture et les séchoirs où pendent les étoffes de couleur
    const W = lot.w, D = lot.d, d = Math.min(D - 2.4, 3.0), z0 = -D / 2 + 0.2 + d / 2, w = W - 0.4
    corps(f, { w, d, h1: 1.8, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.bleu, hr: 1.6, z: z0, porte: -w / 2 + 0.7, fen: travees(w - 1.6, 1.0).map(x => x + 0.4), fen2: travees(w - 0.6, 0.85), chem: [w / 2 - 0.6, -0.4] })
    const zc = (z0 + d / 2 + D / 2) / 2, cuves = [0xa8322b, 0x2f4f8f, 0xd4a02a, 0x5f8a3a]
    for (let k = 0, x = -W / 2 + 0.6; x < -0.3; k++, x += 0.85) {
      f.cyl(0.33, 0.3, 0.55, BOIS_F, x, 0, zc, 10); f.cyl(0.36, 0.36, 0.04, FER, x, 0.4, zc, 10); f.cyl(0.29, 0.29, 0.02, cuves[k % 4], x, 0.53, zc, 10)
    }
    const rx0 = 0.1, rx1 = W / 2 - 0.25
    for (const [z, cs] of [[zc - 0.5, [0xa8322b, 0x2f4f8f, 0xd4a02a, 0x5f8a3a]], [zc + 0.45, [0x7a3a8a, 0xd06a2a, 0x2f6f6f]]] as const) {
      for (const x of [rx0, rx1]) f.box(0.1, 1.9, 0.1, BOIS, x, 0, z)
      f.box(rx1 - rx0, 0.07, 0.07, BOIS, (rx0 + rx1) / 2, 1.85, z)
      cs.forEach((c, k) => f.box(0.26, 0.95, 0.03, c, rx0 + 0.3 + k * (rx1 - rx0 - 0.6) / Math.max(1, cs.length - 1), 0.9, z))
    }
  },
  tissage(f, _o, _r, lot) {
    // longue maison des tisserands, étage à pans de bois et rangée de fenêtres ; métier à tisser sous l'auvent, balles de laine
    const W = lot.w, D = lot.d, w = W - 0.4, d = Math.min(D - 2.2, 3.2), z0 = -D / 2 + 0.2 + d / 2
    const i = corps(f, { w, d, h1: 1.8, h2: 1.5, j: 0.15, mat: 'bois', haut: 'enduit', toit: TOITS.chaume, hr: 1.9, z: z0, porte: -0.4, fen: travees(w - 0.8, 0.9, [-0.4], 0.6), fen2: travees(w - 0.6, 0.6), chem: [w / 2 - 0.6, -0.4] })
    for (let k = 0; k < 4; k++) f.tore(0.08, 0.04, [0xc04a3a, 0x3f5f80, 0xd4a02a, 0x5f8a3a][k], -1.0 + k * 0.2, i.y0 + 1.2, i.zf + 0.06)
    const xm = w / 4 + 0.3, zm = i.zf + 0.55
    auvent(f, xm, i.y0 + 1.65, i.zf, Math.min(w / 2 - 0.4, 2.4), 0.9, TOITS.chaume)
    f.box(0.9, 0.06, 0.6, BOIS, xm, 0.7, zm)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.06, 1.2, 0.06, BOIS_F, xm + sx * 0.42, 0, zm + sz * 0.27)
    f.box(0.84, 0.5, 0.02, 0xc04a3a, xm, 0.75, zm)
    for (const [x, z, y] of [[0.6, -0.6, 0], [1.05, -0.45, 0], [0.8, -0.5, 0.35]]) f.box(0.45, 0.35, 0.4, 0xf0ece0, -W / 2 + x, y, D / 2 + z)
  },
  marechal(f, _o, _r, lot) {
    // maréchal-ferrant : logis au fond ; devant, la forge ouverte sous son toit et le travail à ferrer où attend un cheval
    const W = lot.w, D = lot.d, lw = W - 0.4, ld = Math.min(2.2, D * 0.35), lz = -D / 2 + 0.2 + ld / 2
    corps(f, { w: lw, d: ld, h1: 1.6, h2: 1.1, j: 0.12, mat: 'pierre', haut: 'enduit', toit: TOITS.ardoise, hr: 1.4, z: lz, porte: lw / 2 - 0.6, fen: travees(lw - 1.6, 1.0).map(x => x - 0.4), fen2: travees(lw - 0.6, 0.85), chem: [-lw / 2 + 0.6, -0.3] })
    const fd = Math.min(2.4, D - ld - 1.0), fw = W * 0.45, fx = -W / 2 + fw / 2 + 0.2, fz = lz + ld / 2 + 0.5 + fd / 2
    hangar(f, fx, fz, fw, fd, 1.8, TOITS.ardoise)
    f.box(0.8, 0.7, 0.7, SOCLE, fx - fw / 4, 0, fz - fd / 2 + 0.45); f.box(0.6, 0.06, 0.5, matBraise, fx - fw / 4, 0.7, fz - fd / 2 + 0.45)
    f.cheminee(fx - fw / 4, 0.76, fz - fd / 2 + 0.3, 2.6); f.plein(fx - fw / 4, fz - fd / 2 + 0.45, 0.8, 0.7)
    f.box(0.3, 0.45, 0.3, BOIS_F, fx + 0.3, 0, fz); f.box(0.45, 0.14, 0.2, FER, fx + 0.3, 0.45, fz)
    f.smoke.push(new THREE.Vector3(fx - fw / 4, 0.8, fz - fd / 2 + 0.45))
    const tx = W / 4 + 0.3, tz = fz
    for (const [x, z] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) f.box(0.12, 1.4, 0.12, BOIS, tx + x, 0, tz + z)
    for (const z of [-0.4, 0.4]) { f.box(1.3, 0.1, 0.1, BOIS, tx, 1.3, tz + z); f.box(1.3, 0.08, 0.08, BOIS, tx, 0.7, tz + z) }
    animal(f, tx, tz, 0, 'cheval', 0xa8a098)
    for (let k = 0; k < 3; k++) { const t = f.tore(0.08, 0.025, FER, fx - fw / 2 + 0.25 + k * 0.05, 1.0 + k * 0.12, fz + fd / 2 - 0.05, Math.PI * 1.4); t.rotation.z = 2.4 }
  },
  tonnelier(f, _o, _r, lot) {
    // atelier de tonnellerie au fond, pyramides de tonneaux dans la cour, un tonneau en cours de cerclage
    const W = lot.w, D = lot.d, w = W - 0.4, d = Math.min(D - 2.4, 3.0), z0 = -D / 2 + 0.2 + d / 2
    corps(f, { w, d, h1: 1.8, mat: 'bois', toit: TOITS.chaume, hr: 1.7, z: z0, porte: 0, pw: 0.8, ph: 1.45, fen: travees(w - 0.8, 1.0, [0], 0.7), chem: [-w / 2 + 0.6, -0.3] })
    const zc = (z0 + d / 2 + D / 2) / 2
    for (const x of [-W / 2 + 0.55, W / 2 - 0.55]) for (const [z, y] of [[-0.45, 0], [0, 0], [0.45, 0], [-0.225, 0.38], [0.225, 0.38], [0, 0.76]]) f.tonneau(x, zc + z, y, true)
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; const dv = f.piece(0.06, 0.55, 0.03, 0xb08a5a, -0.3 + Math.cos(a) * 0.2, 0.28, zc + Math.sin(a) * 0.2); dv.rotation.set(Math.sin(a) * 0.15, -a, -Math.cos(a) * 0.15) }
    f.tore(0.22, 0.02, FER, -0.3, 0.1, zc).rotation.x = Math.PI / 2
    for (const x of [0.45, 0.7]) f.tore(0.2, 0.02, FER, x, 0.02, zc + 0.5).rotation.x = Math.PI / 2
    f.tonneau(0.6, zc - 0.4); f.tonneau(0.95, zc - 0.25)
  },
  brasseur(f, _o, _r, lot) {
    // brasserie à étage, lanterneau d'où s'échappe la vapeur ; cuves de brassage sous l'appentis, tonneaux et sacs de malt
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.2), z0 = -D / 2 + 0.2 + d / 2, bw = W * 0.62, bx = -W / 2 + bw / 2 + 0.1
    const i = corps(f, { w: bw, d, h1: 1.9, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.chaume, hr: 1.8, x: bx, z: z0, porte: bw / 2 - 0.6, fen: travees(bw - 1.6, 1.0).map(x => x - 0.4), fen2: travees(bw - 0.6, 0.85) })
    f.box(0.7, 0.4, 0.45, MURS.enduit, bx, i.yt + i.hr - 0.15, z0)
    f.gable(0.9, 0.75, 0.32, TOITS.chaume, bx, i.yt + i.hr + 0.25, z0)
    f.smoke.push(new THREE.Vector3(bx, i.yt + i.hr + 0.4, z0))
    const cw = W - bw - 0.3, cx = W / 2 - cw / 2 - 0.05
    appentis(f, cx, z0, cw, d, 2.3, 1.7, TOITS.chaume)
    for (const z of travees(d - 0.6, 1.1)) { f.cyl(0.42, 0.42, 1.2, BOIS_F, cx, 0, z0 + z, 10); for (const y of [0.25, 0.95]) f.cyl(0.44, 0.44, 0.06, FER, cx, y, z0 + z, 10) }
    panneau(f, bx - bw / 2 + 0.5, i.y0 + 1.6, i.zf, 0x3a5a2a, (x, y, z) => { const t = f.tore(0.11, 0.04, 0x6b9a3a, x, y, z); t.rotation.y = Math.PI / 2 })
    const zc = (i.zf + D / 2) / 2
    f.tonneau(-0.6, zc); f.tonneau(-0.2, zc + 0.15); f.tonneau(-0.4, zc - 0.35, 0, true)
    sac(f, W / 2 - 1.0, zc); sac(f, W / 2 - 0.7, zc + 0.15); sac(f, W / 2 - 0.85, zc + 0.1, 0.25)
  },
  tailleur(f, _o, _r, lot) {
    // chantier du tailleur de pierre : établi sous un grand appentis, maisonnette ; colonne et chapiteau en cours,
    // blocs en attente et charrette
    const W = lot.w, D = lot.d, d = Math.min(D - 2.4, 2.8), z0 = -D / 2 + 0.2 + d / 2, hw = W * 0.6, hx = -W / 2 + hw / 2 + 0.1
    hangar(f, hx, z0, hw, d, 1.8, TOITS.rouge)
    f.box(hw * 0.75, 0.6, 0.5, BOIS_F, hx, 0, z0 - 0.3); f.plein(hx, z0 - 0.3, hw * 0.75, 0.5)
    for (const [x, c] of [[-0.4, 0x9a9a9a], [0, BOIS], [0.4, 0x9a9a9a]] as const) f.box(0.05, 0.05, 0.3, c, hx + x, 0.62, z0 - 0.3)
    const mw = W - hw - 0.4
    corps(f, { w: mw, d, h1: 1.6, mat: 'pierre', toit: TOITS.rouge, hr: 1.3, x: W / 2 - mw / 2 - 0.1, z: z0, porte: 0, fen: [], chem: [0, -0.3] })
    const zc = (z0 + d / 2 + D / 2) / 2
    for (let k = 0; k < 3; k++) f.cyl(0.25, 0.25, 0.45, 0xd0cabd, -0.3, k * 0.45, zc - 0.2, 10)
    f.box(0.7, 0.25, 0.7, 0xd0cabd, -0.3, 1.35, zc - 0.2)
    f.box(0.7, 0.6, 0.6, 0xc4bfb4, 0.7, 0, zc); f.boule(0.3, 0xd0cabd, 0.7, 0.85, zc, 0)
    for (const [x, z] of [[0.5, -0.4], [1.1, 0.1], [0.6, 0.6]]) f.box(0.5, 0.35, 0.4, 0xc4bfb4, -W / 2 + x, 0, zc + z)
    charrette(f, W / 2 - 1.0, D / 2 - 0.5, 0.1, 0xc4bfb4)
  },
  verrerie(f, _o, _r, lot) {
    // atelier du verrier et, accolé, le four en ruche qui rougeoie ; étagères de verreries devant, bois pour le four
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.0), z0 = -D / 2 + 0.2 + d / 2, bw = W * 0.55, bx = -W / 2 + bw / 2 + 0.1
    corps(f, { w: bw, d, h1: 1.8, mat: 'enduit', toit: TOITS.bleu, hr: 1.6, x: bx, z: z0, porte: bw / 2 - 0.55, fen: [-bw / 2 + 0.6] })
    const fx = W / 2 - 1.3, fz = z0
    f.cyl(1.1, 1.15, 0.55, 0x8a4a32, fx, 0, fz, 10); f.dome(1.1, 0x9a5a3a, fx, 0.55, fz); f.plein(fx, fz, 2.2, 2.2)
    for (const a of [0.3, 1.3, 2.4]) f.arche(fx + Math.sin(a) * 1.13, 0.25, fz + Math.cos(a) * 1.13, 0.24, 0.13, 0.05, matBraise)
    f.cheminee(fx, 1.45, fz, 1.0)
    const zc = (z0 + d / 2 + D / 2) / 2
    f.box(2.2, 0.05, 0.35, BOIS, bx, 0.55, zc); f.box(2.2, 0.05, 0.35, BOIS, bx, 1.0, zc)
    for (const s of [-1, 1]) f.box(0.05, 1.05, 0.35, BOIS_F, bx + s * 1.08, 0, zc)
    for (let k = 0; k < 8; k++) for (const y of [0.6, 1.05]) f.vase(bx - 0.9 + k * 0.26, zc, 0.7, [0x5aa07a, 0x5a8ac0, 0x9ad0c0, 0x7a5ac0][(k + (y > 1 ? 1 : 0)) % 4], y)
    rondins(f, W / 2 - 1.2, D / 2 - 0.6, 2, 1.0)
  },
  poterie(f, _o, _r, lot) {
    // atelier du potier et four bouteille qui fume ; poteries qui sèchent sur des planches, tour de potier dehors
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.0), z0 = -D / 2 + 0.2 + d / 2, bw = W * 0.58, bx = -W / 2 + bw / 2 + 0.1
    corps(f, { w: bw, d, h1: 1.7, mat: 'enduit', toit: TOITS.rouge, hr: 1.5, x: bx, z: z0, porte: bw / 2 - 0.55, fen: [-bw / 2 + 0.6] })
    const kx = W / 2 - 1.1
    f.cyl(0.55, 1.0, 1.8, 0x9a5a3a, kx, 0, z0, 10); f.cyl(0.35, 0.55, 0.9, 0x9a5a3a, kx, 1.8, z0, 10); f.plein(kx, z0, 2.0, 2.0)
    f.arche(kx, 0, z0 + 0.95, 0.32, 0.25, 0.05, matBraise)
    f.smoke.push(new THREE.Vector3(kx, 2.8, z0))
    const zc = (z0 + d / 2 + D / 2) / 2
    for (const z of [zc - 0.35, zc + 0.35]) {
      f.box(2.4, 0.05, 0.25, BOIS, bx, 0.02, z)
      for (let k = 0; k < 7; k++) f.vase(bx - 1.0 + k * 0.33, z, 0.9 + (k % 2) * 0.3, [0xa8603a, 0xc07a4a, 0x8a4a2a][k % 3], 0.05)
    }
    f.cyl(0.25, 0.2, 0.5, BOIS_F, kx, 0, zc + 0.3, 8); f.cyl(0.2, 0.2, 0.04, 0xa8603a, kx, 0.5, zc + 0.3, 10); f.vase(kx, zc + 0.3, 0.8, 0xa8603a, 0.54)
  },
  boucher(f, _o, _r, lot) {
    // boucherie sur la rue : étal sous un auvent rouge où pendent les jambons, billot ; derrière, l'enclos des cochons
    const W = lot.w, D = lot.d, d = Math.min(D - 2.4, 3.0), w = W - 0.4, z0 = D / 2 - 1.3 - d / 2
    const i = corps(f, { w, d, h1: 1.7, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.rouge, hr: 1.6, z: z0, porte: w / 2 - 0.6, fen2: travees(w - 0.6, 0.85), chem: [-w / 2 + 0.6, -0.4] })
    const ex = -0.5, ew = w * 0.55
    f.box(ew, 0.6, 0.04, NOIR, ex, i.y0 + 0.5, i.zf + 0.02)
    f.box(ew + 0.1, 0.07, 0.45, 0xd8d2c4, ex, i.y0 + 0.45, i.zf + 0.22)
    auvent(f, ex, i.y0 + 1.55, i.zf, ew + 0.4, 0.75, 0xb3352b)
    f.box(ew, 0.04, 0.04, FER, ex, i.y0 + 1.25, i.zf + 0.5)
    for (let k = 0; k < Math.floor(ew / 0.3); k++) f.cone(0.1, 0.32, k % 2 ? 0x9a4a3a : 0xb0604a, ex - ew / 2 + 0.2 + k * 0.3, i.y0 + 0.9, i.zf + 0.5, 6, 0).rotation.x = Math.PI
    f.cyl(0.25, 0.28, 0.6, BOIS_F, w / 2 - 0.4, 0, D / 2 - 0.4, 8); f.box(0.2, 0.12, 0.03, 0xb9bcc0, w / 2 - 0.4, 0.62, D / 2 - 0.4)
    const zb = z0 - d / 2 - 0.2
    if (zb + D / 2 > 1.2) {
      cloture(f, -W / 2 + 0.2, -D / 2 + 0.2, W / 2 - 0.2, zb)
      for (let k = 0; k < 3; k++) animal(f, -W / 2 + 1.0 + k * 1.3, (zb - D / 2) / 2, k * 1.7, 'cochon')
    }
  },
  bains(f, _o, _r, lot) {
    // bains publics : bâtisse de pierre à toit en croupe sur presque tout le terrain, cheminées des étuves qui fument ;
    // devant, cuves d'eau chaude et linges qui sèchent
    const W = lot.w, D = lot.d, w = W - 0.4, d = Math.min(D - 2.0, 3.6), z0 = -D / 2 + 0.2 + d / 2
    const i = corps(f, { w, d, h1: 2.0, mat: 'pierre', toit: TOITS.bleu, hr: 1.5, forme: 'croupe', z: z0, porte: 0, pw: 0.75, ph: 1.45, fen: travees(w - 0.8, 1.1, [0], 0.7) })
    for (const x of [-w / 4, w / 4]) { f.box(0.35, 0.7, 0.35, SOCLE, x, i.yt + 0.55, z0); f.smoke.push(new THREE.Vector3(x, i.yt + 1.4, z0)) }
    const zc = (i.zf + D / 2) / 2
    for (const [x, z] of [[-W / 2 + 0.8, zc], [-W / 2 + 1.8, zc + 0.3]]) { f.cyl(0.42, 0.38, 0.45, BOIS_F, x, 0, z, 10); f.cyl(0.44, 0.44, 0.05, FER, x, 0.3, z, 10); f.cyl(0.38, 0.38, 0.02, matEau, x, 0.42, z, 10) }
    const rx0 = 0.6, rx1 = W / 2 - 0.3
    for (const x of [rx0, rx1]) f.box(0.06, 1.1, 0.06, BOIS, x, 0, zc)
    f.box(rx1 - rx0, 0.06, 0.06, BOIS, (rx0 + rx1) / 2, 1.05, zc)
    for (let x = rx0 + 0.25; x < rx1 - 0.1; x += 0.35) f.box(0.25, 0.5, 0.02, TOILE, x, 0.55, zc)
  },
  bibliotheque(f, _o, _r, lot) {
    // bibliothèque : longue salle de pierre aux hautes baies entre les contreforts, entrée et rosace sur le pignon
    // côté rue, tourelle d'escalier ; dessinée le long de x puis tournée
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, bw = Math.min(L - 1.4, 5.4), bd = Math.min(l - 1.2, 3.6), bx = L / 2 - 0.3 - bw / 2
      const i = corps(a, { w: bw, d: bd, h1: 2.6, h2: 1.2, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 2.3, x: bx, entree: 'x', porte: 0, pw: 0.75, ph: 1.55 })
      const r = a.cyl(0.4, 0.4, 0.06, matFenetre, i.xf + 0.03, i.yt + 0.7, 0, 12); r.rotation.z = Math.PI / 2; r.position.y = i.yt + 0.7
      for (const s of [-1, 1]) for (const x of travees(bw - 0.8, 0.85)) {
        a.fenetre(bx + x, i.y0 + 0.7, s * (bd / 2 + 0.01), 0.3, 1.6)
        a.cone(0.15, 0.3, 0x3a3226, bx + x, i.y0 + 2.3, s * (bd / 2 + 0.01), 3, Math.PI / 2)
      }
      for (const x of travees(bw, 0.85).map(x => x + 0.425).filter(x => x < bw / 2 - 0.2)) for (const s of [-1, 1]) a.box(0.22, 2.0, 0.26, MURS.pierre, bx + x, 0, s * (bd / 2 + 0.13))
      const tx = bx - bw / 2 + 0.3, tz = bd / 2 + 0.25
      a.cyl(0.5, 0.5, 5.0, MURS.pierre, tx, 0, tz, 10); a.plein(tx, tz, 1.0, 1.0)
      a.cone(0.6, 1.7, TOITS.ardoise, tx, 5.0, tz, 10, 0)
      for (const y of [1.0, 2.0, 3.0, 4.0]) a.meurtriere(tx + 0.26, y, tz + 0.43)
      const xb = bx - bw / 2
      if (xb + L / 2 > 1.4) { a.arbre((xb - L / 2) / 2, -0.4, 1.0, 0x5a8a4b); bancPierre(a, (xb - L / 2) / 2, 0.8, Math.PI / 2) }
    })
  },
  alchimiste(f, _o, _r, lot) {
    // atelier d'alchimiste : tour ronde un peu de travers, laboratoire accolé, chaudron fumant et fioles ;
    // jardin clos de plantes étranges
    const W = lot.w, D = lot.d, tx = -W / 2 + 1.4, tz = -D / 2 + 1.4
    f.cyl(1.2, 1.3, 0.4, SOCLE, tx, 0, tz, 10)
    f.cyl(1.05, 1.15, 4.4, MURS.enduit, tx, 0.4, tz, 10); f.plein(tx, tz, 2.4, 2.4)
    for (const y of [1.6, 3.0]) f.cyl(1.12 - y * 0.02, 1.12 - y * 0.02, 0.08, POUTRE, tx, y, tz, 10)
    const t = f.cone(1.4, 2.6, TOITS.vert, tx, 4.8, tz, 10, 0); t.rotation.z = 0.12
    f.boule(0.12, OR, tx + 0.25, 7.4, tz)
    f.porte(tx, tz + 1.14, 0.55, 1.2, 'z', 0.4)
    for (const [y, a] of [[2.0, 0.6], [3.4, -0.5]]) f.fenetre(tx + Math.sin(a) * 1.1, y, tz + Math.cos(a) * 1.1, 0.3, 0.5)
    const lw = W - 3.1, lx = W / 2 - lw / 2 - 0.1
    if (lw > 1.4) corps(f, { w: lw, d: 2.4, h1: 1.6, mat: 'enduit', toit: TOITS.vert, hr: 1.3, x: lx, z: tz, porte: 0, fen: [], chem: [lw / 2 - 0.4, -0.3] })
    const cz = D / 2 - 0.9
    f.cyl(0.35, 0.25, 0.4, NOIR, 0.6, 0.12, cz, 10); f.cyl(0.3, 0.3, 0.02, 0x5ad06a, 0.6, 0.5, cz, 10)
    for (const a of [0, 2.1, 4.2]) f.box(0.05, 0.15, 0.05, NOIR, 0.6 + Math.cos(a) * 0.25, 0, cz + Math.sin(a) * 0.25)
    f.box(0.5, 0.1, 0.4, matBraise, 0.6, 0, cz)
    f.smoke.push(new THREE.Vector3(0.6, 0.6, cz))
    for (const [x, c] of [[1.3, 0x5ad06a], [1.55, 0x8a5ad0], [1.8, 0xd05a8a]] as const) f.vase(x, cz + 0.35, 0.9, c)
    jardinSimples(f, -W / 2 + 0.15, tz + 1.6, -0.3, D / 2 - 0.15, true)
  },
  orfevrerie(f, _o, _r, lot) {
    // orfèvre : maison de pierre cossue à toit en croupe, vitrines grillées où brillent les bijoux, épi doré au faîte ;
    // dans la cour, le petit four à or et le coffre cerclé de fer
    const W = lot.w, D = lot.d, w = W - 0.5, d = Math.min(D - 2.0, 3.2), z0 = -D / 2 + 0.25 + d / 2
    const i = corps(f, { w, d, h1: 1.9, h2: 1.5, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 2.0, forme: 'croupe', z: z0, porte: w / 2 - 0.6, fen2: travees(w - 0.6, 0.9), chem: [-w / 2 + 0.6, -0.4] })
    for (const x of travees(w - 1.6, 1.2).map(x => x - 0.4)) {
      f.box(0.6, 0.6, 0.04, NOIR, x, i.y0 + 0.5, i.zf + 0.02)
      for (let k = 0; k < 5; k++) f.box(0.025, 0.6, 0.025, FER, x - 0.25 + k * 0.125, i.y0 + 0.5, i.zf + 0.06)
      for (let k = 0; k < 3; k++) f.boule(0.06, OR, x - 0.15 + k * 0.15, i.y0 + 0.62, i.zf + 0.0)
    }
    f.box(0.1, 0.4, 0.1, OR, 0, i.yt + i.hr, z0); f.boule(0.1, OR, 0, i.yt + i.hr + 0.45, z0)
    panneau(f, w / 2 - 1.3, i.y0 + 1.7, i.zf, NOIR, (x, y, z) => { const t = f.tore(0.1, 0.03, OR, x, y, z); t.rotation.y = Math.PI / 2; f.boule(0.05, 0x5ad0d0, x, y + 0.12, z) })
    const zc = (i.zf + D / 2) / 2
    f.box(0.7, 0.45, 0.45, BOIS_F, -W / 2 + 0.7, 0, zc); for (const s of [-1, 1]) f.box(0.72, 0.05, 0.05, FER, -W / 2 + 0.7, 0.14 + (s + 1) * 0.12, zc + 0.24)
    f.box(0.6, 0.6, 0.6, SOCLE, W / 2 - 0.7, 0, zc); f.box(0.4, 0.05, 0.4, matBraise, W / 2 - 0.7, 0.6, zc); f.cheminee(W / 2 - 0.7, 0.65, zc - 0.15, 1.2)
  },
  relais(f, _o, _r, lot) {
    // relais de poste : maison à étage, écurie en appentis où attend un cheval frais ; diligence et poteau indicateur
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.0), z0 = -D / 2 + 0.2 + d / 2, bw = W * 0.62, bx = -W / 2 + bw / 2 + 0.1
    const i = corps(f, { w: bw, d, h1: 1.8, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.ardoise, hr: 1.6, x: bx, z: z0, porte: 0.29, fen: travees(bw - 0.8, 0.9, [0.29], 0.6), fen2: travees(bw - 0.6, 0.85), chem: [-bw / 2 + 0.5, -0.4] })
    const ew = W - bw - 0.3, ex = W / 2 - ew / 2 - 0.05
    appentis(f, ex, z0, ew, d, 2.0, 1.5, TOITS.ardoise)
    animal(f, ex, z0 + 0.2, Math.PI / 2, 'cheval')
    const zc = (i.zf + D / 2) / 2
    charrette(f, bx, zc, 0, undefined, true)
    f.box(0.08, 1.8, 0.08, BOIS, W / 2 - 0.5, 0, D / 2 - 0.4)
    for (const [y, a] of [[1.55, 0.3], [1.3, -0.5]]) f.piece(0.6, 0.14, 0.04, 0xd8c8a0, W / 2 - 0.5 + Math.cos(a) * 0.25, y, D / 2 - 0.4 - Math.sin(a) * 0.25).rotation.y = a
    panneau(f, bx + bw / 2 - 0.5, i.y0 + 1.6, i.zf, 0x2f4f6f, (x, y, z) => { const c = f.cone(0.07, 0.3, OR, x, y - 0.15, z, 8, 0); c.rotation.x = Math.PI / 2; c.position.set(x, y, z) })
  },
  peage(f, _o, _r, lot) {
    // poste de péage : tour carrée crénelée, barrière rayée en travers de la route, guérite et coffre aux péages
    const W = lot.w, D = lot.d, zb = D / 2 - 1.0
    const r = f.box(W - 0.2, 0.04, 1.6, 0xbdb3a2, 0, 0, zb); r.castShadow = false
    const s = 1.6, h = 3.6, x = -W / 2 + s / 2 + 0.3, z = -D / 2 + s / 2 + 0.4
    f.box(s + 0.2, 0.4, s + 0.2, SOCLE, x, 0, z)
    f.box(s, h, s, MURS.pierre, x, 0, z); f.chainage(s, h - 0.4, s, 0.4, x, z); f.plein(x, z, s + 0.2, s + 0.2)
    f.box(s + 0.2, 0.3, s + 0.2, MURS.pierre, x, h, z); f.creneaux(s + 0.2, s + 0.2, h + 0.3, MURS.pierre, x, z)
    f.pyr(s - 0.3, 1.7, TOITS.rouge, x, h + 0.35, z)
    f.porte(x, z + s / 2 + 0.01, 0.55, 1.15); f.croisee(x + s / 2 + 0.01, 1.8, z, 0.3, 0.45, 'x')
    f.box(0.2, 1.0, 0.2, BOIS_F, -W / 2 + 0.5, 0, zb)
    const n = Math.max(3, Math.floor((W - 1.4) / 0.4))
    for (let k = 0; k < n; k++) f.piece(0.4, 0.08, 0.08, k % 2 ? 0xffffff : 0xb3352b, -W / 2 + 0.8 + k * 0.4, 0.95, zb)
    f.box(0.12, 0.85, 0.12, BOIS_F, -W / 2 + 0.8 + n * 0.4, 0, zb)
    f.box(0.8, 1.4, 0.7, MURS.bois, W / 2 - 0.8, 0, z); f.gable(1.0, 0.9, 0.45, TOITS.rouge, W / 2 - 0.8, 1.4, z, MURS.bois); f.fenetre(W / 2 - 0.8, 0.75, z + 0.36, 0.35, 0.35)
    f.plein(W / 2 - 0.8, z, 0.8, 0.7)
    f.box(0.4, 0.3, 0.3, BOIS_F, 0.4, 0, z + 0.3); f.box(0.42, 0.05, 0.05, FER, 0.4, 0.2, z + 0.46)
    drapeauMat(f, x + s / 2 + 0.4, z + s / 2 + 0.2, 2.4, TOITS.rouge)
  },
  antenne(f, _o, _r, lot) {
    // antenne diplomatique : manoir de pierre à toit en croupe, blason et bannières ; jardin d'apparat devant
    const W = lot.w, D = lot.d, w = W - 0.6, d = Math.min(D - 2.4, 3.2), z0 = -D / 2 + 0.2 + d / 2
    const i = corps(f, { w, d, h1: 1.8, h2: 1.4, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.bleu, hr: 1.6, forme: 'croupe', z: z0, porte: 0, pw: 0.65, ph: 1.4, fen: travees(w - 0.8, 1.0, [0], 0.7), fen2: travees(w - 0.6, 0.9) })
    f.box(0.5, 0.6, 0.05, 0x3f5f80, 0, i.y1 - 0.1, i.zf + 0.03); f.piece(0.5, 0.08, 0.06, OR, 0, i.y1 + 0.25, i.zf + 0.05)
    f.cone(0.25, 0.25, 0x3f5f80, 0, i.y1 - 0.35, i.zf + 0.03, 4, Math.PI / 4).rotation.x = Math.PI
    for (const [s, c] of [[-1, 0x7a3a8a], [1, 0x2f6f4f]] as const) { f.piece(0.04, 0.04, 0.9, BOIS_F, s * 0.75, i.y0 + 1.6, i.zf + 0.45).rotation.x = -0.5; f.box(0.6, 0.45, 0.02, c, s * 0.75, i.y0 + 1.25, i.zf + 0.8) }
    const zc = (i.zf + D / 2) / 2
    for (const s of [-1, 1]) {
      f.box(W / 2 - 1.0, 0.35, 0.3, 0x2f5a40, s * (W / 4 + 0.25), 0, D / 2 - 0.35)
      for (const x of [0.9, W / 2 - 0.6]) { f.cyl(0.04, 0.04, 0.5, BOIS_F, s * x, 0, zc, 5); f.boule(0.25, 0x2f5a40, s * x, 0.7, zc, 1) }
    }
  },
  sanctuaire(f, _o, rnd, lot) {
    // sanctuaire druidique : cercle de pierres levées sur tout le terrain autour d'un grand arbre sacré et d'un autel
    const R = Math.min(lot.w, lot.d) / 2 - 0.4, n = 9
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; const p = f.box(0.4, 1.4 + rnd(k) * 0.6, 0.32, MURS.sombre, Math.cos(a) * R, 0, Math.sin(a) * R); p.rotation.y = -a; f.plein(Math.cos(a) * R, Math.sin(a) * R, 0.4, 0.4) }
    f.cyl(0.25, 0.4, 1.8, 0x5a3d26, 0, 0, -0.4, 7); f.plein(0, -0.4, 0.8, 0.8)
    f.boule(1.3, 0x3f6e3a, 0, 2.4, -0.4, 1); f.boule(0.9, 0x4d7d45, 0.7, 2.0, 0.1, 0)
    f.box(1.0, 0.45, 0.6, MURS.pierre, 0, 0, 0.9); f.box(1.1, 0.08, 0.7, CHAINE, 0, 0.45, 0.9)
    for (const x of [-0.3, 0.3]) f.boule(0.06, 0x7dff9a, x, 0.58, 0.9)
  },
  moulin(f, o, _r, lot) {
    // moulin-tour : tour de pierre enduite, toit conique et grandes ailes ; grange à grain, sacs de farine, charrette
    const W = lot.w, D = lot.d, tx = -W / 2 + 1.7, tz = -0.3
    f.cyl(1.35, 1.45, 0.45, SOCLE, tx, 0, tz, 10)
    f.cyl(1.0, 1.35, 4.4, MURS[o.mat ?? 'enduit'], tx, 0.35, tz, 10); f.plein(tx, tz, 2.7, 2.7)
    for (const y of [1.6, 3.1]) f.cyl(1.3 - (y - 0.35) * 0.08, 1.32 - (y - 0.35) * 0.08, 0.08, POUTRE, tx, y, tz, 10)
    f.cone(1.3, 1.9, TOITS.chaume, tx, 4.75, tz, 10, 0)
    f.porte(tx, tz + 1.33, 0.6, 1.25, 'z', 0.35); f.croisee(tx, 2.6, tz + 1.17, 0.32, 0.45)
    ailes(f, tx, 4.3, tz + 1.3, 2.6)
    const gw = W - 3.8, gx = W / 2 - gw / 2 - 0.1
    if (gw > 1.2) corps(f, { w: gw, d: 2.4, h1: 1.6, mat: 'bois', toit: TOITS.chaume, hr: 1.3, x: gx, z: -D / 2 + 1.4, porte: 0, fen: [] })
    for (const [x, z] of [[0, 0], [0.3, 0.15], [0.15, 0.3], [0.5, -0.1]]) sac(f, gx - 0.4 + x, D / 2 - 0.8 + z)
    charrette(f, gx + 0.3, D / 2 - 0.5, Math.PI + 0.2, 0xe8e2d6)
  },
  /* — Camps de la lisière (dehors, une case) — */
  bucherons(f, _o, _r, lot) {
    // camp de bûcherons : cabane et tente, grumes empilées, billot à fendre et bois de chauffage, feu de camp
    const W = lot.w, D = lot.d
    corps(f, { w: 2.6, d: 2.0, h1: 1.6, mat: 'bois', toit: TOITS.chaume, hr: 1.2, x: -W / 2 + 1.5, z: -D / 2 + 1.2, porte: 0.3, fen: [-0.6], chem: [-0.8, -0.3] })
    tente(f, W / 2 - 1.2, -D / 2 + 1.2, 0.9, 1.6, 0xcdb88d, 0x9a8a6a)
    rondins(f, W / 2 - 1.5, 0.5, 4, Math.min(2.4, W / 2))
    rondins(f, -W / 2 + 1.4, D / 2 - 1.0, 3, 1.6)
    f.cyl(0.3, 0.33, 0.45, 0x7c5533, 0.3, 0, D / 2 - 1.3, 8); f.piece(0.05, 0.6, 0.05, BOIS, 0.3, 0.7, D / 2 - 1.3).rotation.z = 0.5
    for (let k = 0; k < 6; k++) f.box(0.12, 0.12, 0.45, 0xa07a4a, 0.9 + (k % 3) * 0.14, Math.floor(k / 3) * 0.12, D / 2 - 1.0)
    f.cyl(0.35, 0.4, 0.15, 0x6e695e, -0.3, 0, -0.2, 7); f.box(0.3, 0.06, 0.3, matBraise, -0.3, 0.12, -0.2); f.smoke.push(new THREE.Vector3(-0.3, 0.3, -0.2))
    for (const [x, z, s] of [[-W / 2 + 0.5, 0.4, 1.1], [W / 2 - 0.5, D / 2 - 0.5, 0.9], [-0.7, -D / 2 + 0.5, 1.0]] as const) f.sapin(x, z, s)
  },
  chasseurs(f, _o, _r, lot) {
    // cabane des chasseurs et rôdeurs, bois de cerf au-dessus de la porte ; séchoirs à peaux, râtelier d'arcs, feu
    const W = lot.w, D = lot.d, cx = -W / 2 + 1.7, cz = -D / 2 + 1.4
    f.box(2.8, 1.7, 2.0, MURS.bois, cx, 0, cz); f.planches(2.8, 1.7, 2.0, 0, cx, cz); f.plein(cx, cz, 2.8, 2.0)
    f.gable(3.2, 2.5, 1.1, TOITS.chaume, cx, 1.7, cz, MURS.bois)
    f.porte(cx + 0.4, cz + 1.01, 0.55, 1.15); f.fenetre(cx - 0.7, 0.8, cz + 1.0, 0.4, 0.4)
    for (const s of [-1, 1]) { f.piece(0.04, 0.35, 0.04, 0xe0d2b0, cx + 0.4 + s * 0.12, 1.55, cz + 1.05).rotation.z = s * 0.5; f.piece(0.03, 0.18, 0.03, 0xe0d2b0, cx + 0.4 + s * 0.22, 1.72, cz + 1.05).rotation.z = -s * 0.2 }
    const sx = W / 2 - 1.4
    for (const z of [-0.6, 0.6]) {
      for (const x of [sx - 0.6, sx + 0.6]) f.box(0.07, 1.3, 0.07, BOIS, x, 0, z)
      f.box(1.3, 0.05, 0.05, BOIS, sx, 1.25, z)
      for (let k = 0; k < 3; k++) f.box(0.3, 0.5, 0.02, [0x8a6a48, 0x6b4a2e, 0xa08060][k], sx - 0.4 + k * 0.4, 0.7, z)
    }
    rateliers(f, -W / 2 + 1.0, D / 2 - 0.6, 4)
    f.cyl(0.35, 0.4, 0.15, 0x6e695e, 0.2, 0, D / 2 - 1.2, 7); f.box(0.3, 0.06, 0.3, matBraise, 0.2, 0.12, D / 2 - 1.2); f.smoke.push(new THREE.Vector3(0.2, 0.3, D / 2 - 1.2))
    f.sapin(W / 2 - 0.6, D / 2 - 0.6, 1.1); f.sapin(-W / 2 + 0.5, 0.4, 0.9)
  },
  trappeurs(f, _o, _r, lot) {
    // cabane en rondins au toit de mottes ; canoë, cadres à fourrures, pièges ; sapins autour
    const W = lot.w, D = lot.d, Wc = 2.8, Dc = 2.0, x0 = -W / 2 + 1.7, z0 = -D / 2 + 1.4
    for (let k = 0; k < 8; k++) {
      const y = 0.11 + k * 0.2
      for (const s of [-1, 1]) {
        const a = f.cyl(0.11, 0.11, Wc + 0.3, 0x7c5533, x0, 0, z0 + s * Dc / 2, 7); a.rotation.z = Math.PI / 2; a.position.y = y
        const b = f.cyl(0.11, 0.11, Dc + 0.3, 0x6b4a2e, x0 + s * Wc / 2, 0, z0, 7); b.rotation.x = Math.PI / 2; b.position.y = y + 0.1
      }
    }
    f.box(Wc, 1.6, Dc, BOIS_F, x0, 0, z0); f.plein(x0, z0, Wc + 0.3, Dc + 0.3)
    f.gable(Wc + 0.6, Dc + 0.6, 0.9, 0x5f7d48, x0, 1.65, z0, 0x6b4a2e)
    f.box(0.55, 1.05, 0.06, NOIR, x0 + 0.4, 0, z0 + Dc / 2 + 0.12)
    f.cheminee(x0 - 0.9, 1.6, z0 - 0.2, 1.0)
    f.sous(W / 2 - 1.5, 0, D / 2 - 1.0, 0.4, a => { const c = a.cyl(0.2, 0.2, 2.4, 0xb0703a, 0, 0, 0, 8); c.rotation.z = Math.PI / 2; c.position.y = 0.17; c.scale.set(1, 1, 0.5) })
    for (const [x, z] of [[W / 2 - 1.2, -0.6], [W / 2 - 0.6, 0.3]]) { const t = f.tore(0.35, 0.03, BOIS, x, 0.45, z); t.rotation.y = 1.2; const p = f.cyl(0.3, 0.3, 0.02, 0x8a6a48, x, 0.45, z, 10); p.rotation.set(Math.PI / 2, 0, -1.2 + Math.PI / 2); p.position.y = 0.45 }
    for (const [x, z] of [[-W / 2 + 0.8, D / 2 - 0.6], [0.2, D / 2 - 0.4]]) { f.box(0.3, 0.05, 0.2, FER, x, 0, z); f.tore(0.12, 0.015, FER, x, 0.05, z).rotation.x = Math.PI / 2 }
    f.sapin(-W / 2 + 0.6, 0.6, 1.0); f.sapin(W / 2 - 0.6, -D / 2 + 0.6, 1.2)
  },
  /* — Plus d'une case — */
  maconnerie(f, _o, _r, lot) {
    // chantier du maçon : maison de pierre, grue à roue, pan de mur d'essai sous son échafaudage ;
    // piles de moellons et de pierres taillées, auge à mortier, brouette
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.0), z0 = -D / 2 + 0.2 + d / 2, lw = Math.min(W * 0.42, 4.0), lx = -W / 2 + lw / 2 + 0.1
    corps(f, { w: lw, d, h1: 1.7, h2: 1.2, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.rouge, hr: 1.5, x: lx, z: z0, porte: lw / 2 - 0.6, fen: [-lw / 2 + 0.6], fen2: travees(lw - 0.6, 0.9), chem: [-lw / 2 + 0.5, -0.4] })
    grue(f, W / 2 - 1.4, z0, -0.3)
    const mx = lx + lw / 2 + 1.5
    f.box(2.2, 1.6, 0.4, MURS.pierre, mx, 0, z0 - 0.4); f.plein(mx, z0 - 0.4, 2.2, 0.4)
    for (const x of [mx - 1.05, mx + 1.05]) f.box(0.07, 2.2, 0.07, BOIS, x, 0, z0 + 0.1)
    for (const y of [0.9, 1.8]) f.box(2.2, 0.06, 0.35, BOIS, mx, y, z0 + 0.1)
    const zc = (z0 + d / 2 + D / 2) / 2
    for (const [x, z, y] of [[-0.6, 0, 0], [-0.05, 0, 0], [-0.33, 0, 0.4], [-0.6, 0.55, 0], [0.5, 0.6, 0]]) f.box(0.5, 0.4, 0.4, 0xc4bfb4, lx + x, y, zc + z - 0.3)
    f.box(0.8, 0.25, 0.45, BOIS_F, mx, 0, zc); f.box(0.7, 0.03, 0.35, 0xd8d4c8, mx, 0.24, zc)
    moellons(f, W / 2 - 0.8, D / 2 - 0.6)
    brouette(f, mx + 1.3, zc + 0.2, 0.5)
  },
  cordonnier(f, _o, _r, lot) {
    // cordonnier : échoppe à étage sur la rue, souliers en vitrine ; au fond, l'atelier, et entre les deux la cour
    // où sèchent les cuirs
    const W = lot.w, D = lot.d, w = W - 0.4, d = 3.2, z0 = D / 2 - 0.6 - d / 2
    const i = corps(f, { w, d, h1: 1.7, h2: 1.3, j: 0.15, mat: 'enduit', toit: TOITS.rouge, hr: 1.6, z: z0, porte: w / 2 - 0.6, fen2: travees(w - 0.6, 0.85), chem: [-w / 2 + 0.6, -0.4] })
    const vx = -0.5, vw = w * 0.5
    f.box(vw, 0.65, 0.04, NOIR, vx, i.y0 + 0.45, i.zf + 0.02); f.box(vw + 0.06, 0.06, 0.4, BOIS, vx, i.y0 + 0.4, i.zf + 0.2)
    for (let k = 0; k < Math.floor(vw / 0.3); k++) for (const s of [-1, 1]) { const x = vx - vw / 2 + 0.2 + k * 0.3 + s * 0.05; f.box(0.08, 0.1, 0.16, CUIR, x, i.y0 + 0.46, i.zf + 0.22); f.box(0.08, 0.12, 0.06, CUIR, x, i.y0 + 0.5, i.zf + 0.16) }
    panneau(f, -w / 2 + 0.4, i.y0 + 1.6, i.zf, 0xe0d2b0, (x, y, z) => { f.piece(0.1, 0.24, 0.1, NOIR, x, y + 0.04, z - 0.05); f.piece(0.1, 0.08, 0.2, NOIR, x, y - 0.1, z) })
    const zb = -D / 2 + 1.2
    corps(f, { w: W - 0.6, d: 2.0, h1: 1.5, mat: 'bois', toit: TOITS.chaume, hr: 1.1, z: zb, porte: 0, fen: [-1.2, 1.2] })
    const zc = (zb + 1.0 + z0 - d / 2) / 2
    for (const x of [-W / 2 + 0.5, W / 2 - 0.5]) f.box(0.08, 1.5, 0.08, BOIS, x, 0, zc)
    f.box(W - 1.0, 0.06, 0.06, BOIS, 0, 1.45, zc)
    for (let k = 0; k < 5; k++) f.box(0.5, 0.7, 0.02, [CUIR, 0x5a3a24, 0xa07a4a][k % 3], -W / 2 + 0.9 + k * (W - 1.8) / 4, 0.75, zc)
    f.box(0.3, 0.4, 0.3, BOIS_F, W / 2 - 0.8, 0, zc + 0.7); f.box(0.06, 0.25, 0.06, FER, W / 2 - 0.8, 0.4, zc + 0.7)
  },
  boulangerie(f, _o, _r, lot) {
    // boulangerie : maison à étage sur la rue, étal de pains sous l'auvent ; dans la cour, le grand four en dôme,
    // le bois pour le chauffer et les sacs de farine
    const W = lot.w, D = lot.d, w = W - 0.4, d = 3.2, z0 = D / 2 - 0.9 - d / 2
    const i = corps(f, { w, d, h1: 1.7, h2: 1.3, j: 0.12, mat: 'enduit', toit: TOITS.rouge, hr: 1.6, z: z0, porte: w / 2 - 0.6, fen2: travees(w - 0.6, 0.85), chem: [-w / 2 + 0.6, -0.4] })
    const ex = -0.5, ew = w * 0.55
    f.box(ew, 0.06, 0.45, BOIS, ex, i.y0 + 0.45, i.zf + 0.3)
    for (const x of [ex - ew / 2, ex + ew / 2]) f.box(0.06, 0.75, 0.06, BOIS_F, x, 0, i.zf + 0.45)
    for (let k = 0; k < Math.floor(ew / 0.22); k++) f.boule(0.1, 0xc08a4a, ex - ew / 2 + 0.15 + k * 0.22, i.y0 + 0.55, i.zf + 0.3).scale.set(1.4, 0.7, 1)
    auvent(f, ex, i.y0 + 1.5, i.zf, ew + 0.3, 0.7, 0xc08a4a)
    panneau(f, -w / 2 + 0.4, i.y0 + 1.5, i.zf, 0x7a4a2a, (x, y, z) => { const t = f.tore(0.09, 0.03, 0xc08a4a, x, y, z); t.rotation.y = Math.PI / 2 })
    const fz = -D / 2 + 1.5
    f.box(2.0, 0.5, 2.0, SOCLE, -0.6, 0, fz); f.dome(0.95, 0xb7a58a, -0.6, 0.5, fz); f.plein(-0.6, fz, 2.0, 2.0)
    f.arche(-0.6, 0.55, fz + 0.97, 0.36, 0.14, 0.05, matBraise)
    f.cheminee(-0.6, 1.2, fz - 0.6, 1.0)
    f.smoke.push(new THREE.Vector3(-0.6, 0.8, fz + 1.0))
    rondins(f, W / 2 - 1.0, fz, 3, 1.2)
    for (const [x, z] of [[0, 0], [0.3, 0.12], [0.15, 0.28]]) sac(f, W / 2 - 1.1 + x, fz + 1.4 + z)
  },
  forge_maitre(f, _o, _r, lot) {
    // forge de maître : longue halle de pierre sombre aux deux cheminées, entrée sur le pignon côté rue ;
    // le long de la halle, le bief et la roue du martinet ; au fond, charbon, barres de fer et enclume
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, bw = Math.min(L - 4.0, 9), bd = Math.min(l - 2.2, 3.2), bx = L / 2 - 0.3 - bw / 2, bz = -l / 2 + 0.2 + bd / 2
      const i = corps(a, { w: bw, d: bd, h1: 2.2, mat: 'sombre', toit: TOITS.rouge, hr: 1.8, x: bx, z: bz, entree: 'x', porte: 0, pw: 0.9, ph: 1.6, fen: [] })
      for (const x of [bx - bw / 4, bx + bw / 4]) a.cheminee(x, i.yt + 0.05, bz - 0.5, 2.4)
      for (const x of travees(bw - 1.0, 1.4)) a.fenetre(bx + x, i.y0 + 0.8, bz + bd / 2 + 0.01, 0.4, 0.6)
      for (const x of [bx - bw / 4, bx + bw / 4]) a.smoke.push(new THREE.Vector3(x, i.yt + 2.5, bz - 0.5))
      const zr = bz + bd / 2 + 0.85
      a.box(bw, 0.06, 0.6, matEau, bx, 0.02, zr); for (const s of [-1, 1]) a.box(bw, 0.25, 0.08, SOCLE, bx, 0, zr + s * 0.34)
      roue(a, bx - bw / 4, 0.85, zr, 0.75, 0.38)
      const yx = (bx - bw / 2 - L / 2) / 2
      a.dome(0.8, 0x2e2a26, yx, 0, -0.6, 8)
      for (let k = 0; k < 5; k++) a.box(1.4, 0.06, 0.06, FER, yx, 0.05 + (k % 2) * 0.06, 0.5 + k * 0.1)
      a.box(0.32, 0.5, 0.32, BOIS_F, yx + 1.0, 0, 0.9); a.box(0.5, 0.15, 0.22, FER, yx + 1.0, 0.5, 0.9)
      rateliers(a, yx, -l / 2 + 0.6, 4)
    })
  },
  moulin_eau(f, _o, _r, lot) {
    // moulin à eau : maison du meunier en pierre, bief le long de la maison et grande roue à aubes ;
    // sacs de farine et charrette au fond ; dessiné le long de x puis tourné
    f.sous(0, 0, 0, -Math.PI / 2, a => {
      const L = lot.d, l = lot.w, bw = Math.min(L - 3.0, 7), bd = Math.min(l - 2.4, 3.2), bx = L / 2 - 0.4 - bw / 2, bz = -l / 2 + 0.2 + bd / 2
      const i = corps(a, { w: bw, d: bd, h1: 2.0, h2: 1.2, j: 0, mat: 'pierre', haut: 'enduit', toit: TOITS.rouge, hr: 1.7, x: bx, z: bz, entree: 'x', porte: 0, fen: [-0.9, 0.9], chem: [-bw / 2 + 0.6, -0.4] })
      for (const x of travees(bw - 1.0, 1.2)) a.croisee(bx + x, i.y1 + 0.4, bz + bd / 2 + 0.01, 0.34, 0.5)
      const zr = bz + bd / 2 + 1.0
      a.box(L - 0.4, 0.06, 0.9, 0x4a3d2c, 0, 0, zr); a.box(L - 0.4, 0.04, 0.8, matEau, 0, 0.04, zr)
      for (const s of [-1, 1]) a.box(L - 0.4, 0.3, 0.12, SOCLE, 0, 0, zr + s * 0.48)
      roue(a, bx - bw / 4, 1.05, zr, 1.0, 0.55)
      a.box(0.2, 0.2, 0.5, BOIS_F, bx - bw / 4, 1.0, zr - 0.6)
      const yx = (bx - bw / 2 - L / 2) / 2
      for (const [x, z] of [[0, 0], [0.3, 0.12], [0.15, 0.28], [0.5, -0.1]]) sac(a, yx + x, bz + z)
      charrette(a, yx, bz - 0.9, Math.PI / 2, 0xe8e2d6)
    })
  },
  tannerie(f, _o, _r, lot) {
    // tannerie : bâtiment de bois, peaux tendues sur des cadres devant ; à côté, les fosses de tannage en rangées
    const W = lot.w, D = lot.d, d = Math.min(D - 2.6, 3.0), z0 = -D / 2 + 0.2 + d / 2, bw = Math.min(W * 0.45, 6), bx = -W / 2 + bw / 2 + 0.2
    corps(f, { w: bw, d, h1: 1.9, mat: 'bois', toit: TOITS.chaume, hr: 1.7, x: bx, z: z0, porte: bw / 2 - 0.7, fen: travees(bw - 1.6, 1.0).map(x => x - 0.4), chem: [-bw / 2 + 0.6, -0.4] })
    const fx0 = bx + bw / 2 + 0.6, fx1 = W / 2 - 0.4, cs = [0x6a4a2a, 0x8a7a3a, 0x5a5048]
    let k = 0
    for (let z = -D / 2 + 0.6; z < D / 2 - 0.4; z += 0.66) for (let x = fx0 + 0.3; x < fx1 - 0.2; x += 0.66, k++) { f.box(0.58, 0.14, 0.58, SOCLE, x, 0, z); f.box(0.44, 0.02, 0.44, cs[k % 3], x, 0.14, z) }
    const zp = (z0 + d / 2 + D / 2) / 2
    for (const x of travees(bw - 0.6, 1.2)) {
      for (const s of [-1, 1]) f.box(0.07, 1.2, 0.07, BOIS, bx + x + s * 0.4, 0, zp)
      f.box(0.85, 0.05, 0.05, BOIS, bx + x, 1.15, zp); f.box(0.85, 0.05, 0.05, BOIS, bx + x, 0.2, zp)
      f.box(0.65, 0.8, 0.02, 0xc8a070, bx + x, 0.3, zp)
    }
  },
  armurerie(f, _o, _r, lot) {
    // armurerie : bâtisse de pierre à terrasse crénelée, boucliers peints sur la façade ; armures sur mannequins
    // et râtelier d'armes devant ; à côté, la forge de l'armurier sous son toit
    const W = lot.w, D = lot.d, d = Math.min(D - 2.0, 3.4), z0 = -D / 2 + 0.2 + d / 2, bw = Math.min(W * 0.62, 8), bx = -W / 2 + bw / 2 + 0.2
    const i = corps(f, { w: bw, d, h1: 2.0, h2: 1.3, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 1.3, forme: 'plat', x: bx, z: z0, porte: 0, pw: 0.75, ph: 1.5, fen: travees(bw - 0.8, 1.1, [0], 0.7), fen2: travees(bw - 0.6, 1.0) })
    const cs = [0xb3352b, 0x3f5f80, 0xd4a02a, 0x2f6f4f]
    travees(bw - 0.6, 1.0).forEach((x, k) => bouclier(f, bx + x, i.y1 + 0.15, i.zf + 0.04, cs[k % 4]))
    const zc = (i.zf + D / 2) / 2
    for (const x of [bx - bw / 2 + 0.8, bx - bw / 2 + 1.35]) { f.box(0.06, 1.0, 0.06, BOIS, x, 0, zc); f.box(0.36, 0.5, 0.24, 0xa0a4a8, x, 0.85, zc); f.dome(0.13, 0xa0a4a8, x, 1.38, zc); f.box(0.5, 0.07, 0.07, 0xa0a4a8, x, 1.25, zc) }
    rateliers(f, bx + bw / 2 - 1.0, zc, 5)
    panneau(f, bx + bw / 2 - 0.5, i.y0 + 1.7, i.zf, NOIR, (x, y, z) => { f.piece(0.1, 0.34, 0.03, 0xb9bcc0, x, y, z).rotation.x = 0.7; f.piece(0.1, 0.34, 0.03, 0xb9bcc0, x, y, z).rotation.x = -0.7 })
    const fw = W - bw - 0.6, fx = W / 2 - fw / 2 - 0.1
    if (fw > 1.5) {
      hangar(f, fx, z0, fw, d, 1.9, TOITS.ardoise)
      f.box(0.9, 0.7, 0.8, SOCLE, fx, 0, z0 - 0.5); f.box(0.7, 0.06, 0.6, matBraise, fx, 0.7, z0 - 0.5); f.cheminee(fx, 0.76, z0 - 0.75, 2.6); f.plein(fx, z0 - 0.5, 0.9, 0.8)
      f.box(0.3, 0.45, 0.3, BOIS_F, fx, 0, z0 + 0.6); f.box(0.45, 0.14, 0.2, FER, fx, 0.45, z0 + 0.6)
      f.smoke.push(new THREE.Vector3(fx, 0.8, z0 - 0.5))
    }
  },
  cuisines(f, _o, _r, lot) {
    // cuisines communes : longue salle de bois aux trois cheminées ; dehors, four à pain, chaudron sur le feu
    // et longues tablées
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.4), z0 = -D / 2 + 0.2 + d / 2, w = W - 0.4
    const i = corps(f, { w, d, h1: 1.9, mat: 'bois', toit: TOITS.rouge, hr: 1.8, z: z0, porte: 0, pw: 0.9, ph: 1.5, fen: travees(w - 0.8, 1.0, [0], 0.8) })
    for (const x of [-w / 3, 0, w / 3]) f.cheminee(x, i.yt + 0.05, z0 - 0.5, 2.2)
    const zc = (i.zf + D / 2) / 2
    f.box(1.6, 0.45, 1.2, SOCLE, -W / 2 + 1.2, 0, zc); f.dome(0.55, 0xb7a58a, -W / 2 + 1.2, 0.45, zc); f.arche(-W / 2 + 1.2, 0.5, zc + 0.55, 0.26, 0.1, 0.05, matBraise)
    f.cyl(0.4, 0.3, 0.45, NOIR, W / 2 - 1.2, 0.15, zc, 10); f.cyl(0.35, 0.35, 0.02, 0xa8783a, W / 2 - 1.2, 0.58, zc, 10)
    f.box(0.6, 0.12, 0.5, matBraise, W / 2 - 1.2, 0, zc)
    for (const s of [-1, 1]) f.box(0.06, 1.0, 0.06, FER, W / 2 - 1.2 + s * 0.5, 0, zc)
    f.box(1.06, 0.05, 0.05, FER, W / 2 - 1.2, 1.0, zc)
    f.smoke.push(new THREE.Vector3(W / 2 - 1.2, 0.7, zc))
    for (const x of travees(W - 5.5, 1.8)) tablee(f, x, zc)
  },
  taverne(f, o, _r, lot) {
    // taverne : longue bâtisse à étage, balcon de bois sur toute la façade, grande enseigne à la chope ;
    // terrasse de tablées et tonneaux
    const W = lot.w, D = lot.d, d = Math.min(D - 2.2, 3.4), z0 = -D / 2 + 0.2 + d / 2, w = Math.min(W - 0.4, 10.5)
    const m: MatMur = o.mat === 'bois' ? 'bois' : 'enduit'
    const i = corps(f, { w, d, h1: 1.8, h2: 1.6, j: 0.15, mat: 'pierre', haut: m, toit: TOITS.rouge, hr: 1.9, z: z0, porte: 0.3, pw: 0.7, ph: 1.45, fen: travees(w - 0.8, 1.0, [0.3], 0.7), fen2: travees(w - 0.6, 0.85), chem: [-w / 2 + 0.7, -0.4] })
    f.box(w - 0.4, 0.08, 0.45, BOIS, 0, i.y1 + 0.02, i.zf2 + 0.22)
    for (let x = -w / 2 + 0.2; x <= w / 2 - 0.2; x += 0.22) f.box(0.04, 0.45, 0.04, BOIS_F, x, i.y1 + 0.1, i.zf2 + 0.42)
    f.box(w - 0.38, 0.05, 0.06, BOIS_F, 0, i.y1 + 0.55, i.zf2 + 0.42)
    for (const x of travees(w - 0.6, 2.0)) f.piece(0.07, 0.6, 0.07, POUTRE, x, i.y1 - 0.2, i.zf2 + 0.18).rotation.x = -0.6
    panneau(f, w / 2 - 0.6, i.y0 + 1.6, i.zf, 0x6b2e1e, (x, y, z) => { f.cyl(0.08, 0.07, 0.18, OR, x, y - 0.1, z, 8); f.tore(0.05, 0.015, OR, x, y, z + 0.1).rotation.y = Math.PI / 2 })
    lanterne(f, -0.5, i.y0 + 1.4, i.zf)
    const zc = (i.zf + D / 2) / 2
    travees(w - 2.4, 1.8).forEach((x, k) => tablee(f, x, zc + 0.1, (k % 2 ? 1 : -1) * 0.12))
    for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) { f.tonneau(x, zc - 0.3); f.tonneau(x, zc + 0.15, 0, true) }
  },
  chantier_naval(f, _o, _r, lot) {
    // chantier naval : cale qui descend dans un bassin, coque en construction (quille et membrures) sous son
    // échafaudage ; hangar à outils, planches et bois de charpente
    const W = lot.w, D = lot.d
    const e = f.box(W - 0.2, 0.04, 1.6, matEau, 0, 0, -D / 2 + 0.9); e.castShadow = false
    const L = Math.min(W - 3.6, 8), hx = -W / 2 + L / 2 + 0.5, hz = 0.2
    f.piece(L + 0.4, 0.08, 1.6, BOIS_F, hx, 0.15, hz)
    f.box(L, 0.15, 0.14, BOIS, hx, 0.25, hz)
    const n = Math.max(3, Math.floor(L / 0.45))
    for (let k = 0; k < n; k++) {
      const x = hx - L / 2 + 0.3 + k * (L - 0.6) / (n - 1), l = 1.1 - Math.abs(k - (n - 1) / 2) / n * 0.8
      for (const s of [-1, 1]) f.piece(0.08, l, 0.08, 0xb08a5a, x, 0.35 + l / 2, hz + s * 0.45).rotation.x = s * 0.5
      f.box(0.08, 0.07, 0.9, 0xb08a5a, x, 0.35, hz)
    }
    f.piece(0.14, 1.2, 0.14, BOIS, hx + L / 2 + 0.2, 0.9, hz).rotation.z = -0.4
    for (const x of [hx - L / 2, hx, hx + L / 2]) for (const s of [-1, 1]) f.box(0.07, 2.0, 0.07, BOIS, x, 0, hz + s * 1.1)
    for (const s of [-1, 1]) f.box(L, 0.05, 0.3, BOIS, hx, 1.2, hz + s * 1.1)
    const sx = W / 2 - 1.5
    corps(f, { w: 2.4, d: 2.0, h1: 1.5, mat: 'bois', toit: TOITS.ardoise, hr: 1.0, x: sx, z: D / 2 - 1.3, porte: 0, fen: [] })
    planches(f, sx, 0.0, 6); rondins(f, sx, -0.9, 3, 2.0)
  },
  fromagerie(f, _o, _r, lot) {
    // fromagerie : maison de pierre au toit de chaume, porte de cave en pente ; claies de fromages qui sèchent,
    // bidons de lait ; les chèvres dans leur enclos, avec leur abri
    const W = lot.w, D = lot.d, d = Math.min(D * 0.42, 3.6), z0 = -D / 2 + 0.2 + d / 2, bw = Math.min(W * 0.55, 6.5), bx = -W / 2 + bw / 2 + 0.2
    const i = corps(f, { w: bw, d, h1: 1.7, mat: 'pierre', toit: TOITS.chaume, hr: 2.0, x: bx, z: z0, porte: -0.4, fen: travees(bw - 0.8, 1.0, [-0.4], 0.7), chem: [bw / 2 - 0.6, -0.4] })
    f.piece(0.8, 0.06, 1.0, BOIS_F, bx + bw / 2 - 0.7, 0.25, i.zf + 0.45).rotation.x = -0.45
    f.box(0.9, 0.45, 0.06, SOCLE, bx + bw / 2 - 0.7, 0, i.zf + 0.95)
    const zc = (i.zf + 1.2 + D / 2) / 2
    for (const y of [0.4, 0.8]) {
      f.box(2.2, 0.05, 0.45, BOIS, bx - 0.6, y, zc)
      for (let k = 0; k < 7; k++) f.cyl(0.11, 0.11, 0.09, k % 2 ? 0xe8c25a : 0xd8b04a, bx - 1.5 + k * 0.3, y + 0.05, zc, 10)
    }
    for (const s of [-1, 1]) f.box(0.05, 0.85, 0.45, BOIS_F, bx - 0.6 + s * 1.1, 0, zc)
    for (const x of [bx + 1.0, bx + 1.3, bx + 1.6]) { f.cyl(0.13, 0.15, 0.45, 0xb9bcc0, x, 0, zc, 8); f.cyl(0.07, 0.07, 0.08, 0xb9bcc0, x, 0.45, zc, 8) }
    const ex0 = bx + bw / 2 + 0.6
    cloture(f, ex0, -D / 2 + 0.3, W / 2 - 0.2, D / 2 - 0.3, true)
    for (let k = 0; k < 5; k++) animal(f, ex0 + 0.7 + (k % 3) * ((W / 2 - ex0 - 1.4) / 2), -D / 2 + 1.0 + Math.floor(k / 3) * 2.2 + (k % 2) * 0.5, k * 1.3, 'chevre', k % 2 ? 0xe8e2d6 : undefined)
    f.box(1.0, 1.0, 0.8, MURS.bois, W / 2 - 0.8, 0, -D / 2 + 0.75); f.gable(1.2, 1.0, 0.45, TOITS.chaume, W / 2 - 0.8, 1.0, -D / 2 + 0.75, MURS.bois)
  },
  banque(f, _o, _r, lot) {
    // banque : imposante bâtisse de pierre à pilastres et fenêtres grillées, échauguettes d'angle, perron ;
    // derrière, une cour fermée de hauts murs avec la salle des coffres
    const W = lot.w, D = lot.d, w = Math.min(W - 1.0, 10), d = 4.0, z0 = D / 2 - 1.6 - d / 2
    const i = corps(f, { w, d, h1: 2.1, h2: 1.7, j: 0, mat: 'pierre', haut: 'pierre', toit: TOITS.ardoise, hr: 2.0, forme: 'croupe', z: z0, porte: 0, pw: 0.85, ph: 1.6, fen: travees(w - 1.0, 1.1, [0], 0.8), fen2: travees(w - 0.8, 1.0) })
    for (const x of travees(w, 1.1).map(x => x + 0.55).filter(x => x < w / 2)) { f.box(0.18, 3.8, 0.1, CHAINE, x, i.y0, i.zf + 0.05); f.box(0.26, 0.15, 0.16, CHAINE, x, i.y0 + 3.7, i.zf + 0.06) }
    for (const x of travees(w - 1.0, 1.1, [0], 0.8)) for (let k = 0; k < 4; k++) f.box(0.025, 0.5, 0.025, FER, x - 0.15 + k * 0.1, i.y0 + 0.6, i.zf + 0.08)
    for (const s of [-1, 1]) {
      const ex = s * (w / 2 - 0.05)
      f.cone(0.42, 0.65, MURS.pierre, ex, i.y1 - 0.3, i.zf + 0.05, 8, 0).rotation.x = Math.PI
      f.cyl(0.42, 0.42, 1.5, MURS.pierre, ex, i.y1, i.zf + 0.05, 8)
      f.cone(0.5, 1.2, TOITS.ardoise, ex, i.y1 + 1.5, i.zf + 0.05, 8, 0)
      f.meurtriere(ex, i.y1 + 0.6, i.zf + 0.48)
      lanterne(f, s * 0.8, i.y0 + 1.9, i.zf)
    }
    for (let k = 0; k < 3; k++) f.box(2.4 - k * 0.3, 0.1, 0.3, CHAINE, 0, k * 0.1, i.zf + 0.15 + (2 - k) * 0.3)
    const zb = z0 - d / 2
    muret(f, -W / 2 + 0.2, -D / 2 + 0.2, W / 2 - 0.2, -D / 2 + 0.2, 1.8, MURS.pierre, 0.35)
    for (const s of [-1, 1]) muret(f, s * (W / 2 - 0.2), -D / 2 + 0.2, s * (W / 2 - 0.2), zb, 1.8, MURS.pierre, 0.35)
    corps(f, { w: 3.2, d: 2.4, h1: 1.8, mat: 'pierre', toit: TOITS.ardoise, hr: 1.0, forme: 'croupe', z: -D / 2 + 1.7, porte: 0, pw: 0.6, ph: 1.2, fen: [] })
    const zm = (zb - D / 2) / 2 + 0.4
    for (const x of [-W / 2 + 1.5, W / 2 - 1.5]) { f.box(0.7, 0.5, 0.45, BOIS_F, x, 0, zm); f.box(0.72, 0.05, 0.47, FER, x, 0.45, zm) }
    charrette(f, 0, zm + 0.9, 0.2, 0x8a6a48, true)
    f.arbre(-W / 2 + 1.2, zb - 0.8, 1.0, 0x5a8a4b); f.arbre(W / 2 - 1.2, zb - 0.8, 1.0, 0x5a8a4b)
  },
  caserne(f, _o, _r, lot) {
    // caserne : long bâtiment de pierre à terrasse crénelée au fond, tour d'angle ; cour d'exercice fermée de murs,
    // portail flanqué de deux tourelles sur la rue ; mannequins, cibles, râteliers, mât
    const W = lot.w, D = lot.d, w = W - 0.6, d = 3.6, z0 = -D / 2 + 0.3 + d / 2
    const i = corps(f, { w, d, h1: 2.4, mat: 'pierre', toit: TOITS.rouge, hr: 1.2, forme: 'plat', z: z0, porte: 0, pw: 0.8, ph: 1.5, fen: travees(w - 1.0, 1.1, [0], 0.8) })
    for (const x of travees(w - 1.0, 1.1, [0], 0.8)) f.meurtriere(x, i.y0 + 1.55, i.zf + 0.01)
    const tx = W / 2 - 0.9, tz = -D / 2 + 0.9
    f.cyl(0.7, 0.75, 4.2, MURS.pierre, tx, 0, tz, 10); f.plein(tx, tz, 1.5, 1.5)
    f.sous(tx, 0, tz, 0, a => a.creneauxRond(0.75, 4.2, 8, MURS.pierre))
    f.cone(0.62, 1.4, TOITS.rouge, tx, 4.2, tz, 10, 0)
    const zf = D / 2 - 0.2
    for (const s of [-1, 1]) {
      muret(f, s * (W / 2 - 0.2), z0 + d / 2, s * (W / 2 - 0.2), zf, 1.2, MURS.pierre, 0.35)
      muret(f, s * 1.3, zf, s * (W / 2 - 0.2), zf, 1.2, MURS.pierre, 0.35)
      f.box(0.5, 2.0, 0.5, MURS.pierre, s * 1.3, 0, zf); f.creneaux(0.5, 0.5, 2.0, MURS.pierre, s * 1.3, zf, 0.15, 0.25)
    }
    const zc = (z0 + d / 2 + zf) / 2
    for (const x of travees(W * 0.4, 1.4)) mannequin(f, x - W * 0.2, zc - 0.8)
    for (const z of [zc - 1.2, zc + 0.6]) {
      const c = f.cyl(0.45, 0.45, 0.08, 0xe8e2d6, W / 2 - 1.2, 0.9, z, 12); c.rotation.z = Math.PI / 2; c.position.y = 0.9
      const r = f.cyl(0.25, 0.25, 0.09, 0xb3352b, W / 2 - 1.2, 0.9, z, 12); r.rotation.z = Math.PI / 2; r.position.y = 0.9
      f.box(0.08, 0.9, 0.08, BOIS, W / 2 - 1.15, 0, z)
    }
    rateliers(f, -W / 2 + 1.2, zc + 1.2, 5); rateliers(f, 0.8, zc + 1.4, 4)
    drapeauMat(f, 0, zc + 0.4, 4.2, TOITS.rouge)
  },
  silos(f, _o, _r, lot) {
    // silos géants : quatre grands greniers ronds de bois sur socle de pierre, échelles ; sacs et charrettes de grain
    const W = lot.w, D = lot.d, r = Math.min(W, D) / 4 - 0.7
    for (const [x, z, h] of [[-W / 4, -D / 4, 5.2], [W / 4, -D / 4, 5.8], [-W / 4, D / 4 - 0.6, 4.8], [W / 4, D / 4 - 0.6, 5.0]] as const) {
      f.cyl(r + 0.08, r + 0.14, 0.4, SOCLE, x, 0, z, 12); f.cyl(r, r, h, MURS.bois, x, 0.4, z, 12); f.plein(x, z, 2 * r, 2 * r)
      for (let y = 1.0; y < h; y += 0.8) f.cyl(r + 0.03, r + 0.03, 0.07, POUTRE, x, y, z, 12)
      f.cone(r + 0.3, 1.6, TOITS.chaume, x, h + 0.4, z, 12, 0)
      f.box(0.4, 0.5, 0.04, NOIR, x, h - 0.4, z + r)
      for (let k = 0; k < Math.floor(h / 0.35); k++) f.piece(0.45, 0.04, 0.06, BOIS, x, 0.4 + k * 0.35, z + r + 0.08)
      for (const s of [-1, 1]) f.box(0.05, h, 0.05, BOIS, x + s * 0.22, 0.4, z + r + 0.08)
    }
    for (const [x, z] of [[0, 0], [0.3, 0.15], [0.15, 0.3], [-0.3, 0.1]]) sac(f, x, D / 2 - 1.2 + z)
    charrette(f, -W / 4, D / 2 - 0.8, 0.2, PAILLE); charrette(f, W / 4, D / 2 - 0.9, -0.3, 0xd8bf55)
  },
  moulin_vent(f, _o, rnd, lot) {
    // moulin à vent sur pivot, grand, au fond du terrain ; maison du meunier sur le devant, sacs de farine, charrette
    const W = lot.w, D = lot.d, mz = -D / 4
    f.sous(0, 0, mz, 0, a => MODELES.moulin_vent(a, {}, rnd), 1.7)
    f.plein(0, mz, 2.4, 2.4)
    corps(f, { w: 4.4, d: 3.0, h1: 1.7, h2: 1.2, j: 0.12, mat: 'enduit', toit: TOITS.chaume, hr: 1.6, x: -W / 2 + 2.6, z: D / 2 - 2.0, porte: 0.6, fen: [-1.2], fen2: [-1, 0, 1], chem: [-1.5, -0.4] })
    for (const [x, z] of [[0, 0], [0.3, 0.15], [0.15, 0.3], [0.5, -0.1]]) sac(f, 1.4 + x, mz + 2.4 + z)
    charrette(f, W / 2 - 2.0, D / 2 - 1.6, Math.PI + 0.3, 0xe8e2d6)
    cloture(f, W / 2 - 4.0, D / 2 - 3.4, W / 2 - 0.3, D / 2 - 0.3, true)
    animal(f, W / 2 - 2.2, D / 2 - 2.6, 0.5, 'cheval', 0x8a7055)
  },
  phare(f, _o, _r, lot) {
    // phare : haute tour rayée sur son rocher, lanterne qui brille la nuit ; maison du gardien, barque, rochers
    const W = lot.w, D = lot.d, tx = -W / 4, tz = -D / 4
    rocher(f, tx, 0.2, tz, 2.4, 0x6e6a60).scale.set(1.3, 0.35, 1.3)
    const h = 7.5, seg = 8
    for (let k = 0; k < seg; k++) { const r0 = 1.3 - k * 0.05, r1 = 1.3 - (k + 1) * 0.05; f.cyl(r1, r0, h / seg, k % 2 ? 0xb3352b : 0xf0ece0, tx, 0.5 + k * h / seg, tz, 12) }
    f.plein(tx, tz, 2.6, 2.6)
    const yt = 0.5 + h
    f.cyl(1.05, 1.05, 0.14, MURS.pierre, tx, yt, tz, 12)
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; f.box(0.04, 0.4, 0.04, FER, tx + Math.cos(a) * 1.0, yt + 0.14, tz + Math.sin(a) * 1.0) }
    f.tore(1.0, 0.03, FER, tx, yt + 0.54, tz).rotation.x = Math.PI / 2
    f.cyl(0.6, 0.6, 0.9, matFenetre, tx, yt + 0.14, tz, 10); f.box(0.4, 0.4, 0.4, matBraise, tx, yt + 0.35, tz)
    f.dome(0.68, 0xb3352b, tx, yt + 1.04, tz)
    f.porte(tx, tz + 1.3, 0.55, 1.2, 'z', 0.5)
    for (const y of [2.5, 4.2, 5.9]) f.fenetre(tx, y, tz + 1.15, 0.22, 0.4)
    corps(f, { w: 4.0, d: 2.8, h1: 1.7, mat: 'enduit', toit: TOITS.rouge, hr: 1.4, x: W / 2 - 2.4, z: D / 2 - 2.0, porte: 0, fen: [-1.2, 1.2], chem: [-1.4, -0.3] })
    barque(f, -W / 4, D / 2 - 1.2, 0.3, 1.8, 0)
    rocher(f, W / 2 - 1.0, 0.2, -D / 2 + 1.0, 0.8, 0x7a756a); rocher(f, -W / 2 + 0.8, 0.15, 0.6, 0.6, 0x7a756a)
  },
  garnison(f, _o, _r, lot) {
    // garnison alliée : enceinte crénelée sur tout le terrain, deux tours d'angle, porte flanquée de deux tours ;
    // dans la cour, tentes, râteliers et le mât aux couleurs de l'allié
    const W = lot.w - 0.3, D = lot.d - 0.3, h = 1.6
    muret(f, -W / 2, -D / 2, W / 2, -D / 2, h, MURS.pierre, 0.4)
    for (const s of [-1, 1]) muret(f, s * W / 2, -D / 2, s * W / 2, D / 2, h, MURS.pierre, 0.4)
    for (const s of [-1, 1]) muret(f, s * 1.4, D / 2, s * W / 2, D / 2, h, MURS.pierre, 0.4)
    for (const [x0, z0, x1, z1] of [[-W / 2, -D / 2, W / 2, -D / 2], [-W / 2, -D / 2, -W / 2, D / 2], [W / 2, -D / 2, W / 2, D / 2]] as const) {
      const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, z1 - z0) / 0.75))
      for (let k = 0; k <= n; k += 2) f.box(0.3, 0.3, 0.3, MURS.pierre, x0 + (x1 - x0) * k / n, h, z0 + (z1 - z0) * k / n)
    }
    for (const s of [-1, 1]) { f.box(1.0, 2.6, 1.0, MURS.pierre, s * 1.4, 0, D / 2); f.plein(s * 1.4, D / 2, 1.0, 1.0); f.creneaux(1.0, 1.0, 2.6, MURS.pierre, s * 1.4, D / 2, 0.18, 0.28) }
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2]]) { f.cyl(0.9, 0.95, 3.6, MURS.pierre, x, 0, z, 10); f.plein(x, z, 1.8, 1.8); f.cone(1.05, 1.5, TOITS.rouge, x, 3.6, z, 10, 0) }
    for (const [x, z, c] of [[-W / 4, -D / 6, 0xb3352b], [W / 4, -D / 6, 0x3f5f80], [-W / 4, D / 6, 0x3f5f80], [W / 4 - 0.5, D / 6, 0xb3352b]] as const) tente(f, x, z, 1.0, 1.8, 0xe9dfc7, c)
    drapeauMat(f, 0, -0.5, 4.5, TOITS.rouge)
    rateliers(f, -W / 2 + 1.4, D / 2 - 1.2, 5); rateliers(f, W / 2 - 1.4, D / 2 - 1.2, 5)
  },
  scierie_ind(f, _o, _r, lot) {
    // scierie industrielle : grand moulin de bois à étage le long d'un bief, roue à aubes qui entraîne les scies ;
    // parc à grumes et piles de planches
    const W = lot.w, D = lot.d, bw = Math.min(W * 0.55, 7), bd = 4.0, bx = -W / 2 + bw / 2 + 0.4, bz = -D / 2 + bd / 2 + 0.4
    corps(f, { w: bw, d: bd, h1: 2.4, h2: 1.2, j: 0, mat: 'bois', haut: 'bois', toit: TOITS.ardoise, hr: 1.8, x: bx, z: bz, porte: -bw / 2 + 0.9, pw: 1.1, ph: 1.7, fen: travees(bw - 2.4, 1.2).map(x => x + 0.8), fen2: travees(bw - 0.6, 1.0) })
    const rx = bx + bw / 2 + 0.7
    f.box(1.0, 0.06, D - 0.4, 0x4a3d2c, rx, 0, 0); f.box(0.9, 0.04, D - 0.4, matEau, rx, 0.04, 0)
    for (const s of [-1, 1]) f.box(0.12, 0.3, D - 0.4, SOCLE, rx + s * 0.5, 0, 0)
    f.sous(rx, 0, bz, Math.PI / 2, a => roue(a, 0, 1.1, 0, 1.05, 0.55))
    const px = (rx + 0.6 + W / 2) / 2, pl = Math.max(1.2, Math.min(3, W / 2 - rx - 1))
    for (const z of [-D / 4, D / 4]) rondins(f, px, z, 4, pl)
    for (const x of travees(bw - 1, 1.8)) planches(f, bx + x, D / 2 - 1.0, 6)
    charrette(f, bx, D / 2 - 2.4, 0.2, 0x7c5533)
  },
  charbonniere(f, _o, _r, lot) {
    // charbonnière : meules de charbon de bois qui fument sous leur terre, piles de bûches, cabane et tente du
    // charbonnier, sacs de charbon prêts à partir
    const W = lot.w, D = lot.d
    for (const [x, z, r] of [[-W / 4, -D / 4, 1.5], [W / 4, -D / 6, 1.3], [-W / 6, D / 8, 1.2]] as const) {
      f.dome(r, 0x3a342e, x, 0, z, 9); f.plein(x, z, 2 * r, 2 * r)
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; f.box(0.25, 0.08, 0.25, 0x5a4a3a, x + Math.cos(a) * r * 0.85, 0.2, z + Math.sin(a) * r * 0.85).rotation.y = a }
      f.box(0.15, 0.06, 0.15, matBraise, x, r - 0.02, z)
      f.smoke.push(new THREE.Vector3(x, r + 0.1, z), new THREE.Vector3(x + r * 0.5, r * 0.7, z + r * 0.3))
    }
    for (const [x, z] of [[W / 2 - 1.6, D / 4], [W / 2 - 1.6, D / 4 + 1.4], [-W / 2 + 1.6, -D / 2 + 1.2]] as const) rondins(f, x, z, 3, 2.2)
    corps(f, { w: 2.6, d: 2.0, h1: 1.5, mat: 'bois', toit: TOITS.chaume, hr: 1.1, x: -W / 2 + 1.8, z: D / 2 - 1.6, porte: 0.3, fen: [-0.6], chem: [-0.8, -0.3] })
    tente(f, 0.6, D / 2 - 1.4, 0.8, 1.4, 0x7a6448, 0x5a4a3a)
    for (let k = 0; k < 6; k++) sac(f, W / 2 - 1.8 + (k % 3) * 0.32, D / 2 - 1.0 - Math.floor(k / 3) * 0.32, 0, 0x2e2a26)
    charrette(f, W / 2 - 1.2, D / 2 - 2.4, Math.PI + 0.3, 0x2e2a26)
  },
  grand_marche(f, _o, _r, lot) {
    // grand marché couvert : immense toit d'ardoise sur ses poteaux, étals chargés dessous ; tout autour,
    // la place pavée et des étals de plein air
    const W = lot.w, D = lot.d, hw = Math.min(W - 2.0, 9.4), hd = Math.min(D - 2.0, 9.4), h = 2.6
    const p = f.box(W - 0.2, 0.05, D - 0.2, 0xcfc6b6, 0, 0, 0); p.castShadow = false
    for (const x of travees(hw, 1.8)) for (const z of [-hd / 2 + 0.1, hd / 2 - 0.1]) f.box(0.2, h, 0.2, BOIS, x, 0, z)
    for (const z of travees(hd, 1.8)) for (const x of [-hw / 2 + 0.1, hw / 2 - 0.1]) f.box(0.2, h, 0.2, BOIS, x, 0, z)
    for (const x of travees(hw - 2, 3.0)) for (const z of travees(hd - 2, 3.0)) f.box(0.24, h, 0.24, BOIS, x, 0, z)
    f.box(hw + 0.2, 0.18, hd + 0.2, POUTRE, 0, h, 0)
    f.croupe(hw + 0.8, hd + 0.8, 2.8, TOITS.ardoise, 0, h + 0.18, 0)
    const cs = [0xd3833a, 0x8fb04a, 0xc04a3a, 0xe8c25a, 0x5a7a9a]
    let k = 0
    for (const x of travees(hw - 1.6, 2.2)) for (const z of travees(hd - 1.6, 2.0)) {
      f.box(1.4, 0.8, 0.6, 0x9a6b40, x, 0, z); f.plein(x, z, 1.4, 0.6)
      for (let u = 0; u < 3; u++) f.box(0.35, 0.25, 0.4, cs[(k + u) % 5], x - 0.45 + u * 0.45, 0.8, z)
      k++
    }
    for (const [x, z, r] of [[-W / 2 + 1.1, D / 2 - 1.0, 0.3], [W / 2 - 1.1, -D / 2 + 1.0, -0.4]] as const) f.sous(x, 0, z, r, a => { a.add(construireModele('etal', {}, k + 7)) }, 0.8)
  },
  cuisines_chateau(f, _o, _r, lot) {
    // cuisines de château : grande salle de pierre aux cheminées monumentales, fours à pain de part et d'autre ;
    // cour de service : tablées, bois, tonneaux, volailles en cage, charrette de légumes
    const W = lot.w, D = lot.d, w = Math.min(W - 1.0, 14), d = 4.6, z0 = -D / 2 + 0.3 + d / 2
    const i = corps(f, { w, d, h1: 2.6, mat: 'pierre', toit: TOITS.ardoise, hr: 2.2, z: z0, porte: 0, pw: 1.0, ph: 1.7, fen: travees(w - 1.0, 1.2, [0], 0.9) })
    for (const x of [-w / 3, 0, w / 3]) f.cheminee(x, i.yt + 0.05, z0 - 0.8, 2.8)
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 1.5)
      f.box(2.2, 0.6, 1.6, SOCLE, x, 0, i.zf + 1.2); f.dome(0.85, 0xb7a58a, x, 0.6, i.zf + 1.2); f.arche(x, 0.65, i.zf + 2.05, 0.34, 0.12, 0.05, matBraise)
      f.plein(x, i.zf + 1.2, 2.2, 1.6)
    }
    const zc = (i.zf + D / 2) / 2 + 0.5
    for (const x of travees(w - 6, 2.2)) tablee(f, x, zc)
    for (const [x, z] of [[-W / 2 + 0.8, D / 2 - 0.8], [-W / 2 + 1.25, D / 2 - 0.7]] as const) f.tonneau(x, z)
    rondins(f, W / 2 - 1.6, D / 2 - 1.0, 3, 2.0)
    charrette(f, 0, D / 2 - 0.7, 0.1, 0x8fb04a)
    for (const x of [-2.4, -1.9]) { f.box(0.45, 0.45, 0.45, BOIS, x, 0, D / 2 - 0.8); f.boule(0.12, 0xf0ece0, x, 0.15, D / 2 - 0.8) }
  },
  port(f, _o, _r, lot) {
    // port : quai de pierre sur toute la longueur, l'eau derrière ; deux pontons, barques et une nef à quai ;
    // grue de bois, caisses, tonneaux et sacs
    const W = lot.w, D = lot.d, zq = D / 2 - 1.2, ze = (-D / 2 + zq - 0.9) / 2, le = zq - 0.9 + D / 2
    const e = f.box(W, 0.04, le, matEau, 0, 0, ze); e.castShadow = false
    f.box(W, 0.35, 1.8, SOCLE, 0, 0, zq); f.plein(0, zq - 0.7, W, 0.3)
    for (const x of [-W / 4, W / 4]) {
      f.box(1.2, 0.08, le - 0.3, BOIS, x, 0.3, ze)
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) f.cyl(0.08, 0.08, 0.7, BOIS_F, x + s * 0.55, -0.3, ze - le / 2 + 0.4 + k * (le - 0.8) / 3, 6)
    }
    barque(f, -W / 4 + 1.5, ze, Math.PI / 2, 1.8, 0.02); barque(f, W / 4 - 1.6, ze - 0.3, Math.PI / 2 + 0.2, 1.5, 0.02)
    f.sous(0, 0, ze, 0, a => {
      a.box(5.0, 0.7, 1.4, 0x6b4a2e, 0, -0.2, 0); a.box(4.8, 0.08, 1.3, BOIS, 0, 0.5, 0)
      for (const s of [-1, 1]) a.cone(0.7, 1.2, 0x6b4a2e, s * 2.8, -0.2, 0, 4, Math.PI / 4).rotation.z = -s * Math.PI / 2
      a.box(0.12, 4.0, 0.12, BOIS_F, 0, 0.5, 0); a.box(0.08, 0.08, 2.4, BOIS_F, 0, 3.8, 0)
      a.box(0.03, 2.4, 2.2, TOILE, 0.08, 1.5, 0)
    })
    grue(f, W / 2 - 2.0, zq, Math.PI)
    for (let k = 0; k < 6; k++) f.caisse(-W / 2 + 1.0 + k * 0.42, zq + 0.2, 0.35)
    for (const x of [W / 2 - 4.0, W / 2 - 3.55]) f.tonneau(x, zq + 0.3, 0.35)
    sac(f, 0.5, zq + 0.3, 0.35); sac(f, 0.8, zq + 0.4, 0.35)
  },
  bastion(f, _o, _r, lot) { forteresse(f, lot, false) },
  bastion_roc(f, _o, _r, lot) { forteresse(f, lot, true) },
  elevage(f, _o, rnd, lot) { ferme(f, rnd, lot, false) },
  elevage_ext(f, _o, rnd, lot) { ferme(f, rnd, lot, true) },
}

/** Ferme d'élevage : grange et logis sur le devant autour de la cour ; derrière, prés clos de barrières
 * où paissent vaches et moutons, porcherie, mare. ext : élevage extensif, surtout des prés. */
function ferme(f: Fab, rnd: Rnd, lot: Lot, ext: boolean) {
  const W = lot.w - 0.3, D = lot.d - 0.3
  // grange (avant gauche) et logis (avant droit)
  const gw = Math.min(W * 0.32, 8.5), gd = 4.4, gx = -W / 2 + gw / 2 + 0.6, gz = D / 2 - gd / 2 - 1.4
  const g = corps(f, { w: gw, d: gd, h1: 2.4, mat: 'bois', toit: TOITS.chaume, hr: 2.6, x: gx, z: gz, porte: null })
  f.box(2.2, 2.0, 0.06, BOIS_F, gx, g.y0, g.zf + 0.02)
  for (const s of [-1, 1]) f.piece(0.05, 2.7, 0.09, POUTRE, gx, g.y0 + 1.0, g.zf + 0.06).rotation.z = s * Math.atan2(2.2, 2.0)
  f.box(0.7, 0.6, 0.05, NOIR, gx, g.y0 + 2.6, g.zf + 0.02)
  if (!ext) {
    const lw = 5.2, lx = W / 2 - lw / 2 - 0.6, lz = D / 2 - 1.7 - 1.6
    corps(f, { w: lw, d: 3.3, h1: 1.8, h2: 1.3, j: 0.15, mat: 'pierre', haut: 'enduit', toit: TOITS.rouge, hr: 1.8, x: lx, z: lz, porte: 0.7, fen: [-1.3], fen2: [-1.2, 0, 1.2], chem: [-1.7, -0.4] })
    f.arbre(lx - lw / 2 - 0.8, D / 2 - 0.7, 1.2, 0x5a8a4b)
  }
  // la cour : charrette, foin, abreuvoir, puits
  const cz = D / 2 - 0.8
  charrette(f, gx + gw / 2 + 1.6, cz, Math.PI / 2 + 0.2, PAILLE)
  meule(f, gx - gw / 2 + 0.6, cz - 0.1, 0.9); meule(f, gx - gw / 2 + 1.8, cz + 0.1, 0.8)
  abreuvoir(f, 0, cz - 0.4)
  animal(f, 1.0, cz - 1.2, 0.6, 'cheval', 0x6b4423)
  // porcherie contre le pignon de la grange
  const px0 = gx + gw / 2 + 0.3, pz1 = gz + gd / 2 - 0.4
  cloture(f, px0, pz1 - 2.2, px0 + 2.6, pz1)
  for (const [k, [x, z]] of [[0.7, -0.6], [1.7, -1.2], [1.2, -1.7]].entries()) animal(f, px0 + x, pz1 + z, k * 1.3, 'cochon')
  // prés derrière : vaches à gauche, moutons à droite, une mare
  const zh = gz - gd / 2 - 1.2, z0 = -D / 2 + 0.3
  if (zh - z0 > 3) {
    const xm = ext ? 0 : -W * 0.1
    cloture(f, -W / 2 + 0.3, z0, xm - 0.4, zh, true)
    cloture(f, xm + 0.4, z0, W / 2 - 0.3, zh, true)
    const pres = [{ x0: -W / 2 + 0.8, x1: xm - 0.9, b: 'vache' as const, n: ext ? 7 : 5 }, { x0: xm + 0.9, x1: W / 2 - 0.8, b: 'mouton' as const, n: ext ? 12 : 8 }]
    let k = 0
    for (const p of pres) for (let a = 0; a < p.n; a++, k++) {
      const x = p.x0 + (p.x1 - p.x0) * rnd(k * 3 + 1), z = z0 + 0.6 + (zh - z0 - 1.2) * rnd(k * 3 + 2)
      animal(f, x, z, rnd(k * 3 + 3) * 6.28, p.b, p.b === 'vache' && rnd(k + 40) > 0.6 ? 0x8a5a3a : undefined)
    }
    // mare dans le pré aux moutons
    const mx = (xm + W / 2) / 2 + 1.2, mzz = (z0 + zh) / 2 - 1.0
    const m = f.cyl(1.4, 1.4, 0.03, matEau, mx, 0.02, mzz, 12); m.castShadow = false; m.scale.set(1.4, 1, 1)
    for (const a of [0.5, 2.0, 3.6]) f.boule(0.25, 0x6f8a4f, mx + Math.cos(a) * 2.0, 0.05, mzz + Math.sin(a) * 1.4)
    meule(f, -W / 2 + 1.4, zh - 1.0, 1.0)
    f.arbre(W / 2 - 1.2, z0 + 1.2, 1.3, 0x4d7d45)
  }
}

/** Modèles des cultures, à la taille de leur terrain */
const TERRAINS_FORME: Partial<Record<string, ModeleTerrain>> = {
  champ(f, _o, rnd, lot) {
    // champ en lanières : bandes de cultures en sillons ; haie au fond, meules et épouvantail dans un coin
    const W = lot.w - 0.2, D = lot.d - 0.2
    const n = Math.max(2, Math.round(D / 3.4)), bd = D / n, cult = [0xd8bf55, 0x9cb34a, 0x7d5f37]
    for (let k = 0; k < n; k++) {
      const z = -D / 2 + (k + 0.5) * bd, c = cult[(k + Math.floor(rnd(0) * 3)) % 3]
      const nl = Math.max(3, Math.round((bd - 0.4) / 0.5)), ld = (bd - 0.4) / nl
      for (let r = 0; r < nl; r++) f.box(W - 0.6, 0.14 + (r % 2) * 0.06, ld * 0.72, c, 0, 0, z - (bd - 0.4) / 2 + (r + 0.5) * ld).castShadow = false
    }
    // haie au fond et sur un côté
    for (let x = -W / 2 + 0.6; x < W / 2 - 0.4; x += 1.2) f.boule(0.55, 0x3f6e3a, x, 0.35, -D / 2 + 0.1).scale.set(1.3, 0.8, 0.8)
    for (let z = -D / 2 + 0.8; z < D / 2 - 0.6; z += 1.2) f.boule(0.55, 0x3f6e3a, -W / 2 + 0.1, 0.35, z).scale.set(0.8, 0.8, 1.3)
    // meules et épouvantail
    meule(f, W / 2 - 1.0, D / 2 - 1.0, 1.0); meule(f, W / 2 - 2.4, D / 2 - 0.9, 0.85); meule(f, W / 2 - 1.6, D / 2 - 2.2, 0.9)
    mannequin(f, 0, (rnd(5) - 0.5) * D * 0.4)
    f.cone(0.28, 0.25, PAILLE, 0, 1.33, (rnd(5) - 0.5) * D * 0.4, 8, 0)
  },
  vigne(f, _o, _r, lot) {
    // rangs de vigne sur piquets, une allée au milieu ; la cabane du vigneron et son pressoir dans un coin
    const W = lot.w - 0.3, D = lot.d - 0.3, pasR = 1.15
    const cw = 3.0, cd = 2.4, cx = -W / 2 + cw / 2, cz = D / 2 - cd / 2
    corps(f, { w: cw - 0.4, d: cd - 0.6, h1: 1.5, mat: 'pierre', toit: TOITS.rouge, hr: 1.2, x: cx, z: cz - 0.1, porte: 0.4, fen: [-0.6] })
    f.tonneau(cx + cw / 2 + 0.2, cz + 0.4); f.tonneau(cx + cw / 2 + 0.2, cz - 0.1)
    for (let z = -D / 2 + 0.5; z < D / 2 - 0.3; z += pasR) for (const [a0, b0] of [[-W / 2 + 0.3, -0.8], [0.8, W / 2 - 0.3]]) {
      // le long de la cabane, le rang s'arrête avant
      const a = a0 < 0 && z > cz - cd / 2 - 0.4 ? cx + cw / 2 + 0.8 : a0, b = b0
      if (b - a < 1) continue
      f.box(b - a, 0.7, 0.24, 0x557a3c, (a + b) / 2, 0.12, z)
      for (let x = a; x <= b + 0.01; x += 2.4) f.box(0.07, 1.0, 0.07, 0x6b4a2e, x, 0, z)
      for (let x = a + 0.4; x < b; x += 1.1) f.box(0.14, 0.16, 0.3, 0x5e2f55, x, 0.3, z)
    }
  },
  verger(f, o, rnd, lot) {
    // arbres en quinconce sur tout le terrain (fleurs de l'horticulteur, en planches plus serrées)
    const W = lot.w - 0.4, D = lot.d - 0.4, pas = o.flowers ? 1.25 : 2.2
    const cols = o.flowers ? [0xd7769a, 0xe8c25a, 0xb06ad0] : [0x4d7d45, 0x5a8a4b]
    const nx = Math.max(1, Math.floor(W / pas)), nz = Math.max(1, Math.floor(D / pas))
    let i = 0
    for (const z of rangee(nz, D / nz)) for (const x of rangee(nx, W / nx)) {
      const dx = (Math.round(z / (D / nz)) % 2) * 0.3
      f.arbre(x + dx + (rnd(i) - 0.5) * 0.25, z + (rnd(i + 9) - 0.5) * 0.25, o.flowers ? 0.6 : 0.95, cols[i++ % cols.length])
    }
    if (o.flowers) cloture(f, -lot.w / 2 + 0.15, -lot.d / 2 + 0.15, lot.w / 2 - 0.15, lot.d / 2 - 0.15, true)
  },
  ruches(f, _o, rnd, lot) {
    // rucher : ruches de paille tressée en rangées, cabane de l'apiculteur, arbres en fleurs
    const W = lot.w - 0.4, D = lot.d - 0.4
    corps(f, { w: 1.6, d: 1.3, h1: 1.3, mat: 'bois', toit: TOITS.chaume, hr: 0.9, x: -W / 2 + 0.9, z: D / 2 - 0.8, porte: 0.2, socle: 0.15 })
    let k = 0
    for (let z = -D / 2 + 0.5; z < D / 2 - 0.4; z += 1.15) for (let x = -W / 2 + 0.5; x < W / 2 - 0.3; x += 0.95, k++) {
      if (x < -W / 2 + 2.0 && z > D / 2 - 1.8) continue
      if (rnd(k) < 0.25) continue
      f.cyl(0.08, 0.08, 0.2, 0x5c4128, x, 0, z, 6)
      f.cyl(0.22, 0.32, 0.35, TOITS.chaume, x, 0.2, z, 8); f.cone(0.24, 0.3, TOITS.chaume, x, 0.55, z, 8, 0)
      f.box(0.1, 0.06, 0.04, 0x3a2a1a, x, 0.24, z + 0.3)
    }
    for (const [x, z] of [[W / 2 - 0.6, D / 2 - 0.6], [W / 2 - 0.7, -D / 2 + 0.7]]) f.arbre(x, z, 0.7, 0xd7769a)
  },
  place(f, _o, _r, lot) {
    // place pavée sur tout le terrain : fontaine au milieu, bancs, arbres aux coins
    const W = lot.w, D = lot.d
    const p = f.box(W - 0.2, 0.05, D - 0.2, 0xcfc6b6, 0, 0, 0); p.castShadow = false
    f.cyl(1.3, 1.4, 0.55, MURS.pierre, 0, 0, 0, 14); f.plein(0, 0, 2.6, 2.6)
    const eau = new THREE.Mesh(new THREE.CircleGeometry(1.15, 14), matEau); eau.rotation.x = -Math.PI / 2; eau.position.y = 0.52; f.add(eau)
    f.cyl(0.18, 0.24, 1.5, MURS.pierre, 0, 0.5, 0, 8); f.cyl(0.55, 0.25, 0.18, MURS.pierre, 0, 1.95, 0, 10); f.boule(0.15, CHAINE, 0, 2.25, 0)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      f.arbre(x * (W / 2 - 1.0), z * (D / 2 - 1.0), 1.2, 0x5a8a4b)
      bancPierre(f, x * 2.4, z * 1.4, 0)
    }
  },
  arene(f, _o, rnd, lot) {
    // terrain d'entraînement : sable clos d'une barrière, mannequins, cibles d'archerie, râteliers ; une tribune
    const W = lot.w - 0.2, D = lot.d - 0.2
    const s = f.box(W - 0.4, 0.04, D - 0.4, 0xd8c08a, 0, 0, 0); s.castShadow = false
    cloture(f, -W / 2 + 0.1, -D / 2 + 0.1, W / 2 - 0.1, D / 2 - 0.1, true)
    for (const x of travees(W * 0.5, 1.6)) mannequin(f, x - W * 0.15, -D / 4)
    for (const z of travees(D * 0.6, 1.6)) {
      const c = f.cyl(0.45, 0.45, 0.08, 0xe8e2d6, W / 2 - 0.8, 0.9, z, 12); c.rotation.z = Math.PI / 2; c.position.y = 0.9
      const r = f.cyl(0.25, 0.25, 0.09, 0xb3352b, W / 2 - 0.8, 0.9, z, 12); r.rotation.z = Math.PI / 2; r.position.y = 0.9
      f.box(0.08, 0.9, 0.08, BOIS, W / 2 - 0.75, 0, z)
    }
    rateliers(f, -W / 2 + 1.2, D / 2 - 0.8, 5)
    for (let k = 0; k < 3; k++) f.box(Math.min(5, W * 0.4), 0.3, 0.45, BOIS, 0, k * 0.3, -D / 2 + 0.5 + k * 0.45)
    if (rnd(1) > 0.3) f.tonneau(-W / 2 + 0.6, -D / 2 + 0.7)
  },
}

/* ── Les autres : modèle habituel ajusté au terrain, et sa cour ── */
type Rect = { x0: number; x1: number; z0: number; z1: number }
/** Cour autour d'un bâtiment : clôture (haie, muret ou barrière selon le bâtiment) sur les côtés et le fond,
 * ouverte sur la rue ; quelques objets dans l'espace libre, selon le métier. */
/** bâtiments des plaines et des champs : cour de ferme */
const CAMPAGNE = ['silos', 'moulin_vent', 'moulin_eau', 'elevage_ext', 'charbonniere', 'relais']
function cour(f: Fab, b: { id: string; cat: string; shape: string; opt: ShapeOpt }, lot: Lot, R: Rect, rnd: Rnd) {
  const W = lot.w, D = lot.d
  if (Math.min(W, D) < 3.5 || W * D - (R.x1 - R.x0) * (R.z1 - R.z0) < W * D * 0.3) return
  const style = b.cat === 'agri' || CAMPAGNE.includes(b.id) ? 'ferme' : b.cat === 'industrie' ? 'atelier' : b.cat === 'commerce' ? 'commerce' : b.cat === 'defense' ? 'garde' : 'jardin'
  const x0 = -W / 2 + 0.15, x1 = W / 2 - 0.15, z0 = -D / 2 + 0.15, z1 = D / 2 - 0.15
  // clôture : le fond et les côtés, jusqu'à l'avant du bâtiment
  const zf = Math.min(z1, R.z1 + 0.2)
  if (style === 'jardin' || style === 'garde') {
    // haie de buis, toujours verte (seulement saupoudrée de neige l'hiver), ou muret pour les défenses
    const c = style === 'garde' ? MURS.pierre : 0x2f5a40, h = style === 'garde' ? 0.8 : 0.6
    muret(f, x0, z0, x1, z0, h, c, 0.3)
    for (const x of [x0, x1]) muret(f, x, z0, x, zf, h, c, 0.3)
  } else {
    const barriere = (a: number, b2: number, c: number, d: number) => {
      const L = Math.hypot(c - a, d - b2), n = Math.max(1, Math.round(L / 0.7))
      for (let i = 0; i <= n; i++) f.box(0.07, 0.65, 0.07, BOIS, a + (c - a) * i / n, 0, b2 + (d - b2) * i / n)
      for (const y of [0.24, 0.52]) { const r = f.box(L, 0.05, 0.05, BOIS, (a + c) / 2, y, (b2 + d) / 2); r.rotation.y = -Math.atan2(d - b2, c - a) }
    }
    barriere(x0, z0, x1, z0); barriere(x0, z0, x0, zf); barriere(x1, z0, x1, zf)
  }
  // objets dans l'espace libre : pas devant la porte, pas contre le bâtiment ni la clôture
  const cx = (R.x0 + R.x1) / 2
  let k = 0
  for (let z = z0 + 0.7; z < z1 - 0.4; z += 1.25) for (let x = x0 + 0.7; x < x1 - 0.5; x += 1.25, k++) {
    if (x > R.x0 - 0.55 && x < R.x1 + 0.55 && z > R.z0 - 0.55 && z < R.z1 + 0.55) continue
    if (z > R.z1 && Math.abs(x - cx) < 1.3) continue
    // une cour reste dégagée : quelques objets, et des arbres
    if (rnd(k + 100) < 0.66) continue
    const t = rnd(k + 200)
    if (style !== 'garde' && style !== 'jardin' && t < 0.22) { f.arbre(x, z, 0.8 + rnd(k) * 0.3, rnd(k + 3) > 0.5 ? 0x4d7d45 : 0x5a8a4b); continue }
    if (style === 'jardin') {
      if (t < 0.45) f.arbre(x, z, 0.75 + rnd(k) * 0.35, rnd(k + 3) > 0.5 ? 0x4d7d45 : 0x5a8a4b)
      else if (t < 0.7) f.box(0.9, 0.18, 0.5, [0xd7769a, 0xe8c25a, 0x6f8f4d][k % 3], x, 0, z)
      else bancPierre(f, x, z, rnd(k) > 0.5 ? 0 : Math.PI / 2)
    } else if (style === 'atelier') {
      if (t < 0.3) rondins(f, x, z, 3, 1.0)
      else if (t < 0.5) planches(f, x, z, 4)
      else if (t < 0.75) { f.tonneau(x, z); if (rnd(k) > 0.5) f.tonneau(x + 0.45, z + 0.1) }
      else f.caisse(x, z)
    } else if (style === 'commerce') {
      if (t < 0.4) { f.caisse(x, z); f.caisse(x + 0.4, z + 0.1); if (rnd(k) > 0.5) f.caisse(x + 0.2, z + 0.05, 0.36, 0.3) }
      else if (t < 0.7) { sac(f, x, z); sac(f, x + 0.3, z + 0.15) }
      else f.tonneau(x, z)
    } else if (style === 'ferme') {
      if (t < 0.35) meule(f, x, z, 0.7)
      else if (t < 0.55) botte(f, x, z)
      else if (t < 0.75) abreuvoir(f, x, z, rnd(k) * 3)
      else animal(f, x, z, rnd(k) * 6, rnd(k + 7) > 0.5 ? 'chevre' : 'mouton')
    } else {
      if (t < 0.4) mannequin(f, x, z)
      else if (t < 0.7) rateliers(f, x, z, 4)
      else f.tonneau(x, z)
    }
  }
}

/** Modèle habituel posé sur son terrain : réduit s'il est trop grand, un peu agrandi (au plus 25 %) s'il est petit ;
 * façade au bord avant du terrain, le reste devient la cour. Sur un petit terrain (maisons), il n'est jamais agrandi. */
function ajuster(g: THREE.Group, b: { id: string; cat: string; shape: string; opt: ShapeOpt }, lot: Lot, seed: number, rnd: Rnd): THREE.Group {
  const bb = new THREE.Box3().setFromObject(g)
  const bw = bb.max.x - bb.min.x, bd = bb.max.z - bb.min.z
  const s = Math.min(lot.w / bw, lot.d / bd, Math.min(lot.w, lot.d) < 3.5 ? 1 : 1.25)
  const dx = -(bb.min.x + bb.max.x) / 2 * s, dz = lot.d / 2 - bb.max.z * s
  const h = new THREE.Group()
  g.scale.setScalar(s); g.position.set(dx, 0, dz)
  h.add(g)
  const R = { x0: bb.min.x * s + dx, x1: bb.max.x * s + dx, z0: bb.min.z * s + dz, z1: bb.max.z * s + dz }
  const f = new Fab(seed)
  cour(f, b, lot, R, rnd)
  fusionner(f.g)
  if (f.g.children.length) h.add(f.g)
  h.userData.smoke = ((g.userData.smoke as THREE.Vector3[] | undefined) ?? []).map(p => p.clone().multiplyScalar(s).add(new THREE.Vector3(dx, 0, dz)))
  h.userData.spin = g.userData.spin ?? []
  // parties pleines : celles du modèle s'il les connaît, sinon le gros de sa boîte
  const pleins = (g.userData.solide as Plein[] | undefined)?.map(r => ({ x: r.x * s + dx, z: r.z * s + dz, w: r.w * s, d: r.d * s }))
    ?? [{ x: (R.x0 + R.x1) / 2, z: (R.z0 + R.z1) / 2, w: (R.x1 - R.x0) * 0.8, d: (R.z1 - R.z0) * 0.8 }]
  h.userData.solide = [...pleins, ...f.solide]
  return h
}

/** Modèle du bâtiment `id` : dédié s'il existe, sinon modèle générique de sa forme.
 * lot : terrain qu'il occupe (en unités du modèle) ; sans terrain, le modèle à sa taille habituelle. */
export function construireBatiment(id: string, seed = 0, lot?: Lot): THREE.Group {
  const b = BI[id]
  if (!b) return new THREE.Group()
  const rnd: Rnd = i => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x) }
  const t = lot && (TERRAINS[id] ?? TERRAINS_FORME[b.shape])
  if (lot && t) {
    const f = new Fab(seed)
    t(f, b.opt, rnd, lot)
    fusionner(f.g)
    f.g.userData.smoke = f.smoke
    f.g.userData.spin = f.spin
    f.g.userData.solide = f.solide
    return f.g
  }
  const m = MODELES[id]
  let g: THREE.Group
  if (!m) g = construireModele(b.shape, b.opt, seed)
  else {
    const f = new Fab(seed)
    m(f, b.opt, rnd)
    fusionner(f.g)
    f.g.userData.smoke = f.smoke
    f.g.userData.spin = f.spin
    f.g.userData.solide = f.solide
    g = f.g
  }
  return lot ? ajuster(g, b, lot, seed, rnd) : g
}

/* ── Chantiers : bâtiment payé, terminé au prochain cycle ── */

const PLAT = new Set(['route', 'place', 'champ', 'vigne', 'ruches', 'arene', 'fosse', 'verger', 'stele', 'etal', 'camp'])

function echelle(f: Fab, x: number, z: number, h: number, rot = 0) {
  f.sous(x, 0, z, rot, a => {
    for (const s of [-1, 1]) a.piece(0.05, h, 0.05, BOIS, s * 0.16, h / 2, 0)
    for (let y = 0.25; y < h - 0.1; y += 0.28) a.piece(0.32, 0.035, 0.04, BOIS_F, 0, y, 0)
  }).rotation.x = -0.22
}
function brouette(f: Fab, x: number, z: number, rot: number, charge: number = MURS.pierre) {
  f.sous(x, 0, z, rot, a => {
    a.box(0.5, 0.2, 0.36, BOIS, 0, 0.22, 0)
    a.box(0.42, 0.08, 0.3, charge, 0, 0.42, 0)
    const r = a.cyl(0.12, 0.12, 0.05, BOIS_F, 0.34, 0.12, 0, 8); r.rotation.x = Math.PI / 2; r.position.y = 0.12
    for (const s of [-1, 1]) a.piece(0.55, 0.04, 0.04, BOIS_F, -0.42, 0.32, s * 0.15).rotation.z = 0.25
  })
}
/** tas de moellons taillés */
function moellons(f: Fab, x: number, z: number, c: number = MURS.pierre) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) f.box(0.3, 0.18, 0.22, j % 2 ? c : fonce(c, 0.88), x - 0.3 + j * 0.32 + i * 0.16, i * 0.18, z)
}
/** échafaudage le long d'un mur : perches, boulins et un plancher par niveau */
function echafaudage(f: Fab, L: number, h: number, x0: number, z0: number, rot: number) {
  f.sous(x0, 0, z0, rot, a => {
    const n = Math.max(2, Math.round(L / 0.9))
    for (let i = 0; i <= n; i++) a.cyl(0.035, 0.045, h, 0x9a7a52, -L / 2 + i * L / n, 0, 0.45, 5)
    for (let y = 0.8; y < h - 0.2; y += 0.8) {
      a.piece(L, 0.05, 0.05, BOIS, 0, y, 0.45)
      for (let i = 0; i <= n; i++) a.piece(0.04, 0.04, 0.5, BOIS_F, -L / 2 + i * L / n, y, 0.22)
      a.box(L * 0.9, 0.04, 0.34, 0xb08a5a, 0, y + 0.02, 0.26)
    }
    // croix de Saint-André pour le contreventement
    const d = a.piece(0.04, Math.hypot(L, h * 0.8), 0.04, BOIS_F, 0, h * 0.42, 0.47); d.rotation.z = Math.atan2(L, h * 0.8)
  })
}

/** lot : terrain du futur bâtiment (en unités du modèle) ; le chantier en occupe toute la surface */
export function construireChantier(id: string, seed = 0, lot?: Lot): THREE.Group {
  const b = BI[id]
  const f = new Fab(seed)
  const rnd: Rnd = i => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x) }
  const W = lot?.w ?? 3.5, D = lot?.d ?? 3.5
  f.sol(W, D, 0x7a6448)
  // piquets et cordeau qui délimitent l'emprise
  const px = W / 2 - 0.15, pz = D / 2 - 0.15
  for (const [x, z] of [[-px, -pz], [px, -pz], [px, pz], [-px, pz]]) f.box(0.06, 0.45, 0.06, BOIS, x, 0, z)
  for (const s of [-1, 1]) { f.box(2 * px, 0.015, 0.015, TOILE, 0, 0.4, s * pz); f.box(0.015, 0.015, 2 * pz, TOILE, s * px, 0.4, 0) }

  if (!b || PLAT.has(b.shape)) {
    // ouvrage au sol : terre retournée sur tout le terrain, matériaux, outils
    const n = Math.max(4, Math.round(W * D / 3))
    for (let i = 0; i < n; i++) f.boule(0.35 + rnd(i) * 0.2, 0x6a5338, (rnd(i + 3) - 0.5) * (W - 1), -0.1, (rnd(i + 7) - 0.5) * (D - 1)).scale.y = 0.5
    moellons(f, 0.6, 0.9)
    planches(f, -0.6, -0.9, 4)
    brouette(f, -0.4, 0.6, 0.6, 0x6a5338)
    sac(f, 1.0, -0.4); sac(f, 1.2, -0.2)
    for (let x = -px + 0.3; x < px; x += 0.8) f.box(0.05, 0.3, 0.05, BOIS, x, 0, -pz + 0.4)
  } else {
    const haut = b.shape === 'tour' || b.shape === 'chapelle' || b.shape === 'moulin' || b.opt.big || b.shape === 'grand'
    // les murs qui montent couvrent l'essentiel du terrain
    const w = Math.max(2.2, Math.min(W - 1.4, W * 0.85)), d = Math.max(1.8, Math.min(D - 1.6, D * 0.8)), h = haut ? 2.4 : 1.6
    const bois = b.opt.mat === 'bois' || b.shape === 'grange'
    f.socle(w + 0.1, d + 0.1, 0.3)
    if (bois) {
      // charpente montée : poteaux, sablières, fermes du toit sans couverture
      const nt = Math.max(3, Math.round(w / 1.3))
      for (let k = 0; k <= nt; k++) for (const z of [-d / 2, d / 2]) f.box(0.12, h, 0.12, BOIS, -w / 2 + k * w / nt, 0.3, z)
      for (const z of [-d / 2, d / 2]) f.box(w + 0.1, 0.12, 0.14, BOIS_F, 0, 0.3 + h, z)
      for (const x of [-w / 2, w / 2]) f.box(0.14, 0.12, d, BOIS_F, x, 0.3 + h, 0)
      for (const x of [-w / 2, 0, w / 2]) for (const s of [-1, 1]) {
        const c = f.piece(0.08, 0.08, d * 0.62, BOIS, x, 0.3 + h + 0.42, s * d * 0.26); c.rotation.x = s * 0.62
      }
      f.box(w + 0.2, 0.1, 0.1, BOIS_F, 0, 0.3 + h + 0.8, 0)
      // un premier pan de planches posé
      f.box(0.9, h * 0.6, 0.06, 0xb08a5a, -w / 3, 0.3, d / 2)
      rondins(f, 0.4, d / 2 + 0.45, 3, 1.4)
    } else {
      // murs qui montent par assises : plus hauts côté nord, une brèche pour la porte au sud
      const c = MURS[b.opt.mat ?? 'pierre']
      const assise = (x: number, z: number, lw: number, ld: number, hh: number) => f.box(lw, hh, ld, c, x, 0.3, z)
      const n = Math.max(5, Math.round(w / 0.55)), nd = Math.max(4, Math.round((d - 0.44) / 0.55))
      for (let i = 0; i < n; i++) {
        const t = -w / 2 + (i + 0.5) * w / n
        assise(t, -d / 2 + 0.11, w / n, 0.22, h * (0.75 + rnd(i) * 0.25))
        if (Math.abs(t) > 0.4) assise(t, d / 2 - 0.11, w / n, 0.22, h * (0.25 + rnd(i + 5) * 0.3))
      }
      for (const s of [-1, 1]) for (let i = 0; i < nd; i++) {
        const t = -d / 2 + 0.22 + (i + 0.5) * (d - 0.44) / nd
        assise(s * (w / 2 - 0.11), t, 0.22, (d - 0.44) / nd, h * (0.35 + (1 - (i / (nd - 1))) * 0.4 + rnd(i + 11 + s) * 0.12))
      }
      f.box(0.9, 0.12, 0.26, CHAINE, 0, 0.3 + h * 0.9, -d / 2 + 0.11)
      echafaudage(f, w, h + 0.4, 0, d / 2, 0)
      echafaudage(f, d, h + 0.2, w / 2, 0, Math.PI / 2)
      moellons(f, -w / 2 + 0.3, d / 2 + 0.45, c)
    }
    echelle(f, -w / 2 - 0.2, 0.6, h + 0.6, Math.PI / 2)
    if (haut) grue(f, w / 2 + 0.05, -d / 2 - 0.1, Math.PI * 0.75)
    planches(f, w / 2 - 0.6, d / 2 + 0.35, 4)
    brouette(f, -w / 2 + 0.1, -d / 2 - 0.25, 0.4)
    sac(f, w / 2 + 0.1, 0.6); sac(f, w / 2 + 0.05, 0.85, 0, 0xb8a27a)
  }
  // panneau du chantier
  f.box(0.06, 0.8, 0.06, BOIS_F, px - 0.2, 0, pz - 0.1)
  f.box(0.5, 0.32, 0.04, 0xc9a86a, px - 0.2, 0.55, pz - 0.07)
  fusionner(f.g)
  f.g.userData.smoke = f.smoke
  f.g.userData.spin = f.spin
  return f.g
}
