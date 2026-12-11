<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { store, demo, moi, modifier } from '../logic/store'
import { rejoindreBalade, type Balade } from '../logic/balade'
import { normOrdre, prevision, decrireProduction, effetsDe, decrireEffet, cnt, chantiers, detailProduction, nbTxt, jauges, texteRepousses, planDe, figer, nbReligieux } from '../logic/regles'
import { placesLibres, cleInstance, memePlace, horsPlan, fixe, monastique, avantPoste, type Option, type Place, type Reperee } from '../logic/plan'
import { saisonDe, dateMin, dateDe, nomMois, anDe, SAISONS, ORDRE_SAISONS, type Saison } from '../logic/calendrier'
import { BI, CATS, RES, JAUGES, type CatKey, type JaugeKey } from '../data/catalogue'
import { DORTOIRS, PAR_DORTOIR, type Religieux } from '../data/economie'
import { ZONES, zonesAvec, sansAccents } from '../logic/zones'
import type { VillageScene, Mode, Selection, Graphismes } from '../three/scene'
import Joystick from './Joystick.vue'

const props = defineProps<{ actif: boolean }>()

const hote = ref<HTMLDivElement | null>(null)
const cadre = ref<HTMLDivElement | null>(null)
// plein écran natif si possible ; sinon (iPhone) la vue occupe toute la fenêtre en CSS
const pleinEcran = ref(false)
const pleinCss = ref(false)
type DocFs = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> }
type ElFs = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
const elementPlein = () => document.fullscreenElement ?? (document as DocFs).webkitFullscreenElement ?? null
async function basculerPleinEcran() {
  const el = cadre.value as ElFs | null
  if (!el) return
  if (pleinCss.value) { pleinCss.value = false; pleinEcran.value = false; return }
  if (elementPlein()) {
    const d = document as DocFs
    await (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.())
    return
  }
  try {
    if (el.requestFullscreen) await el.requestFullscreen()
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen()
    else throw new Error('indisponible')
  } catch {
    pleinCss.value = true; pleinEcran.value = true
  }
}
const majPlein = () => { pleinEcran.value = pleinCss.value || elementPlein() === cadre.value }
const echap = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null
  if (e.key === '/' && props.actif && histoire.value == null && !(t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) {
    e.preventDefault(); champ.value?.focus(); return
  }
  if (e.key === 'Escape' && deplacement.value) { finirDeplacement(); return }
  if (e.key === 'Escape' && photo.value) { fermerPhoto(); return }
  if (e.key === 'Escape' && histoire.value != null) { fermerHistoire(); return }
  if (e.key === 'Escape' && pleinCss.value) { pleinCss.value = false; pleinEcran.value = false }
}
let scene: VillageScene | null = null
let balade: Balade | null = null
let monId = ''
let presence = 0
// fermeture de l'onglet : on prévient les autres tout de suite
const quitter = () => balade?.partir()
const skin = computed(() => moi()?.skin || 'villageois')
watch(skin, s => { if (monId) scene?.setMoi(monId, s) })
// graphismes : choix du joueur et dernier niveau trouvé par le mode auto, propres à cet appareil
const lire = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const ecrire = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* rien */ } }
const NOMS_NIVEAU = ['basse', 'moyenne', 'haute']
const graphismes = ref<Graphismes>((['auto', 'haute', 'moyenne', 'basse'] as const).find(g => g === lire('morena-graphismes')) ?? 'auto')
const niveau = ref<number | null>(null)
function choisirGraphismes() {
  ecrire('morena-graphismes', graphismes.value)
  scene?.setGraphismes(graphismes.value)
  niveau.value = scene?.niveauActuel ?? null
}
const puce = ref('')
const logiciel = ref(false)
const nbAutres = ref(0)
const troisieme = ref(true)
const erreur3d = ref('')
const mode = ref<Mode>('maquette')
const nuit = ref(false)
const sel = ref<Selection | null>(null)
const survol = ref<{ nom: string; x: number; y: number } | null>(null)
const tactile = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

