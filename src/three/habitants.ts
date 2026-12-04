/*
 * Habitants du village en 3D : passants dans les rues, paysans au travail sur les terrains de production,
 * miliciens de garde aux portes et en ronde le long des palissades. Des personnages simples dessinés en masse
 * (une forme instanciée par partie du corps), animés à chaque image. Leur nombre suit la population et l'armée.
 * Chacun a sa tête : un visage (yeux qui clignent, sourcils, nez, bouche, oreilles), sa coupe de cheveux, parfois
 * une barbe, un chapeau ou un fichu ; des femmes en robe, des enfants, des anciens un peu voûtés.
 * Personne ne pivote d'un coup : les passants suivent des trajets aux coins arrondis, les autres tournent à vitesse
 * limitée (sur place, à petits pas, s'il le faut). La tête devance le corps vers où il va, et se tourne vers le
 * promeneur qui passe tout près ; le corps penche un peu dans les virages.
 * Le soir, quand les lampadaires s'allument, passants et paysans rentrent chez eux ; les gardes restent,
 * une torche à la main. Au monastère, moines et nonnes marchent les mains jointes, cultivent leurs terres et regagnent
 * leur dortoir à la nuit ; des pèlerins vont et viennent sur la route de l'église, un ermite vit sur sa terrasse.
 * Unités : mètres, coordonnées de la scène.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Où l'on marche : des points (position), et pour chacun les voisins joignables. */
export interface Reseau {
  noeuds: Map<string, [number, number]>
  voisins: Map<string, string[]>
}
/** Ce qu'il faut savoir du village pour le peupler (noeuds, voisins : les rues, ponts compris). */
export interface Peuplement extends Reseau {
  /** autres marcheurs, sur leur propre réseau ; logis : points où ils rentrent le soir (sinon au prochain coin) */
  marcheurs?: { tenue: Tenue; n: number; reseau: Reseau; logis?: string[] }[]
  /** hauteur du sol sous les pieds (tablier des ponts) */
  marche?: (x: number, z: number) => number
  /** terrains où l'on travaille dehors : zone praticable, nombre de travailleurs, hauteur du sol si en pente */
  travaux: { r: Rect; n: number; relief?: (x: number, z: number) => number; tenues?: (Tenue | undefined)[] }[]
  /** murs des bâtiments : les paysans n'y vont pas */
  pleins: Rect[]
  /** rondes le long des palissades (segment en x, à z fixe ; dedans : côté du village, +1 vers +z) et postes devant les portes */
  rondes: { z: number; x0: number; x1: number; dedans?: number }[]
  postes: { x: number; z: number; yaw: number }[]
  passants: number
  gardes: number
}

export type Tenue = 'moine' | 'nonne' | 'pelerin' | 'ermite'
type Role = 'passant' | 'paysan' | 'garde'
/** un bout de trajet : courbe de Bézier quadratique (départ, contrôle, arrivée) et sa longueur */
interface Morceau { ax: number; az: number; bx: number; bz: number; cx: number; cz: number; l: number }
interface Agent {
  role: Role
  x: number; y: number; z: number
  /** cap du corps (0 : vers +z, croissant en tournant à gauche), vitesse de rotation lissée, vitesse au sol */
  yaw: number; omega: number; v: number
  /** vitesse de marche habituelle ; phase du pas */
  vit: number; phase: number
  /** amplitude du pas (0 à l'arrêt), penché en avant (travail, âge), bras tendus en avant, et leurs cibles */
  pas: number; penche: number; bras: number; pencheCible: number; brasCible: number
  /** tête : rotation par rapport au corps et rotation visée, tête baissée ; roulis du corps dans les virages */
  regard: number; vise: number; hoche: number; hocheCible: number; roulis: number
  /** coups d'œil au hasard quand il attend : délai avant le prochain, et où il regarde */
  coup: number; coupVise: number
  /** nuit au-delà de laquelle il rentre chez lui (passants, paysans) */
  seuil: number
  dehors: boolean; rentre: boolean; cache: boolean
  /** allure : silhouette et tenue (parties portées, avec leur couleur ; −1 : couleur dessinée sur la forme) */
  femme: boolean; enfant: boolean; vieux: boolean
  taille: number; carrure: number; grosseTete: number; clin: number
  porte: [number, number][]
  /** numéro parmi les gardes (lueur des torches), −1 sinon */
  g: number
  /** habit du monastère ; mains jointes en marchant ; bâton à la main droite */
  tenue?: Tenue; joint?: boolean; baton?: boolean
  /** où il marche ; chemin du logis : de chaque point, le suivant */
  reseau?: Reseau; logis?: Map<string, string>
  // passant : d'un coin de rue à l'autre, sur sa droite ; trajet jusqu'au prochain coin, et pauses
  de?: string; vers?: string; suite?: string; voie?: number; ms?: Morceau[]; k?: number; s?: number; pause?: number
  // paysan : allées et venues sur son terrain, pauses de travail
  zone?: Peuplement['travaux'][number]; cx?: number; cz?: number; travail?: number
  // garde : ronde (aller-retour, arrêt et demi-tour au bout) ou poste fixe
  ronde?: Peuplement['rondes'][number]; sens?: number; attente?: number; demiTour?: number
}

