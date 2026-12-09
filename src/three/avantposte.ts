import * as THREE from 'three'
import { Fab, matBraise, matEau, MURS, TOITS, SOCLE, FER, COULEUR_MINERAI } from './batiments'
import { BOIS, BOIS_F, TOILE, OR, NOIR, PAILLE, sac, tente, rondins, lanterne, rocher, charrette, tablee, cloture, hangar, appentis, abreuvoir, animal, drapeauMat, type ModeleTerrain, type Rnd } from './accessoires'

/* Avant-poste minier : camp de montagne dans la clairière du gisement d'or (carte.ts, plan.ts).
   Pierre sèche et toits d'ardoise, bois brut, tentes ; façade vers +z, tournée vers le milieu du camp.
   Mesures en unités du modèle (un promeneur fait environ 1,05 de haut ; une case du plan fait environ 6,5). */

/** terre battue (enneigée l'hiver, voir batiments.ts), roche, minerai */
const TERRE = 0x7d5f37, ROC = 0x7d7a72, ROC2 = 0x6c6962, MINERAI = 0x4f4a44
const TOILES = [0xcdb88d, 0xd9cfb5, 0xb8a27a, 0xc2b28e]
const CHAMPIGNONS = [0xc89a6a, 0xe8e0cc, 0xa8743f]
const ARDOISE = TOITS.ardoise

/** cour de terre battue sous tout le terrain */
function cour(f: Fab, w: number, d: number) { f.sol(w - 0.3, d - 0.3, TERRE) }

