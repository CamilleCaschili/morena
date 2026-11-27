/*
 * Habitants du village en 3D : passants dans les rues, paysans au travail sur les terrains de production,
 * miliciens de garde aux portes et en ronde le long des palissades. Des personnages simples dessinés en masse
 * (une forme instanciée par partie du corps), animés à chaque image. Leur nombre suit la population et l'armée.
 * Le soir, quand les lampadaires s'allument, passants et paysans rentrent chez eux ; les gardes restent,
 * une torche à la main. Unités : mètres, coordonnées de la scène.
 */
import * as THREE from 'three'

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Ce qu'il faut savoir du village pour le peupler. */
export interface Peuplement {
  /** rues : coins du quadrillage (position) et voisins joignables par une rue praticable (ponts compris) */
  noeuds: Map<string, [number, number]>
  voisins: Map<string, string[]>
  /** terrains où l'on travaille dehors : zone praticable, nombre de travailleurs, hauteur du sol si en pente */
  travaux: { r: Rect; n: number; relief?: (x: number, z: number) => number }[]
  /** murs des bâtiments : les paysans n'y vont pas */
  pleins: Rect[]
  /** rondes le long des palissades (segment en x, à z fixe) et postes devant les portes */
  rondes: { z: number; x0: number; x1: number }[]
  postes: { x: number; z: number; yaw: number }[]
  passants: number
  gardes: number
}

type Role = 'passant' | 'paysan' | 'garde'
interface Agent {
  role: Role
  x: number; y: number; z: number; yaw: number
  vit: number; phase: number
  /** amplitude du pas (0 à l'arrêt), penché en avant (travail), bras tendus en avant */
  pas: number; penche: number; bras: number
  /** nuit au-delà de laquelle il rentre chez lui (passants, paysans) */
  seuil: number
  dehors: boolean; rentre: boolean
  // passant : d'un coin à l'autre, sur le côté droit de la rue
  de?: string; vers?: string; t?: number; cote?: number
  // paysan : allées et venues sur son terrain, pauses de travail
  zone?: Peuplement['travaux'][number]; cx?: number; cz?: number; travail?: number
  // garde : ronde (aller-retour) ou poste fixe
  ronde?: Peuplement['rondes'][number]; sens?: number
}

const TUNIQUES = [0x8a3b2e, 0x3f5f80, 0x4f6b45, 0xa08050, 0x6b4a2e, 0x7a6a5a, 0x5a4a6a, 0xb08a5a, 0x2f6f6f]
const JAMBES = [0x4a3a2a, 0x3a3a3a, 0x5a4a3a, 0x4a4a5a]
const PEAUX = [0xe0b48a, 0xd8a87a, 0xc49070, 0xf0c8a0, 0xa87a5a]
const COIFFES = [0x5a4030, 0x2a1e14, 0x8a6a48, 0xe8e0d0, 0x6b4423, 0xb8a888]
const hasard = (k: number) => { const v = Math.sin(k * 12.9898 + 7.7) * 43758.5453; return v - Math.floor(v) }
const choix = <T>(l: T[], k: number) => l[Math.floor(hasard(k) * l.length) % l.length]

/* formes : chaque partie a son pivot à l'origine (hanche, épaule, cou) */
const GEO = {
  jambe: new THREE.BoxGeometry(0.14, 0.74, 0.15).translate(0, -0.37, 0),
  buste: new THREE.BoxGeometry(0.42, 0.56, 0.26).translate(0, 0.28, 0),
  bras: new THREE.BoxGeometry(0.11, 0.52, 0.12).translate(0, -0.26, 0),
  tete: new THREE.BoxGeometry(0.22, 0.24, 0.22).translate(0, 0.12, 0),
  coiffe: new THREE.BoxGeometry(0.26, 0.14, 0.26).translate(0, 0.07, -0.01),
  lance: new THREE.BoxGeometry(0.045, 2.05, 0.045).translate(0, 1.02, 0),
  pointe: new THREE.ConeGeometry(0.06, 0.2, 4).translate(0, 2.15, 0),
  baton: new THREE.CylinderGeometry(0.025, 0.03, 0.55, 5).translate(0, 0.27, 0),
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
const matCorps = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true })
const matFer = new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.5, metalness: 0.4, flatShading: true })
const matBoisLance = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9, flatShading: true })
/** flamme des torches : elle brille la nuit (voir update) */
const matFlamme = new THREE.MeshStandardMaterial({ color: 0xffb050, emissive: 0xff7a1a, emissiveIntensity: 0, roughness: 0.6, flatShading: true })
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)