const TUNIQUES = [0x8a3b2e, 0x3f5f80, 0x4f6b45, 0xa08050, 0x6b4a2e, 0x7a6a5a, 0x5a4a6a, 0xb08a5a, 0x2f6f6f]
const ROBES = [0x7a3a3a, 0x3f5f80, 0x5a6b45, 0x7a5a7a, 0x8a6a40, 0x4a5a7a, 0x9a5a3a, 0x6a7a8a, 0x2f5f5a]
const JUPES = [0x4a3a2a, 0x5a4a3a, 0x3a3a4a, 0x6b4a2e]
const JAMBES = [0x4a3a2a, 0x3a3a3a, 0x5a4a3a, 0x4a4a5a]
const PEAUX = [0xe0b48a, 0xd8a87a, 0xc49070, 0xf0c8a0, 0xa87a5a, 0x8a5a3a]
const CHEVEUX = [0x2a1e14, 0x3b2a1c, 0x5a3a22, 0x7a5030, 0xb08a50, 0x9a4a24, 0x4a3426]
const GRIS = [0x8a8580, 0xa8a49c, 0xd0ccc4]
const PAILLES = [0xd4b46a, 0xc8a85a, 0xdcc080]
const BONNETS = [0x7a2a22, 0x3a4a6a, 0x5a4030, 0x4a5a3a, 0x8a7a5a, 0x6a3a5a]
const FICHUS = [0xece6d8, 0xe2d8c2, 0xc8d4dc, 0xc88a5a, 0xd8c8a8, 0xa8b890]
const hasard = (k: number) => { const v = Math.sin(k * 12.9898 + 7.7) * 43758.5453; return v - Math.floor(v) }
/** angle ramené entre −π et π */
const ang = (x: number) => x - Math.round(x / (2 * Math.PI)) * 2 * Math.PI
const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/* ───────── formes ───────── */
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), E0 = new THREE.Euler(), M0 = new THREE.Matrix4()
interface Pose { rx?: number; ry?: number; rz?: number; s?: [number, number, number]; c?: number | THREE.Color }
/** une forme mise à l'échelle, tournée puis posée ; sa teinte se multiplie à la couleur de l'habitant (1 : telle quelle) */
function f(g: THREE.BufferGeometry, x: number, y: number, z: number, o: Pose = {}) {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv'); n.clearGroups()
  const s = o.s ?? [1, 1, 1]
  n.applyMatrix4(M0.compose(V0.set(x, y, z), Q0.setFromEuler(E0.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), V1.set(s[0], s[1], s[2])))
  const c = o.c instanceof THREE.Color ? o.c : new THREE.Color(o.c ?? 1, o.c ?? 1, o.c ?? 1)
  const nb = n.getAttribute('position').count, col = new Float32Array(nb * 3)
  for (let i = 0; i < nb; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return n
}
const assembler = (...l: THREE.BufferGeometry[]) => mergeGeometries(l)!
const teinte = (h: number) => new THREE.Color(h)

/*
 * La tête (repère : origine au cou, +z vers l'avant ; CT : hauteur du centre) est un prisme à huit pans, arête du nez
 * devant, coiffé d'un dôme : le visage, sur les deux pans de devant, reste bien éclairé quelle que soit la peau.
 */
const CT = 0.135, RT = 0.12, KX = 0.95, KZ = 0.97
/** rayon du prisme (avant mise à l'échelle) à la hauteur y : il s'affine un peu vers le menton */
const rayon = (y: number) => RT * (0.94 + 0.06 * borne((y - (CT - 0.09)) / 0.14, 0, 1))
/** une forme posée à plat sur le pan avant gauche (sx = 1) ou droit (−1) du visage : écart x au milieu, hauteur y, décollée de e */
function surVisage(g: THREE.BufferGeometry, sx: number, x: number, y: number, e: number, o: Pose = {}) {
  const r = rayon(y), fr = r * KZ, fx = r * Math.SQRT1_2 * KX, fz = r * Math.SQRT1_2 * KZ
  const l = Math.hypot(fx, fr - fz), tx = fx / l, tz = (fz - fr) / l, u = x / tx
  return f(g, sx * (tx * u - tz * e), y, fr + tz * u + tx * e, { ...o, ry: sx * Math.atan2(-tz, tx) })
}
/** sourcils (de la couleur des cheveux), un peu arqués */
const sourcils = () => [-1, 1].map(sx => surVisage(new THREE.BoxGeometry(0.046, 0.012, 0.016), sx, 0.046, CT + 0.044, 0.003, { rz: -sx * 0.12 }))
/** calotte de cheveux, basculée en arrière : le front reste dégagé, la nuque couverte */
const calotte = () => f(new THREE.SphereGeometry(0.137, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, CT + 0.03, -0.004, { rx: -0.35 })
/** bande de cheveux qui fait le tour de l'arrière de la tête, d'une oreille à l'autre */
const tour = (y: number, h: number, k = 1.05) => f(new THREE.CylinderGeometry(RT * k, RT * (k - 0.04), h, 4, 1, true, Math.PI / 2, Math.PI), 0, y, 0, { s: [KX, 1, KZ] })
const nuque = () => tour(CT - 0.035, 0.12)
const bacchantes = () => f(new THREE.BoxGeometry(0.085, 0.02, 0.03), 0, CT - 0.043, 0.113)
/** demi-sphère ouverte vers le bas (calotte, bonnet, fichu, casque) */
const dome = (r: number, n = 8) => new THREE.SphereGeometry(r, n, 4, 0, Math.PI * 2, 0, Math.PI / 2)
const huit = (rh: number, rb: number, h: number) => new THREE.CylinderGeometry(rh, rb, h, 8, 1, false, Math.PI / 8)

const GEO = {
  // jambe (pivot à la hanche) : chausse et chaussure
  jambe: assembler(
    f(new THREE.BoxGeometry(0.13, 0.68, 0.14), 0, -0.34, 0),
    f(new THREE.BoxGeometry(0.14, 0.1, 0.22), 0, -0.73, 0.035, { c: teinte(0x3a2a1e) })),
  // bras (pivot à l'épaule) : manche, et la main à part (couleur de peau)
  bras: f(new THREE.BoxGeometry(0.105, 0.44, 0.115), 0, -0.22, 0),
  main: f(new THREE.IcosahedronGeometry(0.05, 0), 0, -0.485, 0.005, { s: [0.9, 1.15, 1] }),
  // torse (pivot à la hanche) : tunique à huit pans, ceinture
  buste: assembler(
    f(huit(0.2, 0.175, 0.54), 0, 0.29, 0, { s: [1, 1, 0.66] }),
    f(huit(0.183, 0.183, 0.055), 0, 0.06, 0, { s: [1, 1, 0.68], c: 0.22 })),
  // bas de la tunique sur les cuisses ; robe longue jusqu'aux chevilles
  basCourt: f(huit(0.19, 0.225, 0.2), 0, -0.07, 0, { s: [1, 1, 0.7] }),
  basLong: f(huit(0.19, 0.29, 0.66), 0, -0.3, 0, { s: [1, 1, 0.85] }),
  // tête : prisme, dôme du crâne, menton ; nez en coin, bouche qui sourit à peine, oreilles, cou
  tete: assembler(
    f(new THREE.CylinderGeometry(RT, RT * 0.94, 0.14, 8, 1, true), 0, CT - 0.02, 0, { s: [KX, 1, KZ] }),
    f(new THREE.SphereGeometry(RT, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0, CT + 0.05, 0, { s: [KX, 0.66, KZ] }),
    f(new THREE.CylinderGeometry(RT * 0.94, RT * 0.62, 0.035, 8), 0, CT - 0.1075, 0, { s: [KX, 1, KZ] }),
    f(new THREE.CylinderGeometry(0.013, 0.022, 0.044, 3), 0, CT - 0.014, rayon(CT - 0.014) * KZ - 0.007),
    ...[-1, 1].map(sx => surVisage(new THREE.BoxGeometry(0.027, 0.011, 0.014), sx, 0.0125, CT - 0.058, 0.001, { rz: sx * 0.14, c: teinte(0x8a3a30) })),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.024, 0.05, 0.036), sx * (RT * KX + 0.004), CT - 0.008, -0.004, { c: 0.92 })),
    f(new THREE.BoxGeometry(0.085, 0.07, 0.085), 0, -0.015, -0.005, { c: 0.85 })),
  // yeux : blanc et pupille sombre, à plat sur le visage ; centrés sur leur ligne (pour cligner, on les écrase en hauteur)
  yeux: assembler(...[-1, 1].flatMap(sx => [
    surVisage(new THREE.BoxGeometry(0.046, 0.03, 0.012), sx, 0.045, CT + 0.012, 0, { c: teinte(0xf2ece0) }),
    surVisage(new THREE.BoxGeometry(0.024, 0.036, 0.012), sx, 0.044, CT + 0.012, 0.004, { c: teinte(0x1c140e) }),
  ])).translate(0, -(CT + 0.012), 0),
  // coupes de cheveux (sourcils compris)
  courts: assembler(calotte(), nuque(), ...sourcils()),
  longs: assembler(calotte(), ...sourcils(),
    f(new THREE.BoxGeometry(0.23, 0.32, 0.055), 0, CT - 0.15, -0.13, { rx: 0.12 }),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.04, 0.17, 0.07), sx * 0.113, CT - 0.05, 0.012))),
  tresse: assembler(calotte(), nuque(), ...sourcils(),
    ...[0, 1, 2].map(k => f(new THREE.BoxGeometry(0.058, 0.09, 0.055), k % 2 ? 0.006 : -0.006, CT - 0.12 - k * 0.085, -0.13 - k * 0.012, { rx: 0.18 }))),
  chauve: assembler(...sourcils(), tour(CT - 0.005, 0.07, 1.06)),
  // barbe (avec favoris et moustache), ou moustache seule
  barbe: assembler(
    f(new THREE.BoxGeometry(0.16, 0.085, 0.07), 0, CT - 0.112, 0.085),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.03, 0.09, 0.08), sx * 0.09, CT - 0.075, 0.045)),
    bacchantes()),
  moustache: assembler(bacchantes(),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.018, 0.03, 0.025), sx * 0.045, CT - 0.056, 0.105))),
  // chapeaux : paille à large bord (et son ruban), bonnet à pointe tombante, fichu noué, chapel de fer des gardes
  paille: assembler(
    f(new THREE.CylinderGeometry(0.24, 0.25, 0.018, 12), 0, CT + 0.075, -0.005),
    f(new THREE.CylinderGeometry(0.11, 0.132, 0.1, 10), 0, CT + 0.13, -0.01),
    f(new THREE.CylinderGeometry(0.135, 0.135, 0.026, 10), 0, CT + 0.097, -0.01, { c: 0.25 })),
  bonnet: assembler(
    f(dome(0.15), 0, CT + 0.035, -0.006, { rx: -0.4 }),
    f(new THREE.ConeGeometry(0.04, 0.13, 5), 0, CT + 0.083, -0.194, { rx: -2.0 })),
  fichu: assembler(
    f(dome(0.15), 0, CT + 0.032, -0.004, { rx: -0.38 }),
    f(new THREE.BoxGeometry(0.17, 0.15, 0.035), 0, CT - 0.065, -0.12, { rx: 0.15 }),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.028, 0.13, 0.11), sx * 0.12, CT - 0.03, 0))),
  casque: assembler(
    f(new THREE.CylinderGeometry(0.2, 0.215, 0.022, 10), 0, CT + 0.07, -0.005),
    f(dome(0.142, 10), 0, CT + 0.065, -0.005, { s: [1, 0.95, 1] }),
    f(new THREE.TorusGeometry(0.142, 0.011, 3, 8, Math.PI), 0, CT + 0.065, -0.005, { ry: Math.PI / 2, s: [1, 0.95, 1] })),
  // gens du monastère : tonsure, capuchon rabattu et corde des moines ; voile, bandeau et col des nonnes
  tonsure: assembler(...sourcils(), nuque(),
    f(new THREE.CylinderGeometry(RT * 0.88, RT * 1.08, 0.055, 8, 1, true), 0, CT + 0.08, 0, { s: [KX, 1, KZ] })),
  capuche: assembler(
    f(new THREE.TorusGeometry(0.115, 0.048, 5, 10), 0, 0.545, -0.012, { rx: Math.PI / 2 - 0.22, s: [1.2, 1.05, 1] }),
    f(new THREE.ConeGeometry(0.115, 0.26, 6), 0, 0.44, -0.15, { rx: Math.PI - 0.22, s: [1, 1, 0.7] })),
  corde: assembler(
    f(huit(0.192, 0.192, 0.034), 0, 0.06, 0, { s: [1, 1, 0.72] }),
    f(new THREE.BoxGeometry(0.024, 0.36, 0.024), 0.07, -0.13, 0.205, { rx: -0.13 }),
    f(new THREE.BoxGeometry(0.036, 0.04, 0.036), 0.07, -0.3, 0.228)),
  voile: assembler(
    f(dome(0.156), 0, CT + 0.03, -0.01, { rx: -0.34 }),
    f(new THREE.CylinderGeometry(0.13, 0.19, 0.36, 8), 0, CT - 0.16, -0.085, { s: [1.05, 1, 0.5] }),
    ...[-1, 1].map(sx => f(new THREE.BoxGeometry(0.03, 0.2, 0.12), sx * 0.125, CT - 0.05, -0.02, { rz: sx * 0.08 }))),
  bandeau: assembler(...sourcils(),
    f(new THREE.TorusGeometry(0.117, 0.017, 4, 12), 0, CT - 0.012, 0.028, { s: [0.98, 1.08, 1] }),
    f(huit(0.085, 0.115, 0.1), 0, -0.005, 0.004)),
  col: f(huit(0.12, 0.226, 0.13), 0, 0.5, 0, { s: [1, 1, 0.76] }),
  // pèlerins : cape et bourdon (bâton à pommeau, avec sa gourde) ; longue barbe de l'ermite
  cape: f(huit(0.16, 0.3, 0.48), 0, 0.33, -0.012, { s: [1.12, 1, 0.8] }),
  bourdon: assembler(
    f(new THREE.CylinderGeometry(0.02, 0.024, 1.72, 5), 0, 0.86, 0, { c: teinte(0x7a5636) }),
    f(new THREE.IcosahedronGeometry(0.042, 0), 0, 1.73, 0, { c: teinte(0x7a5636) }),
    f(new THREE.IcosahedronGeometry(0.062, 0), 0.05, 1.4, 0.02, { c: teinte(0xc88a3a), s: [1, 1.2, 1] })),
  barbeLongue: assembler(
    f(new THREE.BoxGeometry(0.17, 0.12, 0.075), 0, CT - 0.12, 0.085),
    f(new THREE.ConeGeometry(0.085, 0.26, 5), 0, CT - 0.28, 0.1, { rx: Math.PI - 0.12, s: [1, 1, 0.6] }), bacchantes()),
  // armes et torche des gardes (couleurs dessinées sur la forme)
  lance: assembler(
    f(new THREE.CylinderGeometry(0.022, 0.022, 2.05, 5), 0, 1.02, 0, { c: teinte(0x6b4a2e) }),
    f(new THREE.ConeGeometry(0.055, 0.2, 4), 0, 2.15, 0, { c: teinte(0x9a9da2) })),
  baton: f(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 5), 0, 0.27, 0, { c: teinte(0x6b4a2e) }),
  flamme: new THREE.IcosahedronGeometry(0.11, 0).scale(1, 1.7, 1).translate(0, 0.66, 0),
}