interface Logis { w: number; d: number; h: number; x?: number; z?: number; hr?: number; porte?: number | null; fen?: number[]; chem?: number; bois?: boolean; toit?: number }
/** logis de pierre sèche (ou de planches) au toit d'ardoise, façade vers +z ; renvoie le haut des murs */
function logis(f: Fab, o: Logis) {
  const x = o.x ?? 0, z = o.z ?? 0, y0 = 0.25, mur = o.bois ? MURS.bois : MURS.pierre
  f.socle(o.w + 0.12, o.d + 0.12, y0, x, z)
  f.box(o.w, o.h, o.d, mur, x, y0, z)
  if (o.bois) f.planches(o.w, o.h, o.d, y0, x, z); else f.chainage(o.w, o.h, o.d, y0, x, z)
  f.plein(x, z, o.w + 0.15, o.d + 0.15)
  const hr = o.hr ?? o.d * 0.62
  f.toit(o.w + 0.4, o.d + 0.5, hr, o.toit ?? ARDOISE, x, y0 + o.h, z, mur)
  if (o.porte !== null) f.porte(x + (o.porte ?? 0), z + o.d / 2 + 0.01, 0.55, 1.15, 'z', y0)
  for (const u of o.fen ?? []) f.fenetre(x + u, y0 + 0.65, z + o.d / 2 + 0.01, 0.34, 0.4)
  if (o.chem != null) f.cheminee(x + o.chem, y0 + o.h, z - o.d * 0.22, hr + 0.45)
  return y0 + o.h
}
/** râtelier d'outils de mineur : pioches et pelles appuyées sur une barre */
function ratelierOutils(f: Fab, x: number, z: number, n = 4) {
  for (const s of [-1, 1]) f.box(0.06, 0.9, 0.06, BOIS_F, x + s * 0.5, 0, z)
  f.box(1.1, 0.05, 0.05, BOIS, x, 0.85, z)
  for (let i = 0; i < n; i++) {
    const u = x - 0.36 + i * 0.72 / (n - 1)
    f.box(0.035, 0.86, 0.035, BOIS, u, 0, z + 0.1).rotation.x = -0.12
    if (i % 2) f.piece(0.36, 0.05, 0.05, FER, u, 0.85, z + 0.05)
    else f.box(0.15, 0.2, 0.03, FER, u, 0.02, z + 0.16)
  }
}
/** tas de minerai sombre, pailleté d'or */
function tasMinerai(f: Fab, x: number, z: number, r: number, rnd: Rnd, k = 0, pailles = 5, eclat = OR) {
  f.cone(r, r * 0.65, MINERAI, x, 0, z, 7, rnd(k) * 3)
  for (let i = 0; i < 5; i++) {
    const a = rnd(k + i + 1) * Math.PI * 2, d = r * (0.75 + rnd(k + i + 9) * 0.3)
    rocher(f, x + Math.cos(a) * d, 0.08, z + Math.sin(a) * d, 0.1 + rnd(k + i + 3) * 0.08, ROC2)
  }
  for (let i = 0; i < pailles; i++) {
    const a = rnd(k + i + 20) * Math.PI * 2, d = r * rnd(k + i + 27) * 0.6
    f.boule(0.05, eclat, x + Math.cos(a) * d, r * 0.65 * (1 - d / r) - 0.02, z + Math.sin(a) * d)
  }
}
/** wagonnet sur rails (roule le long de z), plein de minerai */
function wagonnet(f: Fab, x: number, z: number, rot = 0, plein = true, eclat = OR) {
  f.sous(x, 0, z, rot, a => {
    a.box(0.5, 0.34, 0.72, 0x6b4a2e, 0, 0.17, 0)
    for (const s of [-1, 1]) a.box(0.54, 0.05, 0.05, FER, 0, 0.47, s * 0.35)
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const r = a.cyl(0.1, 0.1, 0.05, FER, s * 0.27, 0, t * 0.22, 8); r.rotation.z = Math.PI / 2; r.position.y = 0.1 }
    if (plein) { a.cone(0.3, 0.18, MINERAI, 0, 0.5, 0, 6, 0); a.boule(0.05, eclat, 0.06, 0.6, 0.04); a.boule(0.04, eclat, -0.1, 0.56, -0.08) }
  })
}
/** voie de rails le long de z, de z0 à z1, en x */
function rails(f: Fab, x: number, z0: number, z1: number) {
  const a = Math.min(z0, z1), L = Math.abs(z1 - z0)
  for (let t = 0.2; t < L; t += 0.45) f.box(0.72, 0.05, 0.12, BOIS_F, x, 0.01, a + t)
  for (const s of [-1, 1]) f.box(0.04, 0.05, L, FER, x + s * 0.27, 0.06, a + L / 2)
}
/** feu entouré de pierres, qui fume */
function feu(f: Fab, x: number, z: number, r = 0.42) {
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; rocher(f, x + Math.cos(a) * r, 0.06, z + Math.sin(a) * r, 0.1, ROC) }
  for (let i = 0; i < 3; i++) { const b = f.cyl(0.05, 0.05, r * 1.4, BOIS_F, x, 0, z, 5); b.rotation.set(Math.PI / 2, 0, i * 2.1); b.position.y = 0.08 }
  f.box(r * 0.9, 0.08, r * 0.9, matBraise, x, 0.04, z)
  f.smoke.push(new THREE.Vector3(x, 0.4, z))
}
/** rondin couché qui sert de banc, dans la direction rot (0 : le long de x) */
function rondinBanc(f: Fab, x: number, z: number, rot: number, L = 1.1) {
  const b = f.cyl(0.13, 0.13, L, 0x7c5533, x, 0, z, 7); b.rotation.set(0, rot, Math.PI / 2); b.position.y = 0.13
}
/** champignon : pied clair et chapeau */
function champignon(f: Fab, x: number, y: number, z: number, s: number, c: number) {
  f.cyl(0.03 * s, 0.035 * s, 0.1 * s, 0xefe6d2, x, y, z, 5)
  f.dome(0.085 * s, c, x, y + 0.09 * s, z, 7)
}
/** bûche moussue couverte de champignons */
function bucheChampignons(f: Fab, x: number, z: number, rot: number, rnd: Rnd, k: number) {
  f.sous(x, 0, z, rot, a => {
    const b = a.cyl(0.16, 0.17, 1.2, 0x5c4128, 0, 0, 0, 8); b.rotation.z = Math.PI / 2; b.position.y = 0.17
    for (let i = 0; i < 6; i++) champignon(a, -0.5 + i * 0.2, 0.28 + rnd(k + i) * 0.04, (rnd(k + i + 7) - 0.5) * 0.18, 0.8 + rnd(k + i + 3) * 0.6, CHAMPIGNONS[i % 3])
  })
}
/** sapins au bord du terrain, pour l'air de montagne */
function sapins(f: Fab, pts: [number, number, number][]) { for (const [x, z, s] of pts) f.sapin(x, z, s) }
/** entrée de galerie boisée dans un massif de roche : bouche en (x, z), roche derrière (vers −z) */
function galerie(f: Fab, x: number, z: number, R: number, H: number, rnd: Rnd) {
  // massif : deux cônes de roche décalés (le pied du premier affleure à la bouche) et des blocs éboulés
  const zc = z - R * 0.95
  f.cone(R, H, ROC, x, 0, zc, 6, 0.4)
  f.cone(R * 0.75, H * 0.8, ROC2, x + R * 0.55, 0, zc - R * 0.25, 6, 1.1)
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * (0.08 + 0.84 * i / 7), d = R * (0.9 + rnd(i + 40) * 0.2)
    rocher(f, x - Math.cos(a) * d, 0.15 + rnd(i + 44) * 0.3, zc + Math.sin(a) * d * 0.55, 0.35 + rnd(i + 48) * 0.45, i % 2 ? ROC : ROC2)
  }
  f.plein(x, zc, R * 1.7, R * 1.5)
  // bouche : coffrage de planches qui s'enfonce dans la roche, cadre (deux montants, un chapeau), le noir de la galerie
  f.box(1.0, 1.35, 1.2, NOIR, x, 0, z - 0.6)
  for (const s of [-1, 1]) {
    f.box(0.16, 1.45, 0.16, BOIS_F, x + s * 0.58, 0, z)
    f.box(0.1, 1.4, 1.3, BOIS, x + s * 0.6, 0, z - 0.7)
  }
  f.box(1.45, 0.18, 0.2, BOIS_F, x, 1.42, z)
  f.box(1.4, 0.1, 1.5, BOIS, x, 1.5, z - 0.6)
  lanterne(f, x + 0.66, 1.3, z - 0.05)
}