const v = computed(() => store.village!)
const ordre = computed(() => normOrdre(v.value.etat))
const enChantier = computed(() => chantiers(v.value.etat).map(c => c.id))
const plan = computed(() => planDe(v.value.etat))
/* ── Histoire du village : on le revoit grandir, bâtiment par bâtiment, dans l'ordre où il a été construit ── */
/** nombre de bâtiments affichés, ou null : le village d'aujourd'hui */
const histoire = ref<number | null>(null)
const lecture = ref(false)
let minuteur = 0
const ordreVu = computed(() => histoire.value == null ? ordre.value : ordre.value.slice(0, histoire.value))
const planVu = computed(() => histoire.value == null ? plan.value : { ...plan.value, bat: plan.value.bat.filter(x => x.k < histoire.value!), chantiers: [] })
/** gisements prospectés (pas dans l'histoire : on y montre les bâtiments seuls) */
const gisVus = computed(() => histoire.value != null ? [] : (v.value.etat.gisements || []).map(g => ({
  res: g.res, mine: g.mine, chantier: (v.value.etat.chantiers || []).some(c => c.gisement === g.id),
})))
const sigPlan = computed(() => JSON.stringify([planVu.value.bat, planVu.value.chantiers]))
function ouvrirHistoire() {
  finirDeplacement()
  if (mode.value === 'balade') basculer('maquette')
  sel.value = null; scene?.setSelection(null)
  histoire.value = 1
  jouerHistoire()
}
function jouerHistoire() {
  if (histoire.value == null) return
  if (histoire.value >= ordre.value.length) histoire.value = 1
  lecture.value = true
  clearInterval(minuteur)
  minuteur = window.setInterval(() => {
    if (histoire.value == null || histoire.value >= ordre.value.length) { pauseHistoire(); return }
    histoire.value++
  }, 900)
}
function pauseHistoire() { lecture.value = false; clearInterval(minuteur) }
function fermerHistoire() { pauseHistoire(); histoire.value = null }

/* ── Habitants : autant de passants que la population le permet, des gardes selon l'armée ── */
const soldats = computed(() => Object.values(v.value.etat.armee ?? {}).reduce((t: number, n) => t + (n ?? 0), 0))
const habitantsVus = computed((): [number | null, number, number, number] => {
  const pop = v.value.etat.villageois
  // en revoyant l'histoire, le village se peuple à mesure qu'il grandit, et les dortoirs du monastère aussi
  const k = histoire.value == null ? 1 : histoire.value / Math.max(1, ordre.value.length)
  const religieux = (r: Religieux) => Math.min(nbReligieux(v.value.etat, r), PAR_DORTOIR * ordreVu.value.filter(id => id === DORTOIRS[r]).length)
  return [pop == null ? null : Math.round(pop * k), Math.round(soldats.value * k), religieux('moines'), religieux('nonnes')]
})
watch(habitantsVus, (h, avant) => { if (h.some((x, i) => x !== avant[i])) scene?.setHabitants(...h) })
/* ── Aller à un quartier : la caméra y vole, ou le promeneur y est mené ── */
/** quartiers où il y a quelque chose : bâtiments, chantiers et mines des gisements */
const zones = computed(() => zonesAvec([
  ...ordreVu.value, ...(histoire.value == null ? enChantier.value : []),
  ...gisVus.value.filter(g => g.mine).map(g => `mine:${g.res}`),
]))
function allerA(e: Event) {
  const el = e.target as HTMLSelectElement, id = el.value
  el.value = ''
  el.blur()
  if (!id) return
  scene?.allerA(ZONES.find(z => z.id === id) ?? null)
}

/* ── Chercher un bâtiment : les noms se filtrent à chaque lettre (accents et majuscules ignorés) ── */
const requete = ref('')
const champ = ref<HTMLInputElement | null>(null)
const listeOuverte = ref(false)
const choixRes = ref(0)
const lieuDe = (id: string) => monastique(id) ? 'Monastère' : avantPoste(id) ? 'Avant-poste' : ''
const resultats = computed(() => {
  const mots = sansAccents(requete.value).split(/\s+/).filter(Boolean)
  if (!mots.length) return []
  const vus = new Map<string, { cle: string; id: string; nom: string; n: number; chantier: boolean; lieu: string; rang: number }>()
  const ajouter = (id: string, chantier: boolean) => {
    const cle = (chantier ? 'c:' : '') + id, deja = vus.get(cle)
    if (deja) { deja.n++; return }
    const nom = BI[id]?.nom ?? id, n = sansAccents(nom)
    if (!mots.every(m => n.includes(m))) return
    // d'abord les noms qui commencent par ce qu'on tape, puis ceux dont un mot commence ainsi
    const rang = n.startsWith(mots[0]) ? 0 : n.split(/[\s'’/()-]+/).some(w => w.startsWith(mots[0])) ? 1 : 2
    vus.set(cle, { cle, id, nom, n: 1, chantier, lieu: lieuDe(id), rang })
  }
  for (const id of ordre.value) ajouter(id, false)
  for (const id of enChantier.value) ajouter(id, true)
  return [...vus.values()].sort((a, b) => a.rang - b.rang || +a.chantier - +b.chantier || a.nom.localeCompare(b.nom, 'fr')).slice(0, 8)
})
watch(requete, () => { choixRes.value = 0; listeOuverte.value = true })
function choisirResultat(r: { id: string; chantier: boolean }) {
  requete.value = ''
  listeOuverte.value = false
  champ.value?.blur()
  if (r.chantier) {
    // plusieurs chantiers du même bâtiment : chaque recherche passe au suivant
    const ks = enChantier.value.flatMap((x, k) => x === r.id ? [k] : [])
    const k = sel.value?.chantier && sel.value.id === r.id ? ks.indexOf(sel.value.index - 100000) : -1
    montrerChantier(ks[(k + 1) % ks.length], false)
  } else montrer(r.id, false)
}
function toucheRecherche(e: KeyboardEvent) {
  const n = resultats.value.length
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); listeOuverte.value = true; choixRes.value = (choixRes.value + 1) % n }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); choixRes.value = (choixRes.value - 1 + n) % n }
  else if (e.key === 'Enter' && n) { e.preventDefault(); choisirResultat(resultats.value[Math.min(choixRes.value, n - 1)]) }
  else if (e.key === 'Escape') { requete.value = ''; listeOuverte.value = false; champ.value?.blur() }
}