/** lueur ronde et douce autour des flammes (sinon, de loin, une torche est trop petite pour se voir) */
let LUEUR: THREE.Texture | null = null
function lueur() {
  if (LUEUR) return LUEUR
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  LUEUR = new THREE.CanvasTexture(c)
  LUEUR.colorSpace = THREE.SRGBColorSpace
  return LUEUR
}
const matCorps = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, vertexColors: true })
const matFer = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35, flatShading: true, vertexColors: true })
/** flamme des torches : elle brille la nuit (voir update) */
const matFlamme = new THREE.MeshStandardMaterial({ color: 0xffb050, emissive: 0xff7a1a, emissiveIntensity: 0, roughness: 0.6, flatShading: true })
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)

/* ───────── squelette : où s'accroche chaque partie ───────── */
type Os = 'jambeG' | 'jambeD' | 'hanche' | 'buste' | 'brasG' | 'brasD' | 'tete' | 'yeux' | 'lance' | 'torche'
/** une partie dessinée en masse ; deux os : une instance par côté (gauche puis droite) ; nuit : seulement la nuit */
interface Partie { nom: string; geo: THREE.BufferGeometry; mat: THREE.Material; os: Os | [Os, Os]; nuit?: boolean }
const PARTIES: Partie[] = [
  { nom: 'jambes', geo: GEO.jambe, mat: matCorps, os: ['jambeG', 'jambeD'] },
  { nom: 'bras', geo: GEO.bras, mat: matCorps, os: ['brasG', 'brasD'] },
  { nom: 'mains', geo: GEO.main, mat: matCorps, os: ['brasG', 'brasD'] },
  { nom: 'buste', geo: GEO.buste, mat: matCorps, os: 'buste' },
  { nom: 'basCourt', geo: GEO.basCourt, mat: matCorps, os: 'hanche' },
  { nom: 'basLong', geo: GEO.basLong, mat: matCorps, os: 'hanche' },
  { nom: 'tete', geo: GEO.tete, mat: matCorps, os: 'tete' },
  { nom: 'yeux', geo: GEO.yeux, mat: matCorps, os: 'yeux' },
  ...(['courts', 'longs', 'tresse', 'chauve', 'barbe', 'moustache', 'paille', 'bonnet', 'fichu'] as const)
    .map((nom): Partie => ({ nom, geo: GEO[nom], mat: matCorps, os: 'tete' })),
  ...(['tonsure', 'voile', 'bandeau', 'barbeLongue'] as const).map((nom): Partie => ({ nom, geo: GEO[nom], mat: matCorps, os: 'tete' })),
  ...(['capuche', 'col', 'cape'] as const).map((nom): Partie => ({ nom, geo: GEO[nom], mat: matCorps, os: 'buste' })),
  { nom: 'corde', geo: GEO.corde, mat: matCorps, os: 'hanche' },
  { nom: 'bourdon', geo: GEO.bourdon, mat: matCorps, os: 'lance' },
  { nom: 'casque', geo: GEO.casque, mat: matFer, os: 'tete' },
  { nom: 'lance', geo: GEO.lance, mat: matCorps, os: 'lance' },
  { nom: 'baton', geo: GEO.baton, mat: matCorps, os: 'torche', nuit: true },
  { nom: 'flamme', geo: GEO.flamme, mat: matFlamme, os: 'torche', nuit: true },
]
const IDX = Object.fromEntries(PARTIES.map((p, i) => [p.nom, i])) as Record<string, number>
const OS = Object.fromEntries((['base', 'haut', 'jambeG', 'jambeD', 'hanche', 'buste', 'brasG', 'brasD', 'tete', 'yeux', 'lance', 'torche'] as const)
  .map(o => [o, new THREE.Matrix4()])) as Record<Os | 'base' | 'haut', THREE.Matrix4>
