import * as THREE from 'three'
import { Fab, matBraise, matEau, matFenetre, fonce, MURS, SOCLE, CHAINE, FER } from './batiments'
import { BOIS, BOIS_F, OR, TOILE, sac, type ModeleTerrain } from './accessoires'

/* Décorations du tableur du MJ : bancs, fontaines, topiaires, lampadaires…
   Chacune occupe un seizième de case (plan.ts) et pose sous elle un carré de gravier :
   celles d'une même case forment ensemble un petit jardin. Elles sont tournées vers le milieu du jardin (+z).
   Mesures en unités du modèle (un promeneur fait environ 1,05 de haut). */

const GRAVIER = 0xcdbf9c, TERRE = 0x6b5438, FEUILLE = 0x3f6e3a, BUIS = 0x3a6633, CYPRES = 0x2d5530
const TERRE_CUITE = 0xa8603a, PIERRE_T = CHAINE, PIERRE_G = MURS.pierre
const FLEURS = [0xe8c33a, 0xd65a8a, 0xf2efe6, 0x8a5ad0, 0xe0763a]
const ROSES = [0xc8324a, 0xe887a0, 0xb02038]

/** sol de gravier sur tout le terrain : les jardins se lisent d'un seul tenant */
function sol(f: Fab, w: number, d: number) {
  f.box(w, 0.025, d, GRAVIER, 0, 0, 0).castShadow = false
}
/** quelques fleurs semées sur un disque (x, z) de rayon r, à la hauteur y */
function fleurs(f: Fab, x: number, y: number, z: number, r: number, n: number, rnd: (i: number) => number, couleurs = FLEURS, taille = 0.045) {
  for (let i = 0; i < n; i++) {
    const a = rnd(i) * Math.PI * 2, d = Math.sqrt(rnd(i + 31)) * r
    f.boule(taille * (0.8 + rnd(i + 57) * 0.5), couleurs[Math.floor(rnd(i + 13) * couleurs.length)], x + Math.cos(a) * d, y + rnd(i + 71) * 0.04, z + Math.sin(a) * d)
  }
}
/** banc en bois : piétement, assise en lattes, dossier côté −z */
function bancBois(f: Fab, L: number) {
  for (const s of [-1, 1]) {
    f.box(0.05, 0.26, 0.24, BOIS_F, s * (L / 2 - 0.08), 0, 0)
    f.box(0.05, 0.3, 0.05, BOIS_F, s * (L / 2 - 0.08), 0.26, -0.1)
  }
  for (const z of [-0.07, 0, 0.07]) f.box(L, 0.03, 0.065, BOIS, 0, 0.26, z)
  for (const y of [0.4, 0.5]) f.box(L, 0.07, 0.025, BOIS, 0, y, -0.11)
}
/** banc en pierre taillée : dalle sur deux blocs ; double : un dossier de pierre */
function bancPierre(f: Fab, L: number, dossier: boolean) {
  for (const s of [-1, 1]) f.box(0.14, 0.22, 0.26, PIERRE_G, s * (L / 2 - 0.12), 0, 0)
  f.box(L, 0.07, 0.32, PIERRE_T, 0, 0.22, 0)
  if (dossier) {
    f.box(L, 0.36, 0.09, PIERRE_T, 0, 0.29, -0.14)
    f.box(L + 0.04, 0.05, 0.12, PIERRE_G, 0, 0.65, -0.14)
  }
}
/** bac de terre cerclé de bois (jardinières) */
function bac(f: Fab, w: number, d: number, h: number, bord = BOIS) {
  f.box(w, h, d, bord, 0, 0, 0)
  f.box(w - 0.06, 0.02, d - 0.06, TERRE, 0, h - 0.01, 0)
  for (const sx of [-1, 1]) f.box(0.06, h + 0.02, 0.06, BOIS_F, sx * (w / 2 - 0.02), 0, d / 2 - 0.02)
}
/** buis taillé : t = 'cone' (pyramide), 'boule', 'ovale' ou 'etages' (boules empilées) ; dans un pot de terre cuite */
function topiaire(f: Fab, t: 'cone' | 'boule' | 'ovale' | 'etages') {
  f.cyl(0.17, 0.13, 0.24, TERRE_CUITE, 0, 0, 0, 8)
  f.cyl(0.19, 0.19, 0.04, fonce(TERRE_CUITE, 0.85), 0, 0.22, 0, 8)
  f.cyl(0.15, 0.15, 0.02, TERRE, 0, 0.24, 0, 8)
  if (t === 'cone') f.cone(0.26, 0.85, BUIS, 0, 0.24, 0, 8, 0)
  else if (t === 'boule') { f.cyl(0.025, 0.025, 0.25, BOIS_F, 0, 0.24, 0, 5); f.boule(0.27, BUIS, 0, 0.72, 0, 1) }
  else if (t === 'ovale') { f.cyl(0.025, 0.025, 0.2, BOIS_F, 0, 0.24, 0, 5); f.boule(0.24, BUIS, 0, 0.78, 0, 1).scale.set(0.9, 1.55, 0.9) }
  else {
    f.cyl(0.025, 0.025, 0.85, BOIS_F, 0, 0.24, 0, 5)
    f.boule(0.22, BUIS, 0, 0.5, 0, 1); f.boule(0.16, BUIS, 0, 0.85, 0, 1); f.boule(0.11, BUIS, 0, 1.12, 0, 1)
  }
}
/** vasque ronde (octogonale) remplie d'eau, posée en y */
function vasque(f: Fab, r: number, h: number, y = 0, c = PIERRE_T) {
  f.cyl(r, r * 0.92, h, c, 0, y, 0, 8)
  const eau = f.cyl(r - 0.07, r - 0.07, 0.02, matEau, 0, y + h - 0.05, 0, 8)
  eau.castShadow = false
  return eau
}
/** eau du jet, partagée par toutes les fontaines */
const matJet = new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.7, roughness: 0.2 })
matJet.userData.partage = true
/** jet d'eau qui retombe dans la vasque */
function jet(f: Fab, y: number, h: number) {
  f.cyl(0.02, 0.03, h, matJet, 0, y, 0, 6).castShadow = false
  f.boule(0.06, matJet, 0, y + h, 0).castShadow = false
}
/** lanterne de lampadaire au bout d'une potence : vitres qui s'allument la nuit */
function lanterneHaute(f: Fab, x: number, y: number, z: number) {
  f.box(0.18, 0.03, 0.18, FER, x, y, z)
  f.box(0.13, 0.2, 0.13, matFenetre, x, y + 0.03, z)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.02, 0.21, 0.02, FER, x + sx * 0.075, y + 0.03, z + sz * 0.075)
  f.cone(0.14, 0.12, FER, x, y + 0.24, z, 4)
}
/** pied de fonte des lampadaires */
function poteau(f: Fab, h: number) {
  f.box(0.18, 0.12, 0.18, SOCLE, 0, 0, 0)
  f.cyl(0.035, 0.05, h, FER, 0, 0.12, 0, 6)
}