/* ── Photo du village, à garder ou à partager ── */
const photo = ref<{ url: string; nom: string; fichier: File } | null>(null)
const photoEnCours = ref(false)
async function photographier() {
  if (!scene || photoEnCours.value) return
  photoEnCours.value = true
  try {
    const j = v.value.etat.jour, pop = v.value.etat.villageois
    const religieux = habitantsVus.value[2] + habitantsVus.value[3]
    const legende = [dateDe(j), SAISONS[saison.value], `${ordreVu.value.length} bâtiments`, pop ? `${pop} villageois` : '', religieux ? `${religieux} moines et nonnes` : ''].filter(Boolean).join(' · ')
    const blob = await scene.photo('Morena', legende)
    if (!blob) return
    const nom = `morena-${nomMois(j)}-an-${anDe(j)}.png`
    fermerPhoto()
    photo.value = { url: URL.createObjectURL(blob), nom, fichier: new File([blob], nom, { type: 'image/png' }) }
  } finally { photoEnCours.value = false }
}
function fermerPhoto() { if (photo.value) URL.revokeObjectURL(photo.value.url); photo.value = null }
const peutPartager = computed(() => !!photo.value && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [photo.value.fichier] }))
async function partager() {
  const p = photo.value; if (!p) return
  try { await navigator.share({ files: [p.fichier], title: 'Morena' }) } catch { /* partage annulé */ }
}

/* ── Déplacer un bâtiment ou un chantier : on choisit une place libre sur la carte ── */
const deplacement = ref<{ index: number; id: string; chantier: boolean } | null>(null)
/** le bâtiment ou chantier déplacé, dans le plan : sa place actuelle compte comme libre */
const repere = (d: { index: number; chantier: boolean }): Reperee => d.chantier ? { k: d.index - 100000, chantier: true } : { k: d.index, chantier: false }
const proposer = () => { const d = deplacement.value; if (d) scene?.setPlacement(placesLibres(plan.value, d.id, repere(d)), poser) }
function deplacer(s: { index: number; id: string; chantier?: boolean }) {
  if (mode.value === 'balade') basculer('maquette')
  deplacement.value = { index: s.index, id: s.id, chantier: !!s.chantier }
  sel.value = null; scene?.setSelection(null)
  proposer()
}
function finirDeplacement() { deplacement.value = null; scene?.setPlacement(null) }
async function poser(x: Option) {
  const d = deplacement.value; if (!d) return
  finirDeplacement()
  const nom = BI[d.id]?.nom ?? d.id
  const place: Place = x.o ? [x.c[0], x.c[1], 1] : [x.c[0], x.c[1]]
  await modifier(e => {
    const avant = figer(e)
    if (!placesLibres(planDe(e), d.id, repere(d)).some(y => memePlace(place, y))) return false
    const o = normOrdre(e), ch = chantiers(e)
    if (d.chantier) {
      const y = ch[d.index - 100000]; if (y?.id !== d.id) return false
      y.place = place
    } else {
      if (o[d.index] !== d.id) return false
      ;(e.places ||= {})[cleInstance(o, d.index)] = place
    }
    const rep = [...avant, ...figer(e)].filter(id => id !== d.id)
    return [{ type: 'constr', texte: `${d.chantier ? 'Chantier déplacé' : 'Bâtiment déplacé'} : ${nom}.` + texteRepousses(rep) }]
  })
}
// un chantier lancé depuis Construire avec « choisir l'emplacement »
watch(() => [store.placerChantier, props.actif] as const, ([k, a]) => {
  if (k == null || !a || !scene) return
  store.placerChantier = null
  const id = chantiers(v.value.etat)[k]?.id
  if (id) deplacer({ index: 100000 + k, id, chantier: true })
})
// la vue suit la saison du mois en cours ; on peut en regarder une autre pour essayer
const apercu = ref<'' | Saison>('')
const saison = computed<Saison>(() => apercu.value || saisonDe(v.value.etat.jour))
watch(saison, s => scene?.setSaison(s))