export class Habitants {
  groupe = new THREE.Group()
  private agents: Agent[] = []
  private p: Peuplement | null = null
  private ims: Record<string, THREE.InstancedMesh> = {}
  /** halo des torches des gardes, la nuit */
  private halos: THREE.Points | null = null
  private t = 0

  /** Recrée tous les habitants pour ce village (positions de départ tirées au hasard, mais toujours les mêmes). */
  peupler(p: Peuplement) {
    this.vider()
    this.p = p
    const ag: Agent[] = []
    const base = (role: Role, k: number): Agent => ({ role, x: 0, y: 0, z: 0, yaw: 0, vit: 0, phase: hasard(k) * 6, pas: 0, penche: 0, bras: 0, seuil: 0, dehors: true, rentre: false })
    // passants : répartis sur les rues
    const cles = [...p.voisins.keys()].filter(k => (p.voisins.get(k)?.length ?? 0) > 0)
    if (cles.length > 1) for (let i = 0; i < p.passants; i++) {
      const a = base('passant', i)
      a.de = cles[Math.floor(hasard(i + 11) * cles.length)]
      const vs = p.voisins.get(a.de)!
      a.vers = vs[Math.floor(hasard(i + 23) * vs.length)]
      a.t = hasard(i + 31); a.cote = hasard(i + 37) < 0.5 ? -1 : 1
      a.vit = 1.0 + hasard(i + 41) * 0.55
      a.seuil = 0.12 + hasard(i + 43) * 0.45
      ag.push(a)
    }
    // paysans : sur chaque terrain de production
    let k = 100
    for (const z of p.travaux) for (let i = 0; i < z.n; i++, k++) {
      const a = base('paysan', k)
      a.zone = z; a.vit = 0.6 + hasard(k + 5) * 0.3; a.seuil = 0.05 + hasard(k + 7) * 0.25
      const [x, zz] = this.cibleLibre(z, k) ?? [(z.r.x0 + z.r.x1) / 2, (z.r.z0 + z.r.z1) / 2]
      a.x = x; a.z = zz; a.cx = x; a.cz = zz; a.travail = hasard(k + 9) * 4
      ag.push(a)
    }
    // gardes : d'abord aux postes, puis en ronde
    k = 500
    for (let i = 0; i < p.gardes; i++, k++) {
      const a = base('garde', k)
      if (i < p.postes.length) { const s = p.postes[i]; a.x = s.x; a.z = s.z; a.yaw = s.yaw }
      else if (p.rondes.length) {
        const r = p.rondes[(i - p.postes.length) % p.rondes.length]
        a.ronde = r; a.sens = hasard(k) < 0.5 ? -1 : 1; a.vit = 0.9 + hasard(k + 3) * 0.2
        a.x = r.x0 + (r.x1 - r.x0) * hasard(k + 5); a.z = r.z
      } else continue
      ag.push(a)
    }
    this.agents = ag
    const n = Math.max(1, ag.length), nGardes = Math.max(1, ag.filter(a => a.role === 'garde').length)
    const im = (nom: string, geo: THREE.BufferGeometry, m: THREE.Material, nb = n) => {
      const x = new THREE.InstancedMesh(geo, m, nb)
      x.frustumCulled = false; x.castShadow = false; x.receiveShadow = true
      this.ims[nom] = x; this.groupe.add(x)
      return x
    }
    for (const nom of ['jambeG', 'jambeD']) im(nom, GEO.jambe, matCorps)
    im('buste', GEO.buste, matCorps); im('brasG', GEO.bras, matCorps); im('brasD', GEO.bras, matCorps)
    im('tete', GEO.tete, matCorps); im('coiffe', GEO.coiffe, matCorps)
    im('lance', GEO.lance, matBoisLance, nGardes); im('pointe', GEO.pointe, matFer, nGardes)
    im('baton', GEO.baton, matBoisLance, nGardes); im('flamme', GEO.flamme, matFlamme, nGardes)
    const gh = new THREE.BufferGeometry(); gh.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nGardes * 3), 3))
    this.halos = new THREE.Points(gh, new THREE.PointsMaterial({ map: lueur(), color: 0xff9a40, size: 1.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.halos.frustumCulled = false; this.halos.visible = false
    this.groupe.add(this.halos)
    // couleurs : tenue de chacun ; les gardes en tabard rouge et casque de fer
    const c = new THREE.Color()
    ag.forEach((a, i) => {
      const g = a.role === 'garde'
      const tunique = g ? (hasard(i + 3) < 0.5 ? 0xb3352b : 0x8a2a22) : choix(TUNIQUES, i * 3 + 1)
      for (const nom of ['buste', 'brasG', 'brasD']) this.ims[nom].setColorAt(i, c.setHex(tunique))
      for (const nom of ['jambeG', 'jambeD']) this.ims[nom].setColorAt(i, c.setHex(g ? 0x4a4d52 : choix(JAMBES, i * 5 + 2)))
      this.ims.tete.setColorAt(i, c.setHex(choix(PEAUX, i * 7 + 3)))
      this.ims.coiffe.setColorAt(i, c.setHex(g ? 0x9a9da2 : choix(COIFFES, i * 11 + 4)))
    })
    for (const x of Object.values(this.ims)) if (x.instanceColor) x.instanceColor.needsUpdate = true
    this.update(0, 0)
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

  /** dt : temps écoulé (0 : ne bouge pas) ; nuit : 0 le jour, 1 en pleine nuit */
  update(dt: number, nuit: number) {
    const p = this.p
    if (!p || !this.agents.length) return
    this.t += dt
    matFlamme.emissiveIntensity = nuit > 0.25 ? 2.2 : 0
    const torches = nuit > 0.25
    const m = new THREE.Matrix4(), base = new THREE.Matrix4(), haut = new THREE.Matrix4(), r = new THREE.Matrix4(), tr = new THREE.Matrix4(), t2 = new THREE.Matrix4()
    const v = new THREE.Vector3(), halos = this.halos?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
    if (this.halos) this.halos.visible = torches
    let g = 0
    this.agents.forEach((a, i) => {
      if (dt > 0) this.bouger(a, i, dt, nuit)
      const im = this.ims
      if (!a.dehors) {
        for (const nom of ['jambeG', 'jambeD', 'buste', 'brasG', 'brasD', 'tete', 'coiffe']) im[nom].setMatrixAt(i, ZERO)
        return
      }
      base.makeRotationY(a.yaw).setPosition(a.x, a.y, a.z)
      const s = Math.sin(a.phase) * a.pas
      im.jambeG.setMatrixAt(i, m.multiplyMatrices(base, tr.makeTranslation(-0.1, 0.78, 0)).multiply(r.makeRotationX(s)))
      im.jambeD.setMatrixAt(i, m.multiplyMatrices(base, tr.makeTranslation(0.1, 0.78, 0)).multiply(r.makeRotationX(-s)))
      // le haut du corps pivote à la hanche (penché pour travailler) et balance un peu en marchant
      haut.multiplyMatrices(base, tr.makeTranslation(0, 0.78 + Math.abs(s) * 0.05, 0)).multiply(r.makeRotationX(a.penche))
      im.buste.setMatrixAt(i, haut)
      im.tete.setMatrixAt(i, m.multiplyMatrices(haut, tr.makeTranslation(0, 0.6, 0)))
      im.coiffe.setMatrixAt(i, m.multiplyMatrices(haut, tr.makeTranslation(0, 0.78, 0)))
      const garde = a.role === 'garde'
      im.brasG.setMatrixAt(i, m.multiplyMatrices(haut, tr.makeTranslation(-0.27, 0.54, 0)).multiply(r.makeRotationX(garde && torches ? -1.4 : -s * 0.8 + a.bras)))
      im.brasD.setMatrixAt(i, m.multiplyMatrices(haut, tr.makeTranslation(0.27, 0.54, 0)).multiply(r.makeRotationX(garde ? -0.35 : s * 0.8 + a.bras)))
      if (garde) {
        // la lance à droite, la torche à gauche la nuit
        const lance = m.multiplyMatrices(base, tr.makeTranslation(0.33, 0.25, 0.14))
        im.lance.setMatrixAt(g, lance); im.pointe.setMatrixAt(g, lance)
        if (torches) {
          t2.multiplyMatrices(base, tr.makeTranslation(-0.3, 1.25, 0.42))
          im.baton.setMatrixAt(g, t2); im.flamme.setMatrixAt(g, t2)
          if (halos) { v.set(0, 0.68, 0).applyMatrix4(t2); halos.setXYZ(g, v.x, v.y, v.z) }
        } else { im.baton.setMatrixAt(g, ZERO); im.flamme.setMatrixAt(g, ZERO) }
        g++
      }
    })
    for (const x of Object.values(this.ims)) x.instanceMatrix.needsUpdate = true
    if (halos) halos.needsUpdate = true
  }

  private bouger(a: Agent, i: number, dt: number, nuit: number) {
    const p = this.p!
    if (a.role === 'passant') {
      // le soir venu il rentre (il disparaît au prochain coin de rue) ; il ressort au matin
      if (a.dehors && nuit > a.seuil) a.rentre = true
      if (!a.dehors) {
        if (nuit < a.seuil - 0.08) { a.dehors = true; a.rentre = false; a.t = 0 }
        else return
      }
      const A = p.noeuds.get(a.de!), B = p.noeuds.get(a.vers!)
      if (!A || !B) { a.dehors = false; return }
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1
      a.t! += a.vit * dt / L
      if (a.t! >= 1) {
        if (a.rentre) { a.dehors = false; return }
        const vs = (p.voisins.get(a.vers!) ?? []).filter(v => v !== a.de)
        const suite = vs.length ? vs[Math.floor(hasard(i * 7 + this.t * 13) * vs.length)] : a.de!
        a.de = a.vers; a.vers = suite; a.t = 0
        return
      }
      const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, d = 0.5 * a.cote!
      a.x = A[0] + (B[0] - A[0]) * a.t! - uz * d; a.z = A[1] + (B[1] - A[1]) * a.t! + ux * d
      a.yaw = Math.atan2(ux, uz); a.pas = 0.5; a.phase += dt * a.vit * 4.4
    } else if (a.role === 'paysan') {
      const z = a.zone!
      if (nuit > a.seuil) { a.dehors = false; return }
      a.dehors = true
      if (a.travail! > 0) {
        // au travail : penché, les bras qui vont et viennent
        a.travail! -= dt; a.pas = 0
        a.penche = 0.55 + 0.25 * Math.sin(this.t * 2.4 + i); a.bras = -0.9 + 0.3 * Math.sin(this.t * 2.4 + i)
        if (a.travail! <= 0) { const c = this.cibleLibre(z, i * 31 + Math.floor(this.t)); if (c) [a.cx, a.cz] = c }
      } else {
        a.penche *= Math.max(0, 1 - dt * 4); a.bras *= Math.max(0, 1 - dt * 4)
        const dx = a.cx! - a.x, dz = a.cz! - a.z, d = Math.hypot(dx, dz)
        if (d < 0.25) a.travail = 3 + hasard(i + this.t) * 5
        else { a.x += dx / d * a.vit * dt; a.z += dz / d * a.vit * dt; a.yaw = Math.atan2(dx, dz); a.pas = 0.4; a.phase += dt * a.vit * 4.4 }
      }
      a.y = z.relief ? z.relief(a.x, a.z) : 0
    } else if (a.ronde) {
      // ronde le long de la palissade, demi-tour au bout
      const r = a.ronde
      a.x += a.sens! * a.vit * dt
      if (a.x > r.x1) { a.x = r.x1; a.sens = -1 }
      if (a.x < r.x0) { a.x = r.x0; a.sens = 1 }
      a.z = r.z; a.yaw = a.sens! > 0 ? Math.PI / 2 : -Math.PI / 2; a.pas = 0.45; a.phase += dt * a.vit * 4.4
    }
  }

  private vider() {
    for (const x of Object.values(this.ims)) { this.groupe.remove(x); x.dispose() }
    if (this.halos) { this.groupe.remove(this.halos); this.halos.geometry.dispose(); (this.halos.material as THREE.Material).dispose(); this.halos = null }
    this.ims = {}
    this.agents = []
  }
}