export const DECORATIONS: Record<string, ModeleTerrain> = {
  arche_pergola(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    const W = Math.min(0.95, lot.w - 0.2), D = Math.min(0.7, lot.d - 0.2), H = 1.3
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.07, H, 0.07, BOIS, sx * W / 2, 0, sz * D / 2)
    for (const sz of [-1, 1]) f.box(W + 0.25, 0.07, 0.06, BOIS_F, 0, H, sz * D / 2)
    for (let k = 0; k < 5; k++) f.box(0.05, 0.05, D + 0.2, BOIS, -W / 2 + k * W / 4, H + 0.07, 0)
    // vigne grimpante sur deux poteaux et sur le dessus
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) f.boule(0.08, FEUILLE, sx * W / 2, 0.25 + k * 0.28, D / 2 + 0.03 * (k % 2 ? 1 : -1))
    for (let k = 0; k < 7; k++) f.boule(0.09 + rnd(k) * 0.04, FEUILLE, (rnd(k + 9) - 0.5) * W, H + 0.12, (rnd(k + 19) - 0.5) * D)
    fleurs(f, 0, H + 0.15, 0, W * 0.45, 6, rnd, [0x9a5ad0, 0xe887a0])
  },
  arche_florale(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    // arceau de bois couvert de feuillage et de fleurs, deux bacs à ses pieds
    const R = Math.min(0.45, lot.w / 2 - 0.15)
    for (const sx of [-1, 1]) f.box(0.06, 0.8, 0.06, BOIS, sx * R, 0, 0)
    const a = f.tore(R, 0.035, BOIS, 0, 0.8, 0, Math.PI); a.castShadow = true
    for (let k = 0; k <= 10; k++) {
      const t = k / 10 * Math.PI, x = Math.cos(t) * R, y = 0.8 + Math.sin(t) * R
      f.boule(0.07, FEUILLE, x, y, 0)
      if (k % 2 === 0) f.boule(0.045, FLEURS[k % FLEURS.length], x, y + 0.02, 0.06)
    }
    for (const sx of [-1, 1]) for (let y = 0.1; y < 0.8; y += 0.2) f.boule(0.065, FEUILLE, sx * R, y, 0.03)
    for (const sx of [-1, 1]) {
      f.sous(sx * R, 0, 0.18, 0, b => { bac(b, 0.22, 0.18, 0.14); fleurs(b, 0, 0.15, 0, 0.08, 4, rnd) })
    }
  },
  pot_fleur(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    f.vase(0, 0, 1.4, TERRE_CUITE)
    f.boule(0.1, FEUILLE, 0, 0.4, 0)
    fleurs(f, 0, 0.44, 0, 0.09, 7, rnd)
  },
  rosier(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    f.cyl(0.32, 0.34, 0.04, TERRE, 0, 0, 0, 8).castShadow = false
    for (let k = 0; k < 4; k++) f.boule(0.17 + rnd(k) * 0.05, 0x3a6a34, (rnd(k + 3) - 0.5) * 0.25, 0.2 + rnd(k + 5) * 0.12, (rnd(k + 7) - 0.5) * 0.25)
    fleurs(f, 0, 0.35, 0, 0.22, 12, rnd, ROSES, 0.04)
  },
  jardiniere(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    const L = Math.min(0.9, lot.w - 0.2)
    bac(f, L, 0.26, 0.24)
    for (let k = 0; k < 5; k++) f.boule(0.07, FEUILLE, -L / 2 + 0.1 + k * (L - 0.2) / 4, 0.28, 0)
    for (let k = 0; k < 10; k++) f.boule(0.045, FLEURS[k % FLEURS.length], -L / 2 + 0.08 + rnd(k) * (L - 0.16), 0.32 + rnd(k + 3) * 0.05, (rnd(k + 6) - 0.5) * 0.14)
  },
  pilier(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // colonne de pierre taillée : base moulurée, fût, chapiteau
    f.box(0.36, 0.1, 0.36, PIERRE_G, 0, 0, 0)
    f.box(0.3, 0.08, 0.3, PIERRE_T, 0, 0.1, 0)
    f.cyl(0.11, 0.12, 1.1, PIERRE_T, 0, 0.18, 0, 8)
    f.box(0.3, 0.08, 0.3, PIERRE_T, 0, 1.28, 0)
    f.box(0.36, 0.06, 0.36, PIERRE_G, 0, 1.36, 0)
    f.vase(0, 0, 0.9, TERRE_CUITE, 1.42)
    f.plein(0, 0, 0.36, 0.36, 1.4)
  },
  jardiniere_arbre(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    // bac carré de pierre et de bois, un petit arbre au milieu
    f.box(0.62, 0.3, 0.62, PIERRE_G, 0, 0, 0)
    f.box(0.66, 0.05, 0.66, BOIS, 0, 0.3, 0)
    f.box(0.54, 0.02, 0.54, TERRE, 0, 0.33, 0)
    f.cyl(0.04, 0.06, 0.7, BOIS_F, 0, 0.33, 0, 6)
    for (let k = 0; k < 5; k++) f.boule(0.2 + rnd(k) * 0.08, k % 2 ? FEUILLE : fonce(FEUILLE, 0.85), (rnd(k + 2) - 0.5) * 0.3, 1.05 + rnd(k + 4) * 0.25, (rnd(k + 6) - 0.5) * 0.3, 0)
    f.plein(0, 0, 0.62, 0.62)
  },
  tabouret(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    f.cyl(0.13, 0.13, 0.04, BOIS, 0, 0.24, 0, 8)
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3, p = f.cyl(0.018, 0.022, 0.25, BOIS_F, Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, 5); p.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15) }
  },
  banc_bois(f, _o, _r, lot) { sol(f, lot.w, lot.d); bancBois(f, Math.min(0.7, lot.w - 0.2)) },
  banc_bois_double(f, _o, _r, lot) { sol(f, lot.w, lot.d); bancBois(f, Math.min(1.25, lot.w - 0.15)) },
  banc_pierre(f, _o, _r, lot) { sol(f, lot.w, lot.d); bancPierre(f, Math.min(0.75, lot.w - 0.2), false) },
  banc_pierre_double(f, _o, _r, lot) { sol(f, lot.w, lot.d); bancPierre(f, Math.min(1.25, lot.w - 0.15), true) },
  panneau(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // poteau et trois flèches vers des directions différentes
    f.box(0.08, 1.35, 0.08, BOIS_F, 0, 0, 0)
    f.cone(0.07, 0.1, BOIS_F, 0, 1.35, 0, 4)
    for (const [y, a, c] of [[1.15, 0.4, 0xc9a86a], [0.95, -0.9, 0xb89458], [0.75, 2.3, 0xc9a86a]] as const) {
      f.sous(0, y, 0, a, p => {
        p.box(0.45, 0.12, 0.03, c, 0.27, 0, 0.05)
        p.cone(0.085, 0.1, c, 0.53, -0.025, 0.05, 3, 0).rotation.set(0, 0, -Math.PI / 2)
        p.box(0.3, 0.015, 0.005, 0x3a2a1a, 0.25, 0.055, 0.067)
      })
    }
  },
  banniere(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // mât sur un socle de bois, traverse et étendard rouge à liseré doré
    f.box(0.3, 0.08, 0.3, BOIS_F, 0, 0, 0)
    f.cyl(0.03, 0.035, 1.8, BOIS, 0, 0.08, 0, 6)
    f.boule(0.05, OR, 0, 1.9, 0)
    f.box(0.55, 0.04, 0.04, BOIS, 0, 1.7, 0.03)
    f.box(0.48, 0.75, 0.02, 0x8a2430, 0, 0.94, 0.04)
    f.box(0.48, 0.04, 0.025, OR, 0, 0.94, 0.04)
    f.boule(0.08, OR, 0, 1.38, 0.06).scale.set(1, 1, 0.3)
  },
  arche_pierre(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // deux piédroits et un arc en plein cintre, clé de voûte marquée
    const R = Math.min(0.42, lot.w / 2 - 0.2)
    for (const sx of [-1, 1]) {
      f.box(0.22, 0.95, 0.26, PIERRE_T, sx * (R + 0.11), 0, 0)
      f.box(0.28, 0.08, 0.3, PIERRE_G, sx * (R + 0.11), 0, 0)
      f.plein(sx * (R + 0.11), 0, 0.22, 0.26, 1.4)
    }
    for (let k = 0; k <= 8; k++) {
      const t = k / 8 * Math.PI, v = f.box(0.22, 0.14, 0.26, k === 4 ? PIERRE_G : PIERRE_T, Math.cos(t) * (R + 0.11), 0.95 + Math.sin(t) * (R + 0.11) - 0.07, 0)
      v.rotation.z = t - Math.PI / 2
    }
  },
  brasero(f, _o, rnd, lot) {
    sol(f, lot.w, lot.d)
    // socle de pierre, coupe de fer sur trois pieds, braises et flammes
    f.cyl(0.26, 0.3, 0.12, PIERRE_G, 0, 0, 0, 8)
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3, p = f.box(0.035, 0.45, 0.035, FER, Math.cos(a) * 0.14, 0.12, Math.sin(a) * 0.14); p.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2) }
    f.cyl(0.24, 0.12, 0.16, FER, 0, 0.52, 0, 8)
    for (let k = 0; k < 6; k++) f.boule(0.05 + rnd(k) * 0.03, matBraise, (rnd(k + 2) - 0.5) * 0.25, 0.68 + rnd(k + 4) * 0.08, (rnd(k + 6) - 0.5) * 0.25)
    f.cone(0.1, 0.28, 0xffb04a, 0, 0.7, 0, 5).material = matBraise
    f.smoke.push(new THREE.Vector3(0, 1.1, 0))
    f.plein(0, 0, 0.5, 0.5)
  },
  cypres(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    f.cyl(0.24, 0.24, 0.03, TERRE, 0, 0, 0, 8).castShadow = false
    f.cyl(0.04, 0.05, 0.25, BOIS_F, 0, 0, 0, 5)
    f.boule(0.22, CYPRES, 0, 0.55, 0, 1).scale.set(1, 2.2, 1)
    f.cone(0.16, 0.7, CYPRES, 0, 0.95, 0, 7, 0)
    f.plein(0, 0, 0.36, 0.36, 1.6)
  },
  topiaire(f, _o, _r, lot) { sol(f, lot.w, lot.d); topiaire(f, 'etages') },
  topiaire_ronde(f, _o, _r, lot) { sol(f, lot.w, lot.d); topiaire(f, 'boule') },
  topiaire_ovale(f, _o, _r, lot) { sol(f, lot.w, lot.d); topiaire(f, 'ovale') },
  tonneaux(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // trois tonneaux cerclés, un quatrième couché dessus, des sacs de grain
    const tonneau = (x: number, z: number) => {
      f.cyl(0.16, 0.14, 0.42, BOIS, x, 0, z, 10)
      for (const y of [0.06, 0.34]) f.cyl(0.165, 0.165, 0.03, FER, x, y, z, 10)
      f.cyl(0.14, 0.14, 0.01, BOIS_F, x, 0.42, z, 10)
    }
    tonneau(-0.2, -0.05); tonneau(0.15, -0.12); tonneau(-0.02, 0.22)
    const c = f.cyl(0.14, 0.14, 0.38, BOIS, 0, 0, 0, 10); c.rotation.z = Math.PI / 2; c.position.set(-0.03, 0.56, -0.08)
    sac(f, 0.32, 0.22); sac(f, 0.38, 0.0, 0, 0xb8a27a)
  },
  fontaine_petite(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // margelle ronde et un bec d'eau sur une borne
    vasque(f, 0.38, 0.28)
    f.box(0.14, 0.62, 0.14, PIERRE_G, 0, 0, -0.24)
    f.box(0.04, 0.04, 0.12, FER, 0, 0.5, -0.12)
    jet(f, 0.26, 0.24)
    f.plein(0, 0, 0.76, 0.76)
  },
  fontaine_moyenne(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // bassin octogonal, colonne et vasque haute qui déborde
    const R = Math.min(0.72, Math.min(lot.w, lot.d) / 2 - 0.08)
    vasque(f, R, 0.3)
    f.cyl(0.08, 0.1, 0.55, PIERRE_T, 0, 0.25, 0, 8)
    vasque(f, 0.28, 0.1, 0.8)
    jet(f, 0.9, 0.22)
    f.plein(0, 0, R * 2, R * 2)
  },
  fontaine_grande(f, _o, rnd, lot) {
    // place pavée, grand bassin, deux vasques étagées et un fleuron ; bancs et pots autour
    f.box(lot.w, 0.03, lot.d, 0xb8ad94, 0, 0, 0).castShadow = false
    const R = Math.min(1.35, Math.min(lot.w, lot.d) / 2 - 0.35)
    f.cyl(R + 0.12, R + 0.15, 0.06, PIERRE_G, 0, 0, 0, 12)
    vasque(f, R, 0.38, 0.04)
    f.cyl(0.14, 0.18, 0.7, PIERRE_T, 0, 0.3, 0, 8)
    vasque(f, 0.55, 0.12, 1.0)
    f.cyl(0.07, 0.09, 0.4, PIERRE_T, 0, 1.1, 0, 8)
    vasque(f, 0.28, 0.08, 1.5)
    f.boule(0.08, PIERRE_T, 0, 1.66, 0)
    jet(f, 1.7, 0.18)
    f.plein(0, 0, (R + 0.15) * 2, (R + 0.15) * 2)
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const px = x * (lot.w / 2 - 0.25), pz = z * (lot.d / 2 - 0.25)
      if (Math.hypot(px, pz) < R + 0.4) continue
      f.vase(px, pz, 1.2, TERRE_CUITE)
      fleurs(f, px, 0.36, pz, 0.07, 4, i => rnd(i + x * 10 + z * 20))
    }
  },
  lampadaire(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    poteau(f, 1.75)
    f.box(0.28, 0.03, 0.03, FER, 0.1, 1.82, 0)
    lanterneHaute(f, 0.2, 1.6, 0)
    f.box(0.02, 0.1, 0.02, FER, 0.2, 1.75, 0)
  },
  lampadaire_double(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    poteau(f, 1.95)
    f.box(0.7, 0.04, 0.04, FER, 0, 1.9, 0)
    f.boule(0.05, FER, 0, 2.07, 0)
    for (const sx of [-1, 1]) {
      f.box(0.02, 0.12, 0.02, FER, sx * 0.3, 1.8, 0)
      lanterneHaute(f, sx * 0.3, 1.58, 0)
    }
  },
  cloture(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // un pan de clôture en bois au fond du terrain (le jardin s'en trouve entouré)
    const L = lot.w - 0.1, z = -lot.d / 2 + 0.12, n = Math.max(2, Math.round(L / 0.45))
    for (let i = 0; i <= n; i++) { f.box(0.07, 0.55, 0.07, BOIS, -L / 2 + i * L / n, 0, z); f.cone(0.05, 0.08, BOIS, -L / 2 + i * L / n, 0.55, z, 4) }
    for (const y of [0.18, 0.42]) f.box(L, 0.05, 0.04, BOIS_F, 0, y, z + 0.04)
    f.plein(0, z, L, 0.12)
  },
  cloture_corde(f, _o, _r, lot) {
    sol(f, lot.w, lot.d)
    // potelets et corde qui pend entre eux, au fond du terrain
    const L = lot.w - 0.1, z = -lot.d / 2 + 0.12, n = Math.max(2, Math.round(L / 0.5))
    for (let i = 0; i <= n; i++) { f.cyl(0.035, 0.04, 0.5, BOIS, -L / 2 + i * L / n, 0, z, 6); f.boule(0.04, BOIS_F, -L / 2 + i * L / n, 0.5, z) }
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + i * L / n, pas = L / n
      for (const [t, y] of [[0.25, 0.37], [0.5, 0.34], [0.75, 0.37]] as const) {
        const c = f.box(pas / 3 + 0.02, 0.022, 0.022, TOILE, a + pas * t, y, z)
        c.rotation.z = t === 0.25 ? -0.25 : t === 0.75 ? 0.25 : 0
      }
    }
  },
}

/** chantier d'une décoration : piquets, cordeau et quelques matériaux, à sa petite taille */
export function chantierDeco(f: Fab, w: number, d: number) {
  f.box(w, 0.02, d, 0x8a7356, 0, 0, 0).castShadow = false
  const px = w / 2 - 0.1, pz = d / 2 - 0.1
  for (const [x, z] of [[-px, -pz], [px, -pz], [px, pz], [-px, pz]]) f.box(0.04, 0.3, 0.04, BOIS, x, 0, z)
  for (const s of [-1, 1]) { f.box(2 * px, 0.012, 0.012, TOILE, 0, 0.27, s * pz); f.box(0.012, 0.012, 2 * pz, TOILE, s * px, 0.27, 0) }
  f.box(0.5, 0.04, 0.12, 0xb08a5a, -0.1, 0, 0.05); f.box(0.5, 0.04, 0.12, 0xa07a4a, -0.08, 0.04, 0.08)
  sac(f, 0.2, -0.15)
}