onMounted(async () => {
  try {
    const { VillageScene } = await import('../three/scene')
    const { puceGraphique, rendeLogiciel } = await import('../three/scene')
    puce.value = puceGraphique(); logiciel.value = rendeLogiciel(puce.value)
    const auto = Number(lire('morena-niveau-auto'))
    scene = new VillageScene(hote.value!, { graphismes: graphismes.value, niveauAuto: lire('morena-niveau-auto') != null && auto >= 0 && auto <= 2 ? auto : null })
    niveau.value = scene.niveauActuel
    scene.onNiveau = n => { niveau.value = n; ecrire('morena-niveau-auto', String(n)) }
    scene.onSelect = s => { sel.value = s; scene?.setSelection(s?.index ?? null) }
    scene.onHover = (nom, x, y) => {
      if (!nom) { survol.value = null; return }
      const r = hote.value!.getBoundingClientRect()
      survol.value = { nom, x: x - r.left, y: y - r.top }
    }
    scene.setSaison(saison.value)
    scene.setVillage(ordreVu.value, v.value.etat.empl || [], planVu.value, gisVus.value)
    scene.setHabitants(...habitantsVus.value)
    scene.setActif(props.actif)
    if (store.placerChantier != null) { const k = store.placerChantier; store.placerChantier = null; const id = chantiers(v.value.etat)[k]?.id; if (id) deplacer({ index: 100000 + k, id, chantier: true }) }
    // balade à plusieurs : en démo, chaque onglet est un visiteur différent
    const id = demo ? 'demo-' + Math.random().toString(36).slice(2, 8) : (moi()?.user_id ?? 'inconnu')
    const nom = demo ? `Visiteur ${Math.floor(Math.random() * 90) + 10}` : (moi()?.pseudo || 'Joueur')
    scene.setMoi(id, skin.value)
    scene.onAutres = n => { nbAutres.value = n }
    balade = rejoindreBalade(id, nom, m => scene?.majAutre(m.id, m.pseudo, m, m.skin), i => scene?.retirerAutre(i))
    scene.onBouge = p => balade?.envoyer(p, skin.value)
    monId = id
    // signal de présence indépendant de l'affichage : le navigateur fige les animations d'une fenêtre
    // cachée ou recouverte, mais le joueur est toujours là
    presence = window.setInterval(() => { const p = scene?.positionBalade(); if (p) balade?.envoyer(p, skin.value) }, 2000)
  } catch (e) {
    erreur3d.value = 'La vue 3D ne peut pas s’afficher sur cet appareil (WebGL indisponible).'
    console.error(e)
  }
})
onMounted(() => {
  window.addEventListener('pagehide', quitter)
  document.addEventListener('fullscreenchange', majPlein)
  document.addEventListener('webkitfullscreenchange', majPlein)
  window.addEventListener('keydown', echap)
})
onBeforeUnmount(() => {
  clearInterval(presence)
  clearInterval(minuteur)
  fermerPhoto()
  window.removeEventListener('pagehide', quitter)
  balade?.fermer()
  scene?.dispose()
  document.removeEventListener('fullscreenchange', majPlein)
  document.removeEventListener('webkitfullscreenchange', majPlein)
  window.removeEventListener('keydown', echap)
})

watch(() => [ordreVu.value.join(','), (v.value.etat.empl || []).join(','), sigPlan.value, JSON.stringify(gisVus.value)], () => {
  scene?.setVillage(ordreVu.value, v.value.etat.empl || [], planVu.value, gisVus.value)
  // le plan a changé (un autre joueur a construit) : on repropose les places encore libres
  proposer()
  if (sel.value && (sel.value.chantier ? enChantier.value[sel.value.index - 100000] : ordre.value[sel.value.index]) !== sel.value.id) { sel.value = null; scene?.setSelection(null) }
})
// une nuit passe à chaque nouveau mois
watch(() => v.value.etat.jour, (n, a) => { if (a != null && n > a) scene?.jouerNuit() })
watch(() => props.actif, a => {
  if (!a && mode.value === 'balade') basculer('maquette')
  if (!a && deplacement.value) finirDeplacement()
  if (!a && histoire.value != null) fermerHistoire()
  if (!a && pleinEcran.value) basculerPleinEcran()
  scene?.setActif(a)
})

function basculer(m: Mode) {
  if (mode.value === 'balade' && m !== 'balade') balade?.partir()
  mode.value = m; scene?.setMode(m)
}
function basculerVue() { troisieme.value = !troisieme.value; scene?.setVue(troisieme.value) }
function basculerNuit() { nuit.value = !nuit.value; scene?.setNuit(nuit.value) }