export const AVANT_POSTE: Record<string, ModeleTerrain> = {
  mine_or(f, o, rnd, lot) {
    // galerie ouverte dans la pente, rails et wagonnets jusqu'au tas de minerai, terril, appentis à outils ;
    // le minerai brille de la couleur de son gisement précieux (or, argent, jade…)
    const W = lot.w, D = lot.d, eclat = COULEUR_MINERAI[o.minerai ?? 'minerai_or'] ?? OR
    cour(f, W, D)
    const zb = -D / 2 + Math.min(4.2, D * 0.45)
    galerie(f, -W * 0.08, zb, Math.min(3.6, W * 0.3), Math.min(4.2, D * 0.36), rnd)
    rails(f, -W * 0.08, zb, D / 2 - 1.2)
    wagonnet(f, -W * 0.08, zb + 1.6, 0, true, eclat)
    wagonnet(f, -W * 0.08, D / 2 - 2.0, 0, true, eclat)
    tasMinerai(f, W / 2 - 2.2, D / 2 - 2.4, 1.1, rnd, 60, 14, eclat)
    tasMinerai(f, W / 2 - 3.6, D / 2 - 1.6, 0.7, rnd, 80, 8, eclat)
    // gros éclats du minerai sur les tas, et veines dans la roche autour de la bouche de la galerie
    for (let i = 0; i < 7; i++) {
      const [cx, cz, r] = i < 4 ? [W / 2 - 2.2, D / 2 - 2.4, 1.1] : [W / 2 - 3.6, D / 2 - 1.6, 0.7]
      const a = rnd(i + 120) * Math.PI * 2, d = r * (0.35 + rnd(i + 130) * 0.55)
      f.boule(0.14 + rnd(i + 140) * 0.1, eclat, cx + Math.cos(a) * d, r * 0.65 * (1 - d / r) + 0.05, cz + Math.sin(a) * d, 0)
    }
    for (const [dx, y, r] of [[-1.15, 0.9, 0.5], [1.2, 1.3, -0.4], [-0.9, 1.9, 0.2], [0.8, 0.5, 0.9]]) {
      const v = f.box(0.55, 0.12, 0.14, eclat, -W * 0.08 + dx, y, zb - 0.45); v.rotation.set(0.2, 0.3, r)
    }
    // terril de déblais gris, à côté de la galerie
    f.cone(1.6, 1.3, ROC2, W / 2 - 2.2, 0, zb - 0.2, 8, 0.3)
    appentis(f, -W / 2 + 1.9, 0.6, 2.4, 1.6, 1.7, 1.2, ARDOISE)
    ratelierOutils(f, -W / 2 + 1.9, 0.0)
    for (const [x, z] of [[-W / 2 + 1.2, 1.0], [-W / 2 + 2.6, 1.1]]) f.caisse(x, z)
    f.tonneau(-W / 2 + 1.5, D / 2 - 1.4)
    for (let i = 0; i < 3; i++) sac(f, -W / 2 + 2.4 + i * 0.3, D / 2 - 1.2, 0, 0x8a7a5a)
    drapeauMat(f, W * 0.08 + 1.4, zb + 0.6, 2.4, 0xc9a227)
  },
  campement(f, _o, rnd, lot) {
    // tentes en cercle autour d'un feu, linge qui sèche, caisses et sacs ; provisoire
    const W = lot.w, D = lot.d, R = Math.min(W, D) * 0.31
    cour(f, W, D)
    feu(f, 0, 0)
    // bancs de rondins autour du feu, tangents au cercle
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; rondinBanc(f, Math.cos(a) * 1.3, Math.sin(a) * 1.3, -a + Math.PI / 2, 1.0) }
    const n = 8
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2
      if (Math.abs(Math.sin(a) - 1) < 0.1) continue // l'entrée du camp, côté +z
      const x = Math.cos(a) * R, z = Math.sin(a) * R
      tente(f, x, z, 1.15, 2.0, TOILES[i % TOILES.length], TOILE)
      f.plein(x, z, 1.8, 1.8)
    }
    // corde à linge
    const xl = W / 2 - 1.2
    for (const z of [-1.2, 1.2]) f.box(0.06, 1.3, 0.06, BOIS_F, xl, 0, z)
    f.box(0.02, 0.02, 2.4, TOILE, xl, 1.22, 0)
    for (let k = 0; k < 4; k++) f.box(0.03, 0.4, 0.3, [0x9a4a3a, 0xd8d0bc, 0x5a6a8a, 0x8a7a5a][k], xl, 0.82, -0.8 + k * 0.52)
    for (const [x, z] of [[-W / 2 + 1.1, D / 2 - 1.0], [-W / 2 + 1.5, D / 2 - 1.3]]) f.caisse(x, z)
    for (let i = 0; i < 3; i++) sac(f, W / 2 - 1.3 + i * 0.3, D / 2 - 1.1)
    rondins(f, -W / 2 + 1.4, -D / 2 + 1.2, 3, 1.4)
    f.tonneau(W / 2 - 1.0, -D / 2 + 1.0)
    sapins(f, [[-W / 2 + 0.6, -D / 2 + 0.6, 1.2], [W / 2 - 0.6, -D / 2 + 2.6, 1.0]])
  },
  depot_ap(f, _o, rnd, lot) {
    // grand hangar ouvert sur le minerai trié, caisses et bennes, bascule, charrette ; cour close
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const hw = Math.min(6.4, W - 2), hd = 3.2, hz = -D / 2 + 2.4
    hangar(f, 0, hz, hw, hd, 2.0, ARDOISE, 2.0)
    f.plein(0, hz, hw, 0.3)
    for (let i = 0; i < 3; i++) tasMinerai(f, -hw / 2 + 1.1 + i * (hw - 2.2) / 2, hz - 0.3, 0.8, rnd, i * 17, i === 1 ? 6 : 2)
    // bennes de bois pleines de minerai, alignées devant le hangar
    for (let i = 0; i < 3; i++) {
      const x = -1.6 + i * 1.6, z = hz + hd / 2 + 1.0
      f.box(1.0, 0.5, 0.7, 0x6b4a2e, x, 0, z)
      f.box(0.9, 0.06, 0.6, MINERAI, x, 0.47, z)
      if (i !== 1) f.boule(0.05, OR, x + 0.2, 0.53, z)
    }
    // bascule : plateau, potence et fléau
    const bx = W / 2 - 1.8, bz = 0.8
    f.box(0.9, 0.12, 0.9, BOIS_F, bx, 0, bz); f.box(0.08, 1.4, 0.08, FER, bx - 0.5, 0, bz); f.box(0.7, 0.05, 0.05, FER, bx - 0.25, 1.38, bz)
    // bureau du peseur, étais de mine en tas, voie de wagonnets jusqu'au hangar
    logis(f, { w: 2.0, d: 1.6, h: 1.5, x: -W / 2 + 1.9, z: 0.2, porte: 0.3, fen: [-0.5], bois: true, hr: 1.0 })
    rondins(f, W / 2 - 2.0, -0.9, 3, 1.8)
    rails(f, 3.2, hz + hd / 2 - 0.4, D / 2 - 2.6)
    wagonnet(f, 3.2, hz + hd / 2 + 0.6); wagonnet(f, 3.2, D / 2 - 3.4, 0, false)
    charrette(f, -W / 2 + 2.0, D / 2 - 2.0, 0.3, MINERAI)
    for (let i = 0; i < 4; i++) sac(f, W / 2 - 2.6 + i * 0.3, D / 2 - 1.6, 0, 0x8a7a5a)
    for (const [x, z, y] of [[W / 2 - 1.2, D / 2 - 1.2, 0], [W / 2 - 1.6, D / 2 - 1.1, 0], [W / 2 - 1.4, D / 2 - 1.15, 0.36]]) f.caisse(x, z, y)
    cloture(f, -W / 2 + 0.4, -D / 2 + 0.4, W / 2 - 0.4, D / 2 - 0.4, true)
  },
  outils_minage(f, _o, _r, lot) {
    // forge de pierre et son appentis : enclume, foyer, meule à aiguiser, râteliers de pioches
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const lw = Math.min(3.0, W - 2.4), lz = -D / 2 + 1.6
    logis(f, { w: lw, d: 2.2, h: 1.7, x: -W / 2 + 0.6 + lw / 2, z: lz, porte: -0.5, fen: [0.6], chem: lw / 2 - 0.4 })
    const ax = W / 2 - 1.5, az = lz + 0.2
    appentis(f, ax, az, 2.0, 1.8, 1.9, 1.4, ARDOISE)
    // foyer de forge (braises, fumée) et enclume sur son billot
    f.box(0.9, 0.7, 0.7, SOCLE, ax - 0.4, 0, az - 0.4); f.box(0.6, 0.06, 0.45, matBraise, ax - 0.4, 0.7, az - 0.4)
    f.smoke.push(new THREE.Vector3(ax - 0.4, 1.0, az - 0.4))
    f.cyl(0.2, 0.22, 0.45, BOIS_F, ax + 0.5, 0, az + 0.3, 8); f.box(0.42, 0.16, 0.18, FER, ax + 0.5, 0.45, az + 0.3)
    // meule à aiguiser
    const m = f.cyl(0.32, 0.32, 0.12, 0xa8a294, 0.4, 0, D / 2 - 1.6, 12); m.rotation.x = Math.PI / 2; m.position.y = 0.55
    for (const s of [-1, 1]) f.box(0.06, 0.6, 0.06, BOIS_F, 0.4, 0, D / 2 - 1.6 + s * 0.12)
    ratelierOutils(f, -W / 2 + 1.4, D / 2 - 1.3, 5)
    ratelierOutils(f, -W / 2 + 2.7, D / 2 - 1.3, 4)
    f.tonneau(W / 2 - 0.9, D / 2 - 1.0)
    // manches de pioche en fagot, barres de fer
    for (let i = 0; i < 5; i++) f.box(0.05, 0.05, 1.1, BOIS, W / 2 - 1.8 + i * 0.07, 0.03, D / 2 - 1.3)
    for (let i = 0; i < 3; i++) f.box(0.07, 0.06, 0.9, FER, W / 2 - 2.4 + i * 0.1, 0.03, D / 2 - 1.3)
  },
  ferme_champignons(f, _o, rnd, lot) {
    // galerie obscure où poussent les champignons ; bûches ensemencées, cagettes de récolte
    const W = lot.w, D = lot.d
    cour(f, W, D)
    galerie(f, -W * 0.12, -D / 2 + 2.4, Math.min(2.2, W * 0.3), 2.4, rnd)
    for (let i = 0; i < 3; i++) bucheChampignons(f, W / 2 - 1.6, -0.6 + i * 0.75, 0, rnd, i * 11)
    for (let i = 0; i < 2; i++) bucheChampignons(f, -W / 2 + 1.4, 0.4 + i * 0.75, 0, rnd, 40 + i * 11)
    // cagettes pleines devant la galerie
    for (let i = 0; i < 3; i++) {
      const x = -0.9 + i * 0.6, z = D / 2 - 1.4
      f.box(0.5, 0.18, 0.36, 0xa07a4a, x, 0, z)
      for (let k = 0; k < 4; k++) f.dome(0.07, CHAMPIGNONS[(i + k) % 3], x - 0.15 + (k % 2) * 0.3, 0.18, z - 0.08 + Math.floor(k / 2) * 0.16, 6)
    }
    // claie de séchage
    for (const s of [-1, 1]) f.box(0.05, 0.8, 0.05, BOIS_F, W / 2 - 1.4 + s * 0.5, 0, D / 2 - 1.2)
    f.box(1.1, 0.04, 0.5, BOIS, W / 2 - 1.4, 0.78, D / 2 - 1.2)
    for (let k = 0; k < 6; k++) f.dome(0.06, CHAMPIGNONS[k % 3], W / 2 - 1.8 + (k % 3) * 0.4, 0.82, D / 2 - 1.35 + Math.floor(k / 3) * 0.3, 6)
    f.tonneau(-W / 2 + 0.9, D / 2 - 1.0)
  },
  camp_chasse(f, _o, _r, lot) {
    // cabane de rondins au toit de chaume ; peaux tendues sur leurs cadres, fumoir à viande, feu, râtelier d'arcs
    const W = lot.w, D = lot.d, cx = -W / 2 + 1.7, cz = -D / 2 + 1.4
    cour(f, W, D)
    f.box(2.6, 1.6, 1.9, MURS.bois, cx, 0, cz); f.planches(2.6, 1.6, 1.9, 0, cx, cz); f.plein(cx, cz, 2.6, 1.9)
    f.gable(3.0, 2.4, 1.1, TOITS.chaume, cx, 1.6, cz, MURS.bois)
    f.porte(cx + 0.4, cz + 0.96, 0.55, 1.15); f.fenetre(cx - 0.7, 0.75, cz + 0.96, 0.36, 0.36)
    // bois de cerf au-dessus de la porte
    for (const s of [-1, 1]) { f.piece(0.04, 0.35, 0.04, 0xe0d2b0, cx + 0.4 + s * 0.12, 1.5, cz + 1.0).rotation.z = s * 0.5; f.piece(0.03, 0.18, 0.03, 0xe0d2b0, cx + 0.4 + s * 0.22, 1.67, cz + 1.0).rotation.z = -s * 0.2 }
    // cadres à peaux
    for (let k = 0; k < 2; k++) {
      const x = W / 2 - 1.2, z = -0.9 + k * 1.3
      for (const s of [-1, 1]) f.box(0.06, 1.3, 0.06, BOIS_F, x, 0, z + s * 0.45)
      f.box(0.05, 0.05, 1.0, BOIS_F, x, 1.25, z); f.box(0.05, 0.05, 1.0, BOIS_F, x, 0.25, z)
      f.box(0.02, 0.85, 0.75, [0x8a6a48, 0x6b4a2e][k], x, 0.35, z)
    }
    // fumoir : chevalet de perches où pendent des quartiers de viande, sur un feu couvant
    const fx = 0.3, fz = D / 2 - 1.5
    for (const s of [-1, 1]) for (const t of [-1, 1]) f.box(0.05, 1.25, 0.05, BOIS_F, fx + s * 0.5, 0, fz + t * 0.3)
    f.box(1.1, 0.05, 0.05, BOIS_F, fx, 1.2, fz)
    for (let k = 0; k < 3; k++) f.boule(0.11, 0x8a3a2a, fx - 0.3 + k * 0.3, 0.95, fz).scale.set(0.8, 1.5, 0.8)
    feu(f, fx, fz, 0.3)
    // râtelier d'arcs et de lances
    for (const s of [-1, 1]) f.box(0.06, 1.0, 0.06, BOIS_F, -W / 2 + 1.2 + s * 0.45, 0, D / 2 - 0.9)
    f.box(1.0, 0.05, 0.05, BOIS, -W / 2 + 1.2, 0.9, D / 2 - 0.9)
    for (let i = 0; i < 4; i++) { const t = f.tore(0.4, 0.02, BOIS, -W / 2 + 0.9 + i * 0.2, 0.55, D / 2 - 0.85, Math.PI * 0.9); t.rotation.set(0, Math.PI / 2, Math.PI * 0.55) }
    sapins(f, [[W / 2 - 0.6, D / 2 - 0.6, 1.1], [-W / 2 + 0.5, 0.6, 0.9]])
  },
  puits_source(f) {
    // margelle de pierre sur la source, toit de bois, seau ; le trop-plein coule dans une auge
    f.cyl(0.55, 0.6, 0.6, SOCLE, 0, 0, 0, 10); f.plein(0, 0, 1.2, 1.2)
    f.cyl(0.42, 0.42, 0.02, matEau, 0, 0.56, 0, 10)
    for (const s of [-1, 1]) f.box(0.1, 1.5, 0.1, BOIS_F, s * 0.55, 0, 0)
    f.box(1.25, 0.08, 0.08, BOIS_F, 0, 1.35, 0)
    f.gable(1.4, 1.1, 0.45, ARDOISE, 0, 1.5, 0, BOIS_F)
    f.cyl(0.11, 0.09, 0.18, BOIS, 0.15, 0.62, 0.62, 8)
    abreuvoir(f, 0, 0.95)
  },
  reserve_vivres(f, _o, _r, lot) {
    // grenier de pierre sur un haut soubassement, pour l'hiver ; tonneaux, sacs, caisses, jambons qui sèchent
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const lw = Math.min(3.4, W - 1.8), z = -D / 2 + 1.6
    const h = logis(f, { w: lw, d: 2.4, h: 1.9, z, porte: 0, fen: [], hr: 1.4 })
    f.fenetre(-lw / 2 + 0.5, h - 0.6, z + 1.21, 0.24, 0.24); f.fenetre(lw / 2 - 0.5, h - 0.6, z + 1.21, 0.24, 0.24)
    // perche à jambons sous le débord
    f.box(lw * 0.6, 0.04, 0.04, BOIS_F, 0.9, h - 0.15, z + 1.45)
    for (let k = 0; k < 3; k++) f.boule(0.1, 0x9a4a32, 0.5 + k * 0.4, h - 0.45, z + 1.45).scale.set(0.8, 1.6, 0.8)
    for (const [x, zz] of [[-W / 2 + 1.0, D / 2 - 1.2], [-W / 2 + 1.5, D / 2 - 1.0], [-W / 2 + 1.2, D / 2 - 1.7]]) f.tonneau(x, zz)
    for (let i = 0; i < 5; i++) sac(f, 0.2 + i * 0.32, D / 2 - 1.3, 0, i % 2 ? 0xc9b48a : 0xb8a27a)
    for (const [x, zz, y] of [[W / 2 - 1.1, D / 2 - 1.2, 0], [W / 2 - 1.5, D / 2 - 1.2, 0], [W / 2 - 1.3, D / 2 - 1.2, 0.36]]) f.caisse(x, zz, y)
    rondins(f, W / 2 - 1.0, z, 3, 1.2)
  },
  feu_camp(f) {
    // grand foyer de pierres, chaudron sur trépied, bancs de rondins tout autour
    feu(f, 0, 0, 0.5)
    // trépied : trois perches qui se rejoignent au-dessus du chaudron
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, b = f.box(0.05, 1.3, 0.05, BOIS_F, Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38); b.rotation.set(-Math.sin(a) * 0.52, 0, Math.cos(a) * 0.52) }
    f.cyl(0.24, 0.2, 0.3, FER, 0, 0.45, 0, 10)
    f.box(0.02, 0.35, 0.02, FER, 0, 0.75, 0)
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; rondinBanc(f, Math.cos(a) * 1.15, Math.sin(a) * 1.15, -a + Math.PI / 2, 0.9) }
    rondins(f, 0.9, -1.15, 2, 0.8)
  },
  infirmerie_ap(f, _o, _r, lot) {
    // salle de planches au toit d'ardoise ; sous l'auvent de toile, des couchettes ; plantes qui sèchent
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const lw = Math.min(3.4, W - 2), z = -D / 2 + 1.6
    logis(f, { w: lw, d: 2.2, h: 1.7, z, porte: 0, fen: [-1.0, 1.0], chem: -lw / 2 + 0.5, bois: true })
    // auvent de toile sur perches, devant la façade, et deux couchettes
    const az = z + 1.1
    for (const s of [-1, 1]) f.box(0.06, 1.3, 0.06, BOIS_F, s * lw / 2, 0, az + 1.6)
    const t = f.piece(lw + 0.2, 0.04, 1.7, TOILE, 0, 1.55, az + 0.8); t.rotation.x = 0.22
    for (const s of [-1, 1]) {
      const x = s * 0.9
      f.box(0.6, 0.3, 1.2, BOIS, x, 0, az + 0.9); f.box(0.55, 0.08, 1.1, 0xe8e2d6, x, 0.3, az + 0.9); f.box(0.4, 0.07, 0.25, 0xf2efe6, x, 0.38, az + 0.45)
    }
    // claie d'herbes médicinales, tonneau d'eau, bannière blanche
    for (const s of [-1, 1]) f.box(0.05, 1.0, 0.05, BOIS_F, W / 2 - 1.2 + s * 0.45, 0, D / 2 - 1.3)
    f.box(1.0, 0.04, 0.04, BOIS_F, W / 2 - 1.2, 0.95, D / 2 - 1.3)
    for (let k = 0; k < 4; k++) f.boule(0.08, [0x6f8f4d, 0x8aa86a, 0x9a78c4, 0x557a3c][k], W / 2 - 1.55 + k * 0.23, 0.78, D / 2 - 1.3).scale.set(0.8, 1.6, 0.8)
    f.tonneau(-W / 2 + 0.9, D / 2 - 1.1)
    drapeauMat(f, -W / 2 + 0.8, z + 1.4, 2.2, 0xf2efe6)
  },
  tour_ap(f) {
    // tour de guet de pierre sèche, plate-forme de bois couverte, échelle, lanterne et fanion
    const s = 1.4, h = 3.2
    f.box(s, h, s, MURS.pierre, 0, 0, 0); f.chainage(s, h, s, 0); f.plein(0, 0, s + 0.1, s + 0.1)
    f.porte(0, s / 2 + 0.01, 0.5, 1.0)
    f.fenetre(0, 1.9, s / 2 + 0.01, 0.12, 0.4)
    // plate-forme en encorbellement, garde-corps, toit en pyramide sur quatre poteaux
    const p = s + 0.6
    f.box(p, 0.14, p, BOIS_F, 0, h, 0)
    for (const [x, z, w, d] of [[0, p / 2, p, 0.06], [0, -p / 2, p, 0.06], [p / 2, 0, 0.06, p], [-p / 2, 0, 0.06, p]]) f.box(w, 0.5, d, BOIS, x, h + 0.14, z)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.08, 1.15, 0.08, BOIS_F, sx * (p / 2 - 0.05), h + 0.14, sz * (p / 2 - 0.05))
    f.pyr(p + 0.4, 0.8, ARDOISE, 0, h + 1.28, 0)
    lanterne(f, 0, h + 1.0, p / 2 - 0.2)
    drapeauMat(f, 0, 0, h + 2.6, 0xc9a227)
    // échelle le long de la face est
    for (const sz of [-1, 1]) f.box(0.05, h + 0.2, 0.05, BOIS, s / 2 + 0.12, 0, sz * 0.18)
    for (let y = 0.3; y < h; y += 0.32) f.box(0.04, 0.03, 0.4, BOIS_F, s / 2 + 0.12, y, 0)
  },
  maison_ap(f, _o, _r, lot) {
    // maison de pierre trapue au toit d'ardoise pentu, cheminée, bûcher contre le pignon, banc devant la porte
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const lw = Math.min(3.4, W - 2), z = -D / 2 + 1.7
    logis(f, { w: lw, d: 2.6, h: 1.8, z, porte: 0.5, fen: [-0.8], chem: lw / 2 - 0.6, hr: 1.7 })
    // bûcher abrité contre le pignon ouest
    appentis(f, -lw / 2 - 0.6, z, 1.0, 1.6, 1.3, 1.0, ARDOISE)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const b = f.cyl(0.08, 0.08, 0.9, 0x9a7448, -lw / 2 - 0.6, 0, z - 0.5 + i * 0.3, 6); b.rotation.z = Math.PI / 2; b.position.y = 0.1 + k * 0.17 }
    f.box(0.9, 0.08, 0.28, MURS.pierre, -0.6, 0.3, z + 1.55); for (const s of [-1, 1]) f.box(0.12, 0.3, 0.24, SOCLE, -0.6 + s * 0.33, 0, z + 1.55)
    f.tonneau(W / 2 - 1.0, D / 2 - 1.2)
    sac(f, W / 2 - 1.4, D / 2 - 1.0)
    sapins(f, [[W / 2 - 0.6, -D / 2 + 0.7, 1.0]])
  },
  auberge_ap(f, _o, _r, lot) {
    // grande auberge : rez de pierre, étage à pans de bois, toit d'ardoise pentu à deux cheminées ;
    // terrasse aux tables éclairées de lanternes, écurie en appentis, réserve de bois
    const W = lot.w, D = lot.d
    cour(f, W, D)
    const lw = Math.min(6.4, W - 3), ld = 3.6, z = -D / 2 + 2.6, y0 = 0.3, h1 = 1.9, h2 = 1.6
    f.socle(lw + 0.12, ld + 0.12, y0, 0, z)
    f.box(lw, h1, ld, MURS.pierre, 0, y0, z); f.chainage(lw, h1, ld, y0, 0, z)
    f.encorbellement(lw, ld, y0 + h1, 0.15, 0, z)
    f.box(lw, h2, ld + 0.3, MURS.enduit, 0, y0 + h1, z); f.colombage(lw, h2, ld + 0.3, y0 + h1, 0, z)
    f.plein(0, z, lw + 0.2, ld + 0.2)
    const yt = y0 + h1 + h2
    f.toit(lw + 0.5, ld + 0.9, 2.2, ARDOISE, 0, yt, z, MURS.enduit)
    for (const s of [-1, 1]) f.cheminee(s * (lw / 2 - 0.7), yt, z - 0.7, 2.4)
    f.porte(0, z + ld / 2 + 0.01, 0.7, 1.3, 'z', y0)
    for (const u of [-2.1, -1.1, 1.1, 2.1].filter(u => Math.abs(u) < lw / 2 - 0.3)) f.baie(u, y0 + 0.7, z + ld / 2 + 0.01, 0.4, 0.5)
    for (const u of [-2.2, -0.8, 0.8, 2.2].filter(u => Math.abs(u) < lw / 2 - 0.3)) f.croisee(u, y0 + h1 + 0.45, z + ld / 2 + 0.16, 0.36, 0.5)
    f.enseigne(0.75, y0 + h1 - 0.1, z + ld / 2)
    // terrasse : plancher, tables, lanternes sur poteaux
    const tz = z + ld / 2 + 1.7
    f.box(lw, 0.08, 2.4, BOIS, 0, 0, tz)
    for (const [x, r] of [[-1.8, 0], [0, 0.1], [1.8, -0.1]] as const) if (Math.abs(x) < lw / 2 - 0.5) tablee(f, x, tz, r)
    for (const s of [-1, 1]) { f.box(0.08, 1.7, 0.08, BOIS_F, s * (lw / 2 - 0.2), 0, tz + 1.1); lanterne(f, s * (lw / 2 - 0.2), 1.6, tz + 1.0) }
    // écurie en appentis contre le pignon est, un cheval, du foin
    const ex = lw / 2 + 1.3
    if (ex + 1.1 < W / 2) {
      appentis(f, ex, z + 0.3, 2.2, 2.2, 2.0, 1.4, ARDOISE)
      animal(f, ex, z + 0.4, Math.PI / 2, 'cheval')
      f.box(0.6, 0.35, 0.4, PAILLE, ex + 0.6, 0, z - 0.4)
    }
    rondins(f, -lw / 2 - 1.0, z - 0.6, 3, 1.4)
    for (const [x, zz] of [[-lw / 2 - 1.0, z + 1.0], [-lw / 2 - 0.6, z + 1.3]]) f.tonneau(x, zz)
    // cour des voyageurs : barre d'attache et chevaux, charrette bâchée, banc de pierre
    const bz = D / 2 - 2.4, bx = -W / 2 + 3.0
    for (const s of [-1, 1]) f.box(0.09, 0.9, 0.09, BOIS_F, bx + s * 1.1, 0, bz)
    f.box(2.3, 0.07, 0.07, BOIS, bx, 0.82, bz)
    animal(f, bx - 0.5, bz + 0.65, Math.PI / 2, 'cheval'); animal(f, bx + 0.6, bz + 0.7, Math.PI / 2 + 0.15, 'cheval', 0x3a2a1e)
    charrette(f, W / 2 - 2.8, D / 2 - 2.6, -0.5, undefined, true)
    f.box(0.9, 0.08, 0.28, MURS.pierre, 0, 0.3, D / 2 - 1.3); for (const s of [-1, 1]) f.box(0.12, 0.3, 0.24, SOCLE, s * 0.33, 0, D / 2 - 1.3)
    sapins(f, [[-W / 2 + 0.7, D / 2 - 0.8, 1.2], [W / 2 - 0.7, D / 2 - 0.9, 1.0], [-W / 2 + 0.7, -D / 2 + 0.8, 1.1]])
  },
}