const R = new THREE.Matrix4(), T = new THREE.Matrix4(), V = new THREE.Vector3()

/* ───────── trajets ───────── */
const Q = { x: 0, z: 0, dx: 0, dz: 0 }
/** point et dérivée d'un morceau au paramètre s (0 à 1) */
function bez(m: Morceau, s: number) {
  const u = 1 - s
  Q.x = u * u * m.ax + 2 * u * s * m.bx + s * s * m.cx
  Q.z = u * u * m.az + 2 * u * s * m.bz + s * s * m.cz
  Q.dx = 2 * (u * (m.bx - m.ax) + s * (m.cx - m.bx))
  Q.dz = 2 * (u * (m.bz - m.az) + s * (m.cz - m.bz))
  return Q
}
function morceau(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): Morceau {
  let l = 0, px = ax, pz = az
  for (let k = 1; k <= 6; k++) {
    const s = k / 6, u = 1 - s, x = u * u * ax + 2 * u * s * bx + s * s * cx, z = u * u * az + 2 * u * s * bz + s * s * cz
    l += Math.hypot(x - px, z - pz); px = x; pz = z
  }
  return { ax, az, bx, bz, cx, cz, l }
}
const droit = (ax: number, az: number, cx: number, cz: number) => morceau(ax, az, (ax + cx) / 2, (az + cz) / 2, cx, cz)

/** de chaque point du réseau, le voisin par lequel on rejoint au plus court l'un des points visés (eux-mêmes n'y sont pas) */
function retours(r: Reseau, vers: string[]) {
  const m = new Map<string, string>(), file = [...vers], vu = new Set(vers)
  for (let k = file.shift(); k !== undefined; k = file.shift())
    for (const v of r.voisins.get(k) ?? []) if (!vu.has(v)) { vu.add(v); m.set(v, k); file.push(v) }
  return m
}

export class Habitants {
  groupe = new THREE.Group()
  private agents: Agent[] = []
  private p: Peuplement | null = null
  private ims: THREE.InstancedMesh[] = []
  /** halo des torches des gardes, la nuit */
  private halos: THREE.Points | null = null
  private t = 0
  /** nuit à la dernière image : ceux qui arrivent après la tombée de la nuit restent chez eux */
  private nuit = 0