const bat = computed(() => sel.value ? BI[sel.value.id] : null)
const infos = computed(() => {
  if (!bat.value) return null
  const c = sel.value?.chantier ? chantiers(v.value.etat)[sel.value.index - 100000] : null
  return {
    chantier: c ? `En construction : terminé en ${dateMin(c.fin)}, au prochain passage de mois.` : '',
    prod: decrireProduction(v.value.regles, bat.value.id),
    effets: effetsDe(v.value.regles, bat.value.id).map(decrireEffet),
    texte: bat.value.effet,
    nb: cnt(v.value.etat, bat.value.id),
    /** numéro de l'exemplaire montré, parmi ceux du même bâtiment */
    rang: c ? 0 : ordre.value.slice(0, (sel.value?.index ?? 0) + 1).filter(x => x === bat.value!.id).length,
  }
})

const fc = computed(() => prevision(v.value.etat, v.value.regles))
const lignesProd = computed(() => {
  const detail = detailProduction(v.value.etat, v.value.regles)
  return RES.map(r => ({ k: r.k, l: r.l, det: detail[r.k] ?? [], moy: nbTxt(Math.round(fc.value[r.k].attendu * 10) / 10), pos: fc.value[r.k].attendu > 0 }))
    .filter(x => x.det.length)
})
const jg = computed(() => jauges(v.value.etat))

const parCat = computed(() => {
  const m: Partial<Record<CatKey, { id: string; nom: string; n: number }[]>> = {}
  for (const [id, n] of Object.entries(v.value.etat.bat)) {
    const b = BI[id]; if (!b || !n) continue
    ;(m[b.cat] ??= []).push({ id, nom: b.nom, n })
  }
  return (Object.keys(CATS) as CatKey[]).filter(c => m[c]).map(c => ({ c, l: CATS[c], items: m[c]! }))
})
/** fait voir un bâtiment (ou un chantier) : la caméra y vole en maquette, le promeneur y est mené en balade */
function viser(s: Selection, defiler: boolean) {
  if (histoire.value != null) fermerHistoire()
  sel.value = s
  scene?.setSelection(s.index)
  if (mode.value === 'balade') scene?.mener(s.index)
  if (defiler) hote.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
function montrerChantier(k: number, defiler = true) {
  if (enChantier.value[k]) viser({ index: 100000 + k, id: enChantier.value[k], chantier: true }, defiler)
}
/** plusieurs exemplaires : chaque fois le suivant */
function montrer(id: string, defiler = true) {
  const is = ordre.value.flatMap((x, i) => x === id ? [i] : [])
  if (!is.length) return
  const k = sel.value && !sel.value.chantier && sel.value.id === id ? is.indexOf(sel.value.index) : -1
  viser({ index: is[(k + 1) % is.length], id }, defiler)
}
</script>

<template>
  <section>
    <p v-if="logiciel" class="banner" role="status">
      <template v-if="/basic render/i.test(puce)">
        Ton navigateur n'utilise pas la carte graphique : la 3D est calculée par le processeur et sera lente quels que soient les réglages.
        Vérifie d'abord dans les paramètres du navigateur (Système) que « Utiliser l'accélération graphique » est activé, puis relance-le.
        Si ça ne change rien, installe le pilote de ta carte graphique (site d'Intel, AMD ou NVIDIA) et redémarre.
      </template>
      <template v-else>
        Ton navigateur dessine la 3D sans la carte graphique ({{ puce }}) : ce sera lent quels que soient les réglages.
        Active l'accélération matérielle dans les paramètres du navigateur, ou essaie avec un autre navigateur.
      </template>
    </p>
    <div ref="cadre" class="scene" :class="{ balade: mode === 'balade', plein: pleinEcran, 'plein-css': pleinCss }">
      <div ref="hote" class="hote">
        <div v-if="erreur3d" class="erreur3d">{{ erreur3d }}</div>
      </div>

      <div class="barre">
        <div class="seg" role="group" aria-label="Mode de vue">
          <button type="button" :aria-pressed="mode === 'maquette'" @click="basculer('maquette')">Maquette</button>
          <button type="button" :aria-pressed="mode === 'balade'" @click="basculer('balade')">Se promener</button>
        </div>
        <select id="v-saison" v-model="apercu" class="saison" aria-label="Saison affichée">
          <option value="">Saison du mois ({{ SAISONS[saisonDe(v.etat.jour)] }})</option>
          <option v-for="sa in ORDRE_SAISONS" :key="sa" :value="sa">Aperçu : {{ SAISONS[sa] }}</option>
        </select>
        <select id="v-graphismes" v-model="graphismes" class="saison" aria-label="Qualité des graphismes" @change="choisirGraphismes">
          <option value="auto">Graphismes auto{{ niveau != null ? ` (${NOMS_NIVEAU[niveau]})` : '' }}</option>
          <option value="haute">Graphismes : haute</option>
          <option value="moyenne">Graphismes : moyenne</option>
          <option value="basse">Graphismes : basse</option>
        </select>
        <button class="btn small" type="button" @click="basculerNuit">{{ nuit ? 'Voir de jour' : 'Voir de nuit' }}</button>
        <select id="v-zone" class="saison zone" aria-label="Aller à un quartier" @change="allerA">
          <option value="" selected disabled>Aller à…</option>
          <option value="ensemble">{{ mode === 'balade' ? 'Porte du village' : 'Vue d’ensemble' }}</option>
          <option v-for="z in zones" :key="z.id" :value="z.id">{{ z.nom }}</option>
        </select>
        <div v-if="histoire == null" class="recherche">
          <input ref="champ" v-model="requete" type="search" placeholder="Chercher un bâtiment…" autocomplete="off" aria-label="Chercher un bâtiment (raccourci : /)"
            role="combobox" aria-autocomplete="list" aria-controls="v-resultats" :aria-expanded="listeOuverte && resultats.length > 0"
            :aria-activedescendant="listeOuverte && resultats.length ? 'v-res-' + choixRes : undefined"
            @focus="listeOuverte = true" @blur="listeOuverte = false" @keydown="toucheRecherche">
          <ul v-if="listeOuverte && requete.trim()" id="v-resultats" role="listbox" aria-label="Bâtiments trouvés">
            <li v-for="(r, k) in resultats" :id="'v-res-' + k" :key="r.cle" role="option" :aria-selected="k === choixRes" :class="{ actif: k === choixRes }"
              @mousedown.prevent="choisirResultat(r)" @mousemove="choixRes = k">
              <span class="nomres"><template v-if="r.chantier">Chantier : </template>{{ r.nom }}<b v-if="r.n > 1"> ×{{ r.n }}</b></span>
              <span v-if="r.lieu" class="lieu">{{ r.lieu }}</span>
            </li>
            <li v-if="!resultats.length" class="vide" aria-disabled="true">Aucun bâtiment de ce nom au village.</li>
          </ul>
        </div>
        <button v-if="mode === 'maquette' && ordre.length > 1" class="btn small" type="button" :aria-pressed="histoire != null" @click="histoire == null ? ouvrirHistoire() : fermerHistoire()">Histoire du village</button>
        <button class="btn small" type="button" :disabled="photoEnCours || !!erreur3d" @click="photographier">{{ photoEnCours ? 'Photo…' : 'Photo' }}</button>
        <button class="btn small" type="button" :aria-pressed="pleinEcran" @click="basculerPleinEcran">{{ pleinEcran ? 'Quitter le plein écran' : 'Plein écran' }}</button>
        <button v-if="mode === 'balade'" class="btn small" type="button" @click="basculerVue">{{ troisieme ? 'Vue à la 1re personne' : 'Voir mon personnage' }}</button>
        <span v-if="nbAutres" class="presents">{{ nbAutres }} {{ nbAutres > 1 ? 'autres joueurs' : 'autre joueur' }} en balade</span>
      </div>

      <p v-if="mode === 'balade'" class="aide">
        <template v-if="tactile">Joystick pour marcher, glisse pour regarder autour.</template>
        <template v-else>ZQSD ou flèches pour marcher, A / E pour tourner, Maj pour courir, glisse la souris pour regarder.</template>
      </p>
      <p v-else class="aide">Glisse ou A / E pour tourner, pince ou molette pour zoomer, touche un bâtiment pour sa fiche, touche deux fois le sol pour t’y rendre.</p>

      <div v-if="deplacement" class="placer">
        <span>Survole les cases vertes : le cadre jaune montre la place que prendra <b>{{ BI[deplacement.id]?.nom }}</b>, clique pour l'y poser. Les champs, mines et autres bâtiments de production ont leur place hors des murs.</span>
        <button class="btn small" type="button" @click="finirDeplacement">Annuler</button>
      </div>
      <div v-if="histoire != null" class="placer histoire">
        <button class="btn small" type="button" @click="lecture ? pauseHistoire() : jouerHistoire()">{{ lecture ? 'Pause' : 'Lecture' }}</button>
        <input v-model.number="histoire" type="range" min="1" :max="ordre.length" step="1" aria-label="Étape de la construction du village" @input="pauseHistoire">
        <span class="etape"><b>{{ histoire }} / {{ ordre.length }}</b> · {{ BI[ordre[histoire - 1]]?.nom }}</span>
        <button class="btn small" type="button" @click="fermerHistoire">Aujourd’hui</button>
      </div>
      <div v-if="photo" class="photo" role="dialog" aria-label="Photo du village">
        <img :src="photo.url" alt="Photo du village de Morena">
        <div class="row">
          <a class="btn small primary" :href="photo.url" :download="photo.nom">Télécharger</a>
          <button v-if="peutPartager" class="btn small" type="button" @click="partager">Partager</button>
          <button class="btn small" type="button" @click="fermerPhoto">Fermer</button>
        </div>
      </div>
      <div v-if="survol && !sel" class="bulle" :style="{ left: survol.x + 'px', top: survol.y + 'px' }">{{ survol.nom }}</div>

      <Joystick v-if="mode === 'balade' && tactile" @move="(x: number, y: number) => scene?.setJoystick(x, y)" />

      <aside v-if="bat && infos" class="fiche">
        <div class="fiche-hd">
          <div>
            <div class="nom">{{ bat.nom }}</div>
            <div v-if="infos.chantier" class="chantier">Chantier</div>
            <div class="muted cat">{{ CATS[bat.cat] }}<template v-if="infos.nb > 1"> · <template v-if="infos.rang">n° {{ infos.rang }} sur {{ infos.nb }}</template><template v-else>{{ infos.nb }} exemplaires</template></template></div>
          </div>
          <button class="btn small ghost" type="button" aria-label="Fermer la fiche" @click="sel = null; scene?.setSelection(null)">✕</button>
        </div>
        <p v-if="infos.chantier" style="margin:0">{{ infos.chantier }}</p>
        <ul v-if="infos.prod.length" class="prod"><li v-for="p in infos.prod" :key="p">{{ p }}</li></ul>
        <p v-else class="muted" style="margin:0">Ne produit rien.</p>
        <div v-if="infos.texte" class="effet">{{ infos.texte }}</div>
        <div v-if="sel && ((!horsPlan(sel.id) && !fixe(sel.id) && histoire == null) || (infos.rang && infos.nb > 1))" class="row">
          <button v-if="!horsPlan(sel.id) && !fixe(sel.id) && histoire == null" class="btn small" type="button" :disabled="store.enCours" @click="deplacer(sel)">Déplacer</button>
          <button v-if="infos.rang && infos.nb > 1 && histoire == null" class="btn small" type="button" @click="montrer(sel.id, false)">Exemplaire suivant</button>
        </div>
        <div v-for="e in infos.effets" :key="e" class="effet">Effet automatique : {{ e }}</div>
      </aside>
    </div>

    <div class="grille">
      <section>
        <h2>Production du mois</h2>
        <div v-if="lignesProd.length" class="tablewrap">
          <table>
            <thead><tr><th>Ressource</th><th>Origine</th><th class="r">Moyenne / mois</th></tr></thead>
            <tbody>
              <tr v-for="l in lignesProd" :key="l.k">
                <td><b>{{ l.l }}</b></td>
                <td class="muted"><div v-for="d in l.det" :key="d">{{ d }}</div></td>
                <td class="r num">{{ l.pos ? '+' : '' }}{{ l.moy }}</td>
              </tr>
            </tbody>
          </table>
          <p class="muted petit">La moyenne d’un dé est la moitié de ses faces plus ½ : 50,5 pour un d100, 10,5 pour un d20.</p>
        </div>
        <p v-else class="muted">Aucune production pour l'instant.</p>
        <h2>Jauges du village</h2>
        <div class="tablewrap">
          <table><tbody>
            <tr v-for="(l, k) in JAUGES" :key="k">
              <td><b>{{ l }}</b></td>
              <td class="muted"><div v-for="d in jg[k as JaugeKey].detail" :key="d">{{ d }}</div><div v-if="!jg[k as JaugeKey].detail.length">Aucun bâtiment n’y contribue.</div></td>
              <td class="r num"><b>{{ jg[k as JaugeKey].total }}</b></td>
            </tr>
          </tbody></table>
        </div>
      </section>
      <section>
        <h2>Bâtiments construits</h2>
        <div v-if="parCat.length" class="cats">
          <div v-for="g in parCat" :key="g.c">
            <h3 style="margin-top:0">{{ g.l }}</h3>
            <div class="tags">
              <button v-for="b in g.items" :key="b.id" class="tag" type="button" @click="montrer(b.id)">
                {{ b.nom }}<b v-if="b.n > 1">×{{ b.n }}</b>
              </button>
            </div>
          </div>
        </div>
        <p v-else class="muted">Aucun bâtiment.</p>
        <template v-if="enChantier.length">
          <h3>Chantiers en cours</h3>
          <div class="tags">
            <button v-for="(c, k) in chantiers(v.etat)" :key="k" class="tag chantier" type="button" @click="montrerChantier(k)">
              {{ BI[c.id]?.nom ?? c.id }} · fin en {{ dateMin(c.fin) }}
            </button>
          </div>
        </template>
      </section>
    </div>
  </section>
</template>

<style scoped>
.scene { position: relative; border-radius: var(--r); overflow: hidden; border: 1px solid var(--line); background: #9cc6e6 }
.hote { height: min(68vh, 620px); min-height: 340px; position: relative }
.scene.plein { border-radius: 0; border: 0 }
.scene.plein .hote { height: 100%; min-height: 0 }
.scene:fullscreen { width: 100%; height: 100% }
.scene.plein-css { position: fixed; inset: 0; z-index: 1000; height: 100dvh }
.erreur3d { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; text-align: center; color: #1b2127; font-weight: 600 }
.barre { position: absolute; top: 10px; left: 10px; display: flex; gap: 8px; flex-wrap: wrap }
.presents { align-self: center; background: rgba(20,24,28,.72); color: #fff; padding: 4px 10px; border-radius: 999px; font-size: .85rem; font-weight: 700 }
.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--raised) }
.seg button { border: 0; background: transparent; padding: 6px 12px; font-weight: 700; color: var(--muted) }
.seg button[aria-pressed="true"] { background: var(--fg); color: var(--bg) }
.aide { position: absolute; bottom: 10px; left: 10px; right: 10px; margin: 0; font-size: .85rem; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.7); pointer-events: none }
.bulle { position: absolute; transform: translate(12px, -28px); background: rgba(20,24,28,.85); color: #fff; padding: 3px 8px; border-radius: 6px; font-size: .85rem; pointer-events: none; white-space: nowrap }
.fiche { position: absolute; top: 10px; right: 10px; width: min(320px, calc(100% - 20px)); background: var(--raised); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 10px 30px rgba(0,0,0,.25) }
.placer { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); width: min(560px, calc(100% - 20px)); background: var(--raised); border: 2px solid #e0b100; border-radius: 10px; padding: 10px 12px; display: flex; gap: 10px; align-items: center; box-shadow: 0 10px 30px rgba(0,0,0,.25); font-size: .9rem }
.histoire input[type=range] { flex: 1; min-width: 80px; accent-color: #b07d12 }
.histoire .etape { min-width: 0; flex: 0 1 auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums }
.photo { position: absolute; inset: 0; background: rgba(10,14,20,.72); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 16px }
.photo img { max-width: 100%; max-height: calc(100% - 60px); border-radius: 8px; box-shadow: 0 10px 40px rgba(0,0,0,.5) }
.photo .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center }
.photo a.btn { text-decoration: none }
.fiche-hd { display: flex; gap: 8px; justify-content: space-between; align-items: flex-start }
.nom { font-weight: 800; font-size: 1.05rem; line-height: 1.2 }
.cat { font-size: .85rem }
.prod { margin: 0; padding-left: 18px }
.grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; margin-top: 18px }
.grille > * { min-width: 0 }
.cats { display: flex; flex-direction: column; gap: 12px }
.tags { display: flex; flex-wrap: wrap; gap: 6px }
.tags .tag { cursor: pointer }
.tags .tag:hover { border-color: var(--muted) }
.tags .tag.chantier { border-style: dashed }
.petit { font-size: .85rem }
.recherche { position: relative }
.recherche input { border: 1px solid var(--line); background: var(--raised); color: var(--fg); border-radius: 8px; padding: 5px 9px; font-size: .85rem; font-weight: 600; width: 190px; max-width: 100% }
.recherche ul { position: absolute; top: calc(100% + 4px); left: 0; z-index: 5; min-width: 100%; width: max-content; max-width: min(360px, 80vw); margin: 0; padding: 4px; list-style: none; background: var(--raised); border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 10px 30px rgba(0,0,0,.25) }
.recherche li { display: flex; gap: 10px; justify-content: space-between; align-items: baseline; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: .9rem }
.recherche li.actif { background: var(--surface) }
.recherche li.vide { cursor: default; color: var(--muted) }
.recherche .lieu { font-size: .75rem; color: var(--muted); white-space: nowrap }
.fiche .row { display: flex; gap: 8px; flex-wrap: wrap }
.barre .saison { border: 1px solid var(--line); background: var(--raised); color: var(--fg); border-radius: 8px; padding: 5px 8px; font-weight: 600; font-size: .85rem; max-width: 100% }
.fiche .chantier { display: inline-block; font-size: .72rem; text-transform: uppercase; letter-spacing: .07em; font-weight: 800; color: var(--accent) }
@media (max-width: 560px) {
  .fiche { top: auto; bottom: 34px }
  .scene.balade .fiche { bottom: 150px }
}
</style>