  /** Recrée tous les habitants pour ce village (positions de départ et tenues tirées au hasard, mais toujours les mêmes). */
  peupler(p: Peuplement) {
    this.vider()
    this.p = p
    const ag: Agent[] = []
    const nouveau = (role: Role, k: number): Agent => ({
      role, x: 0, y: 0, z: 0, yaw: 0, omega: 0, v: 0, vit: 1, phase: hasard(k) * 6,
      pas: 0, penche: 0, bras: 0, pencheCible: 0, brasCible: 0, regard: 0, vise: 0, hoche: 0, hocheCible: 0, roulis: 0,
      coup: hasard(k + 0.5) * 3, coupVise: 0, seuil: 1, dehors: true, rentre: false, cache: false,
      femme: false, enfant: false, vieux: false, taille: 1, carrure: 1, grosseTete: 1, clin: 3, porte: [], g: -1,
    })
    // passants : répartis sur les rues, chacun sur sa droite ; puis les gens du monastère, sur leurs allées
    let i = 0
    for (const m of [{ tenue: undefined, n: p.passants, reseau: p as Reseau, logis: undefined }, ...(p.marcheurs ?? [])]) {
      const res = m.reseau, cles = [...res.voisins.keys()].filter(k => (res.voisins.get(k)?.length ?? 0) > 0), logis = m.logis?.length ? retours(res, m.logis) : undefined
      if (cles.length > 1) for (let j = 0; j < m.n; j++, i++) {
        const a = nouveau('passant', i)
        a.reseau = res; a.tenue = m.tenue; a.logis = logis
        a.de = cles[Math.floor(hasard(i + 11) * cles.length)]
        const vs = res.voisins.get(a.de)!
        a.vers = vs[Math.floor(hasard(i + 23) * vs.length)]
        a.suite = this.suivant(a)
        a.voie = 0.32 + hasard(i + 37) * 0.26
        a.vit = (m.tenue === 'moine' || m.tenue === 'nonne' ? 0.7 : 1.0) + hasard(i + 41) * (m.tenue ? 0.25 : 0.5)
        a.seuil = 0.12 + hasard(i + 43) * 0.45
        a.pause = 0
        const A = res.noeuds.get(a.de), B = res.noeuds.get(a.vers)
        if (!A || !B) continue
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, t = 0.1 + hasard(i + 31) * 0.5
        a.x = A[0] + (B[0] - A[0]) * t - uz * a.voie; a.z = A[1] + (B[1] - A[1]) * t + ux * a.voie
        a.y = p.marche?.(a.x, a.z) ?? 0
        a.yaw = Math.atan2(ux, uz)
        this.trajet(a, a.x, a.z)
        this.habiller(a, i)
        a.v = a.vit
        ag.push(a)
      }
    }
    // paysans : sur chaque terrain de production
    let k = 100
    for (const z of p.travaux) for (let i = 0; i < z.n; i++, k++) {
      const a = nouveau('paysan', k)
      a.tenue = z.tenues?.[i]
      a.zone = z; a.vit = 0.6 + hasard(k + 5) * 0.3; a.seuil = 0.05 + hasard(k + 7) * 0.25
      const [x, zz] = this.cibleLibre(z, k) ?? [(z.r.x0 + z.r.x1) / 2, (z.r.z0 + z.r.z1) / 2]
      a.x = x; a.z = zz; a.cx = x; a.cz = zz; a.travail = hasard(k + 9) * 4; a.yaw = hasard(k + 13) * Math.PI * 2
      a.y = z.relief ? z.relief(x, zz) : 0
      this.habiller(a, k)
      ag.push(a)
    }
    // gardes : d'abord aux postes, puis en ronde
    k = 500
    let g = 0
    for (let i = 0; i < p.gardes; i++, k++) {
      const a = nouveau('garde', k)
      if (i < p.postes.length) { const s = p.postes[i]; a.x = s.x; a.z = s.z; a.yaw = s.yaw }
      else if (p.rondes.length) {
        const r = p.rondes[(i - p.postes.length) % p.rondes.length]
        a.ronde = r; a.sens = hasard(k) < 0.5 ? -1 : 1; a.vit = 0.9 + hasard(k + 3) * 0.2; a.v = a.vit
        a.x = r.x0 + (r.x1 - r.x0) * (0.1 + 0.8 * hasard(k + 5)); a.z = r.z
        a.yaw = a.sens > 0 ? Math.PI / 2 : -Math.PI / 2; a.attente = 0; a.demiTour = 0
      } else continue
      a.g = g++
      this.habiller(a, k)
      ag.push(a)
    }
    // repeuplé en pleine nuit : les civils sont déjà rentrés
    for (const a of ag) if (a.role !== 'garde' && this.nuit > a.seuil) { a.dehors = false; a.rentre = true }
    this.agents = ag

    const n = Math.max(1, ag.length)
    const portees = new Set(ag.flatMap(a => a.porte.map(([j]) => j)))
    this.ims = PARTIES.map((P, j) => {
      const x = new THREE.InstancedMesh(P.geo, P.mat, Array.isArray(P.os) ? 2 * n : n)
      x.frustumCulled = false; x.castShadow = false; x.receiveShadow = true
      x.visible = portees.has(j)
      for (let j = 0; j < x.count; j++) x.setMatrixAt(j, ZERO)
      this.groupe.add(x)
      return x
    })
    const c = new THREE.Color()
    ag.forEach((a, i) => {
      for (const [j, coul] of a.porte) {
        if (coul < 0) continue
        c.setHex(coul)
        if (Array.isArray(PARTIES[j].os)) { this.ims[j].setColorAt(2 * i, c); this.ims[j].setColorAt(2 * i + 1, c) }
        else this.ims[j].setColorAt(i, c)
      }
    })
    for (const x of this.ims) if (x.instanceColor) x.instanceColor.needsUpdate = true
    const gh = new THREE.BufferGeometry(); gh.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, g) * 3), 3))
    this.halos = new THREE.Points(gh, new THREE.PointsMaterial({ map: lueur(), color: 0xff9a40, size: 1.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.halos.frustumCulled = false; this.halos.visible = false
    this.groupe.add(this.halos)
    this.update(0, this.nuit)
  }

  /** Moine (bure brune, capuchon, tonsure), nonne (robe et voile noirs, col blanc), pèlerin (cape, chapeau, bourdon) ou ermite. */
  private vetir(a: Agent, k: number) {
    const h = (j: number) => hasard(k * 3.71 + j * 17.3), pris = <T>(l: T[], j: number) => l[Math.floor(h(j) * l.length) % l.length]
    const nonne = a.tenue === 'nonne', ermite = a.tenue === 'ermite', pelerin = a.tenue === 'pelerin'
    a.femme = nonne || (pelerin && h(2) < 0.35)
    a.vieux = ermite || h(3) < 0.2
    a.taille = (a.femme ? 0.92 : 0.96) + h(4) * 0.09; a.carrure = a.femme ? 0.9 : 0.96 + h(5) * 0.14; a.clin = 2.6 + h(6) * 3.4
    if (a.vieux) a.vit *= 0.8
    a.joint = a.role === 'passant' && !pelerin
    a.baton = pelerin || ermite
    const peau = pris(PEAUX, 7), cheveux = a.vieux ? pris(GRIS, 8) : pris(CHEVEUX, 8)
    const habit = nonne ? 0x23222a : ermite ? 0x9a8a70 : pelerin ? pris([0x8a7a5a, 0x6f7560, 0x7a6a58, 0x8a6a4a], 9) : pris([0x6b4a30, 0x62442c, 0x74523a], 9)
    const t: [string, number][] = [['jambes', 0x4a3a2a], ['bras', habit], ['mains', peau], ['buste', habit], ['tete', peau], ['yeux', -1], ['basLong', habit]]
    if (nonne) t.push(['voile', 0x1d1c24], ['bandeau', 0xf4f0e6], ['col', 0xf4f0e6])
    else if (pelerin) {
      t.push([a.femme ? 'tresse' : 'courts', cheveux], ['cape', pris([0x5a4632, 0x4f5548, 0x6a4a3a, 0x54505a], 12)], ['paille', pris([0x4a3826, 0x5a4a38, 0x3f3a34], 15)], ['bourdon', -1])
      if (!a.femme && h(16) < 0.6) t.push(['barbe', cheveux])
    } else {
      t.push([ermite ? 'chauve' : 'tonsure', cheveux], ['capuche', new THREE.Color(habit).multiplyScalar(0.8).getHex()], ['corde', 0xe6dcc4])
      if (ermite) t.push(['barbeLongue', cheveux], ['bourdon', -1])
      else if (h(16) < 0.3) t.push(['barbe', cheveux])
    }
    a.porte = t.map(([nom, coul]) => [IDX[nom], coul])
  }

  /** Silhouette et tenue : homme, femme ou enfant, âge, coiffure, barbe, chapeau, couleurs. */
  private habiller(a: Agent, k: number) {
    if (a.tenue) return this.vetir(a, k)
    const h = (j: number) => hasard(k * 3.71 + j * 17.3)
    const pris = <T>(l: T[], j: number) => l[Math.floor(h(j) * l.length) % l.length]
    const garde = a.role === 'garde'
    a.enfant = a.role === 'passant' && h(1) < 0.13
    a.femme = !garde && h(2) < (a.role === 'paysan' ? 0.35 : 0.48)
    a.vieux = !a.enfant && !garde && h(3) < 0.16
    a.taille = a.enfant ? 0.6 + h(4) * 0.1 : (a.femme ? 0.92 : 0.96) + h(4) * 0.1
    a.carrure = a.enfant ? 0.92 : a.femme ? 0.88 + h(5) * 0.08 : 0.94 + h(5) * 0.16
    a.grosseTete = a.enfant ? 1.2 : 1
    a.clin = 2.6 + h(6) * 3.4
    if (a.vieux) a.vit *= 0.75
    const peau = pris(PEAUX, 7), cheveux = a.vieux ? pris(GRIS, 8) : pris(CHEVEUX, 8)
    const habit = garde ? (h(9) < 0.5 ? 0xb3352b : 0x8a2a22) : a.femme ? pris(ROBES, 9) : pris(TUNIQUES, 9)
    const t: [string, number][] = [['jambes', garde ? 0x4a4d52 : pris(JAMBES, 10)], ['bras', habit], ['mains', peau], ['buste', habit], ['tete', peau], ['yeux', -1]]
    t.push(a.femme ? ['basLong', h(11) < 0.5 ? habit : pris(JUPES, 12)] : ['basCourt', habit])
    let coupe = a.femme ? (h(13) < 0.5 ? 'longs' : 'tresse') : a.vieux && h(13) < 0.55 ? 'chauve' : 'courts'
    let chapeau: string | null = null
    const r = h(14)
    if (garde) chapeau = 'casque'
    else if (a.enfant) chapeau = r < 0.15 ? 'bonnet' : null
    else if (a.femme) chapeau = r < (a.role === 'paysan' ? 0.65 : 0.42) ? 'fichu' : null
    else if (a.role === 'paysan') chapeau = r < 0.6 ? 'paille' : r < 0.75 ? 'bonnet' : null
    else chapeau = r < 0.26 ? 'bonnet' : r < 0.34 ? 'paille' : null
    // sous le fichu, les cheveux longs sont relevés
    if (chapeau === 'fichu' && coupe === 'longs') coupe = 'courts'
    t.push([coupe, cheveux])
    if (chapeau) t.push([chapeau, chapeau === 'casque' ? 0xa0a4aa : chapeau === 'paille' ? pris(PAILLES, 15) : chapeau === 'fichu' ? pris(FICHUS, 15) : pris(BONNETS, 15)])
    if (!a.femme && !a.enfant) { const b = h(16); if (b < 0.4) t.push(['barbe', cheveux]); else if (b < 0.58) t.push(['moustache', cheveux]) }
    if (garde) t.push(['lance', -1], ['baton', -1], ['flamme', -1])
    a.porte = t.map(([nom, coul]) => [IDX[nom], coul])
  }

  /** point au hasard sur le terrain, hors des murs des bâtiments */
  private cibleLibre(z: Peuplement['travaux'][number], k: number): [number, number] | null {
    const p = this.p!
    for (let e = 0; e < 10; e++) {
      const x = z.r.x0 + (z.r.x1 - z.r.x0) * hasard(k * 13 + e * 7 + this.t), zz = z.r.z0 + (z.r.z1 - z.r.z0) * hasard(k * 17 + e * 11 + this.t * 3)
      if (!p.pleins.some(r => x > r.x0 - 0.6 && x < r.x1 + 0.6 && zz > r.z0 - 0.6 && zz < r.z1 + 0.6)) return [x, zz]
    }
    return null
  }

  /** dt : temps écoulé (0 : ne bouge pas) ; nuit : 0 le jour, 1 en pleine nuit ; joueur : le promeneur, s'il se promène */
  update(dt: number, nuit: number, joueur?: { x: number; z: number } | null) {
    this.nuit = nuit
    if (!this.p || !this.agents.length) return
    this.t += dt
    const torches = nuit > 0.25
    matFlamme.emissiveIntensity = torches ? 2.2 : 0
    const halos = this.halos?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
    if (this.halos) this.halos.visible = torches
    this.agents.forEach((a, i) => {
      if (dt > 0) { this.bouger(a, i, dt, nuit); this.animer(a, dt, joueur) }
      if (!a.dehors) {
        if (!a.cache) { this.cacher(a, i); a.cache = true }
        return
      }
      a.cache = false
      this.poser(a, torches)
      for (const [j] of a.porte) {
        const P = PARTIES[j], im = this.ims[j]
        if (P.nuit && !torches) im.setMatrixAt(i, ZERO)
        else if (Array.isArray(P.os)) { im.setMatrixAt(2 * i, OS[P.os[0]]); im.setMatrixAt(2 * i + 1, OS[P.os[1]]) }
        else im.setMatrixAt(i, OS[P.os])
      }
      if (a.g >= 0 && torches && halos) { V.set(0, 0.68, 0).applyMatrix4(OS.torche); halos.setXYZ(a.g, V.x, V.y, V.z) }
    })
    for (const x of this.ims) x.instanceMatrix.needsUpdate = true
    if (halos) halos.needsUpdate = true
  }

  /** Squelette de l'habitant pour cette image : chaque os place les parties qui s'y accrochent. */
  private poser(a: Agent, torches: boolean) {
    const s = Math.sin(a.phase) * a.pas, sj = a.femme ? s * 0.75 : s
    OS.base.makeRotationY(a.yaw).multiply(R.makeRotationZ(a.roulis)).scale(V.setScalar(a.taille)).setPosition(a.x, a.y, a.z)
    // les hanches descendent un peu quand les jambes s'écartent : les pieds restent au sol
    OS.hanche.multiplyMatrices(OS.base, T.makeTranslation(0, 0.78 - 0.5 * (1 - Math.cos(sj)), 0))
    OS.jambeG.multiplyMatrices(OS.hanche, T.makeTranslation(0.1, 0, 0)).multiply(R.makeRotationX(sj))
    OS.jambeD.multiplyMatrices(OS.hanche, T.makeTranslation(-0.1, 0, 0)).multiply(R.makeRotationX(-sj))
    // le haut du corps se penche à la hanche ; les épaules tournent un peu à contre-temps des jambes
    const tors = -0.1 * s
    OS.haut.multiplyMatrices(OS.hanche, R.makeRotationX(a.penche)).multiply(R.makeRotationY(tors))
    OS.buste.copy(OS.haut).scale(V.set(a.carrure, 1, a.carrure))
    const garde = a.role === 'garde', ep = 0.245 * a.carrure - (a.joint ? 0.04 : 0)
    const angG = garde && torches ? -1.35 : a.joint ? -0.88 : -s * 0.8 + a.bras, angD = garde || a.baton ? -0.32 : a.joint ? -0.88 : s * 0.8 + a.bras
    // (mains jointes devant soi : les bras reviennent vers l'intérieur)
    const ecart = a.joint ? -0.62 : 0.06
    OS.brasG.multiplyMatrices(OS.haut, T.makeTranslation(ep, 0.52, 0)).multiply(R.makeRotationZ(ecart)).multiply(R.makeRotationX(angG))
    OS.brasD.multiplyMatrices(OS.haut, T.makeTranslation(-ep, 0.52, 0)).multiply(R.makeRotationZ(-ecart)).multiply(R.makeRotationX(angD))
    // la tête garde son cap malgré le balancement des épaules
    OS.tete.multiplyMatrices(OS.haut, T.makeTranslation(0, 0.585, 0)).multiply(R.makeRotationY(a.regard - tors)).multiply(R.makeRotationX(a.hoche))
    if (a.grosseTete !== 1) OS.tete.scale(V.setScalar(a.grosseTete))
    const ouverts = (this.t + a.clin * 7.3) % a.clin < 0.14 ? 0.1 : 1
    OS.yeux.multiplyMatrices(OS.tete, T.makeTranslation(0, CT + 0.012, 0)).scale(V.set(1, ouverts, 1))
    if (garde || a.baton) {
      // la lance (ou le bâton) à droite ; la nuit, la torche levée dans la main gauche
      OS.lance.multiplyMatrices(OS.hanche, T.makeTranslation(-0.29, -0.6, 0.17))
      if (torches) OS.torche.multiplyMatrices(OS.brasG, T.makeTranslation(0, -0.5, 0)).multiply(R.makeRotationX(-angG)).multiply(T.makeTranslation(0, -0.15, 0.03))
    }
  }

  private cacher(a: Agent, i: number) {
    for (const [j] of a.porte) {
      const im = this.ims[j]
      if (Array.isArray(PARTIES[j].os)) { im.setMatrixAt(2 * i, ZERO); im.setMatrixAt(2 * i + 1, ZERO) }
      else im.setMatrixAt(i, ZERO)
    }
  }

  private bouger(a: Agent, i: number, dt: number, nuit: number) {
    const yaw0 = a.yaw
    a.vise = 0; a.hocheCible = 0; a.brasCible = 0
    a.pencheCible = a.vieux ? 0.14 : 0.03 + a.v * 0.03
    if (a.role === 'passant') this.marcher(a, dt, nuit)
    else if (a.role === 'paysan') this.travailler(a, i, dt, nuit)
    else if (a.ronde) this.patrouiller(a, dt)
    else { a.v = 0; this.flaner(a, dt, 0.7) }
    // vitesse de rotation réelle, lissée : elle règle le roulis et les petits pas sur place
    a.omega += (ang(a.yaw - yaw0) / dt - a.omega) * Math.min(1, dt * 10)
  }

  /** Ce qui est commun à tous : tête, posture, foulée, roulis, qui suivent leurs cibles en douceur. */
  private animer(a: Agent, dt: number, joueur?: { x: number; z: number } | null) {
    if (!a.dehors) return
    // il tourne la tête vers le promeneur qui passe tout près (sauf s'il est dans son dos)
    if (joueur) {
      const dx = joueur.x - a.x, dz = joueur.z - a.z, d2 = dx * dx + dz * dz
      if (d2 < 36 && d2 > 0.01) { const e = ang(Math.atan2(dx, dz) - a.yaw); if (Math.abs(e) < 2.1) a.vise = borne(e, -1.2, 1.2) }
    }
    const k = (r: number) => Math.min(1, dt * r)
    a.regard += (a.vise - a.regard) * k(4.5)
    a.hoche += (a.hocheCible - a.hoche) * k(3)
    a.penche += (a.pencheCible - a.penche) * k(4)
    a.bras += (a.brasCible - a.bras) * k(4)
    // foulée selon la vitesse ; petits pas pour pivoter sur place
    const tourne = Math.abs(a.omega)
    let pas = Math.min(0.42, a.v * 0.34 / a.taille)
    if (a.v < 0.35 && tourne > 0.4) pas = Math.max(pas, 0.14)
    a.pas += (pas - a.pas) * k(6)
    a.phase += dt * (a.v * 5.2 / a.taille + tourne * 2.2)
    // le corps penche un peu vers l'intérieur des virages ; à l'arrêt, il se balance à peine d'un pied sur l'autre
    const roulis = a.v < 0.05 ? 0.018 * Math.sin(this.t * 0.6 + a.clin * 5) : borne(-a.omega * a.v * 0.075, -0.09, 0.09)
    a.roulis += (roulis - a.roulis) * k(5)
  }

  /** coups d'œil à droite et à gauche, de temps en temps, quand il attend */
  private flaner(a: Agent, dt: number, amp: number) {
    a.coup -= dt
    if (a.coup <= 0) { a.coup = 1.6 + Math.random() * 3.2; a.coupVise = Math.random() < 0.3 ? 0 : (Math.random() * 2 - 1) * amp }
    a.vise = a.coupVise
  }

  /** Passant : il suit son trajet (lignes droites, coins arrondis) à sa vitesse, ralentit dans les virages serrés. */
  private marcher(a: Agent, dt: number, nuit: number) {
    // le soir venu il rentre (il disparaît au prochain coin de rue, ou à la porte de son logis) ; il ressort au matin
    if (a.dehors && nuit > a.seuil) a.rentre = true
    else if (a.logis && nuit < a.seuil - 0.08) a.rentre = false
    if (!a.dehors) {
      if (nuit < a.seuil - 0.08) { a.dehors = true; a.rentre = false; a.v = 0 }
      else return
    }
    if (!a.ms?.length) { a.dehors = false; return }
    // il voit venir le virage : la tête s'y tourne déjà, et il ralentit d'autant plus qu'il est serré
    const virage = this.anticipe(a)
    let m = a.ms[a.k!]
    bez(m, a.s!)
    let vl = Math.hypot(Q.dx, Q.dz) || 1e-6
    const ddx = 2 * (m.ax - 2 * m.bx + m.cx), ddz = 2 * (m.az - 2 * m.bz + m.cz)
    const courbure = Math.abs(Q.dx * ddz - Q.dz * ddx) / (vl * vl * vl)
    let cible = a.vit * (1 - 0.45 * Math.min(1, Math.pow(Math.abs(virage) / Math.PI, 1.5)))
    if (a.pause! > 0) { a.pause! -= dt; cible = 0; this.flaner(a, dt, 0.9) }
    else a.vise = borne(virage * 0.7, -0.75, 0.75)
    a.v += (cible - a.v) * Math.min(1, dt * 3)
    // dans la courbe, jamais plus de 2,4 rad/s (demi-tour au bout d'une impasse)
    a.v = Math.min(a.v, 2.4 / Math.max(courbure, 0.01))
    a.s! += a.v * dt / vl
    if (a.s! >= 1) {
      const reste = (a.s! - 1) * vl
      a.k!++; a.s = 0
      if (a.k! >= a.ms.length) {
        // au coin : la rue suivante est déjà choisie, on prépare le trajet jusqu'au coin d'après
        const fin = a.ms[a.ms.length - 1]
        a.de = a.vers; a.vers = a.suite; a.suite = this.suivant(a)
        this.trajet(a, fin.cx, fin.cz)
        if ((a.rentre && !a.logis?.has(a.de!)) || !a.ms.length) { a.dehors = false; return }
        // parfois il s'arrête un moment et regarde autour de lui
        if (Math.random() < 0.1) a.pause = 1.2 + Math.random() * 2.8
      }
      m = a.ms[a.k!]
      bez(m, 0); vl = Math.hypot(Q.dx, Q.dz) || 1e-6
      a.s = Math.min(0.99, reste / vl)
    }
    bez(m, a.s!)
    a.x = Q.x; a.z = Q.z; a.y = this.p!.marche?.(Q.x, Q.z) ?? 0
    if (Q.dx * Q.dx + Q.dz * Q.dz > 1e-8) a.yaw += ang(Math.atan2(Q.dx, Q.dz) - a.yaw)
  }

  /** De combien le trajet tourne sur les deux mètres et demi qui viennent (signé : + vers la gauche). */
  private anticipe(a: Agent) {
    const ms = a.ms!
    let k = a.k!, s = a.s!, prec = a.yaw, tot = 0
    for (let j = 0; j < 5; j++) {
      let reste = 0.5
      while (reste > 0 && k < ms.length) {
        const l = Math.max(ms[k].l, 0.01), ds = reste / l
        if (s + ds <= 1) { s += ds; reste = 0 } else { reste -= (1 - s) * l; k++; s = 0 }
      }
      if (k >= ms.length) { k = ms.length - 1; s = 1 }
      bez(ms[k], s)
      const y = Math.atan2(Q.dx, Q.dz)
      tot += ang(y - prec); prec = y
    }
    return tot
  }

  /** prochaine rue au carrefour : plutôt tout droit (deux fois sur cinq), sinon au hasard ; demi-tour au bout d'une impasse ; le soir, vers son logis */
  private suivant(a: Agent) {
    const p = a.reseau!, de = a.de!, vers = a.vers!, vs = (p.voisins.get(vers) ?? []).filter(v => v !== de)
    if (a.rentre && a.logis?.has(vers)) return a.logis.get(vers)!
    if (!vs.length) return de
    const A = p.noeuds.get(de), B = p.noeuds.get(vers)
    if (A && B && Math.random() < 0.4) {
      const ux = B[0] - A[0], uz = B[1] - A[1], lu = Math.hypot(ux, uz)
      const tout = vs.find(v => {
        const C = p.noeuds.get(v)
        return C && (C[0] - B[0]) * ux + (C[1] - B[1]) * uz > 0.95 * Math.hypot(C[0] - B[0], C[1] - B[1]) * lu
      })
      if (tout) return tout
    }
    return vs[Math.floor(Math.random() * vs.length)]
  }

  /**
   * Trajet du passant le long de la rue de → vers, depuis (sx, sz), jusqu'à la sortie du coin « vers » en direction
   * de « suite » : ligne droite sur sa voie, puis le coin arrondi (ou un demi-tour serré au bout d'une impasse).
   */
  private trajet(a: Agent, sx: number, sz: number) {
    const p = a.reseau!, A = p.noeuds.get(a.de!), B = p.noeuds.get(a.vers!), C = p.noeuds.get(a.suite!)
    a.ms = []; a.k = 0; a.s = 0
    if (!A || !B || !C) return
    const L1 = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, L2 = Math.hypot(C[0] - B[0], C[1] - B[1]) || 1
    const u1x = (B[0] - A[0]) / L1, u1z = (B[1] - A[1]) / L1
    let u2x = (C[0] - B[0]) / L2, u2z = (C[1] - B[1]) / L2
    if (a.suite === a.de) { u2x = -u1x; u2z = -u1z }
    // normales à droite du sens de marche ; d : écart à droite du milieu de la rue
    const d = a.voie!, n1x = -u1z, n1z = u1x, n2x = -u2z, n2z = u2x, cos = u1x * u2x + u1z * u2z
    if (cos > 0.9999) a.ms.push(droit(sx, sz, B[0] + n1x * d, B[1] + n1z * d))
    else if (cos < -0.7) {
      // demi-tour : un demi-cercle autour du bout de la rue, de sa voie à celle d'en face
      const px = B[0] + n1x * d, pz = B[1] + n1z * d, qx = B[0] - n1x * d, qz = B[1] - n1z * d
      const mx = B[0] + u1x * d, mz = B[1] + u1z * d
      a.ms.push(droit(sx, sz, px, pz), morceau(px, pz, px + u1x * d, pz + u1z * d, mx, mz), morceau(mx, mz, qx + u1x * d, qz + u1z * d, qx, qz))
    } else {
      // virage : le coin de sa voie (croisement des deux voies), arrondi sur un peu plus d'un mètre
      const kx = B[0] + d * (n1x + n2x) / (1 + cos), kz = B[1] + d * (n1z + n2z) / (1 + cos)
      const r = Math.min(1.1, L1 * 0.4, L2 * 0.4)
      a.ms.push(droit(sx, sz, kx - u1x * r, kz - u1z * r), morceau(kx - u1x * r, kz - u1z * r, kx, kz, kx + u2x * r, kz + u2z * r))
    }
  }

  /** Paysan : il travaille penché, puis se redresse, se tourne vers un autre coin du terrain et y va. */
  private travailler(a: Agent, i: number, dt: number, nuit: number) {
    const z = a.zone!
    if (nuit > a.seuil) { a.dehors = false; return }
    a.dehors = true
    if (a.travail! > 0) {
      // au travail : penché, la tête baissée, les bras qui vont et viennent
      a.travail! -= dt
      a.v *= Math.max(0, 1 - dt * 5)
      const ph = this.t * 2.4 + i
      a.pencheCible = 0.55 + 0.25 * Math.sin(ph); a.brasCible = -0.9 + 0.3 * Math.sin(ph); a.hocheCible = 0.25
      if (a.travail! <= 0) { const c = this.cibleLibre(z, i * 31 + Math.floor(this.t)); if (c) [a.cx, a.cz] = c }
    } else {
      const dx = a.cx! - a.x, dz = a.cz! - a.z, d = Math.hypot(dx, dz)
      if (d < 0.3) a.travail = 3 + Math.random() * 5
      else {
        // il tourne à vitesse limitée ; il ne marche qu'une fois à peu près face à son but, et ralentit en arrivant
        const ecart = ang(Math.atan2(dx, dz) - a.yaw)
        a.yaw += borne(ecart * 3.5, -2, 2) * dt
        const face = Math.max(0, Math.cos(ecart))
        a.v += (a.vit * face * face * Math.min(1, d / 0.8 + 0.15) - a.v) * Math.min(1, dt * 3)
        // la tête se tourne la première
        a.vise = borne(ecart, -0.8, 0.8)
      }
    }
    a.x += Math.sin(a.yaw) * a.v * dt; a.z += Math.cos(a.yaw) * a.v * dt
    a.y = z.relief ? z.relief(a.x, a.z) : 0
  }

  /** Garde en ronde : il ralentit au bout, s'arrête, regarde alentour, puis fait demi-tour sur place, face au village. */
  private patrouiller(a: Agent, dt: number) {
    const r = a.ronde!
    if (a.demiTour) {
      const pas = Math.sign(a.demiTour) * 2.2 * dt
      if (Math.abs(pas) >= Math.abs(a.demiTour)) { a.yaw += a.demiTour; a.demiTour = 0; a.sens = -a.sens! }
      else { a.yaw += pas; a.demiTour -= pas }
      a.v = 0
    } else if (a.attente! > 0) {
      a.attente! -= dt
      a.v *= Math.max(0, 1 - dt * 6)
      this.flaner(a, dt, 0.9)
      if (a.attente! <= 0) {
        // la gauche du corps est (cos cap, −sin cap) : on tourne du côté des maisons
        const gauche = -Math.sin(a.yaw) * (r.dedans ?? 1) > 0
        a.demiTour = (gauche ? 1 : -1) * Math.PI
      }
    } else {
      const fin = a.sens! > 0 ? r.x1 : r.x0, reste = (fin - a.x) * a.sens!
      a.v += (a.vit * Math.min(1, reste / 0.9 + 0.2) - a.v) * Math.min(1, dt * 3)
      a.x += a.sens! * a.v * dt
      if (reste <= 0.03) { a.x = fin; a.attente = 1.2 + Math.random() * 2 }
    }
    a.z = r.z
  }

  private vider() {
    for (const x of this.ims) { this.groupe.remove(x); x.dispose() }
    if (this.halos) { this.groupe.remove(this.halos); this.halos.geometry.dispose(); (this.halos.material as THREE.Material).dispose(); this.halos = null }
    this.ims = []
    this.agents = []
  }
}
