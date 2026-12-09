<script setup lang="ts">
import { ref, computed } from 'vue'
import { store, modifier, estMj } from '../logic/store'
import { RES, RL, GROUPES_RES, nomBat, type ResKey, type GroupeRes } from '../data/catalogue'
import {
  MARCHANDISES, RECETTES, METIERS, MILITAIRES, GRADES, COMMERCE, MINERAIS, PRIX_VILLAGEOIS, DE_ARTISAN, DE_ARTISAN_GUILDE, DE_PROSPECTION,
  BOISSONS_CHAI, DE_BOISSON, estBoisson, desGisement, PRECIEUX, DE_QUALITE, FILONS, type Boisson, type Grade, type Recette, type Filon,
} from '../data/economie'
import {
  mainOeuvre, prixDe, commerceOuvert, echanger, atelierOk, maxFabrication, fabriquer, artisansLibres, batDuMetier,
  gisements, cnt, lancer, nbTxt, arrondi, chaiDe, qualiteDe, logement, avantPosteOuvert, filonTrouve, filonDe,
} from '../logic/regles'

const v = computed(() => store.village!)
const mj = computed(() => estMj())
const mo = computed(() => mainOeuvre(v.value.etat))
const or = computed(() => v.value.etat.stocks.or || 0)
const message = ref('')
const dire = (t: string) => { message.value = t; setTimeout(() => { if (message.value === t) message.value = '' }, 5000) }
const entier = (s: string | number) => Math.max(0, Math.floor(Number(s) || 0))

/* ── Recrutement ── */
const nbVill = ref(1)
const metier = ref(Object.keys(METIERS)[0])
const jetArtisan = ref<number | ''>('')
const guilde = computed(() => cnt(v.value.etat, 'guilde') > 0)
const deArtisan = computed(() => guilde.value ? DE_ARTISAN_GUILDE : DE_ARTISAN)
const grade = ref<Grade>('milicien')
const nbMil = ref(1)

const recruterVillageois = () => {
  const n = entier(nbVill.value), cout = arrondi(n * PRIX_VILLAGEOIS)
  return modifier(e => {
    if (!n || e.villageois == null || (e.stocks.or || 0) < cout) return false
    e.stocks.or = arrondi((e.stocks.or || 0) - cout)
    e.villageois += n
    return [{ type: 'constr', texte: `Recrutement : ${n} villageois pour ${nbTxt(cout)} PO.` }]
  }).then(ok => ok && dire(`${n} villageois recrutés.`))
}
const recruterArtisan = () => {
  const d = entier(jetArtisan.value) || lancer(deArtisan.value), m = metier.value
  return modifier(e => {
    if (e.villageois == null || (e.stocks.or || 0) < d || d > deArtisan.value) return false
    e.stocks.or = arrondi((e.stocks.or || 0) - d)
    e.villageois += 1
    ;(e.artisans ||= {})[m] = (e.artisans[m] || 0) + 1
    return [{ type: 'constr', texte: `Recrutement : un ${METIERS[m].nom.toLowerCase()} pour ${d} PO (1d${deArtisan.value}).` }]
  }).then(ok => { if (ok) { jetArtisan.value = ''; dire(`${METIERS[m].nom} recruté pour ${d} PO.`) } else if (!store.erreur) dire(`Pas assez d’or : il faut ${d} PO.`) })
}
const equipManquant = (g: Grade, n: number) => (Object.entries(MILITAIRES[g].equipement) as [ResKey, number][])
  .filter(([k, q]) => (v.value.etat.stocks[k] || 0) < q * n).map(([k]) => RL[k].toLowerCase())
const former = () => {
  const n = entier(nbMil.value), g = grade.value
  return modifier(e => {
    const m = mainOeuvre(e)
    if (!n || !m || m.libres < n || equipManquant(g, n).length) return false
    for (const [k, q] of Object.entries(MILITAIRES[g].equipement) as [ResKey, number][]) e.stocks[k] = (e.stocks[k] || 0) - q * n
    e.villageois = (e.villageois || 0) - n
    ;(e.armee ||= {})[g] = (e.armee[g] || 0) + n
    return [{ type: 'constr', texte: `Armée : ${n} ${MILITAIRES[g].nom.toLowerCase()}${n > 1 ? 's' : ''} formé${n > 1 ? 's' : ''}.` }]
  }).then(ok => ok && dire(`${n} ${MILITAIRES[g].nom.toLowerCase()}${n > 1 ? 's' : ''} formé${n > 1 ? 's' : ''}.`))
}

/* ── Marché ── */
const ouvert = computed(() => commerceOuvert(v.value.etat))
const qte = ref<Partial<Record<ResKey, number>>>({})
const groupesMarche = computed(() => (Object.keys(GROUPES_RES) as GroupeRes[]).map(g => ({
  g, l: GROUPES_RES[g],
  items: RES.filter(r => r.g === g && r.k !== 'or').map(r => ({ ...r, prix: prixDe(v.value.etat, v.value.regles, r.k), stock: v.value.etat.stocks[r.k] || 0 })),
})))
const autres = MARCHANDISES.filter(m => !m.res)
const echange = (k: ResKey, sens: 1 | -1) => {
  const n = entier(qte.value[k] ?? 1)
  if (!n) return
  let err = ''
  return modifier((e, r) => {
    const x = echanger(e, r, k, sens * n)
    if (!x.ok) { err = x.erreur; return false }
    return [{ type: 'constr', texte: x.texte }]
  }).then(ok => dire(ok ? `${sens > 0 ? 'Acheté' : 'Vendu'} : ${n} ${RL[k].toLowerCase()}.` : err))
}

/* ── Chai : un cran de qualité en plus, sur une seule boisson à la fois ── */
const chai = computed(() => chaiDe(v.value.etat))
const choisirChai = (k: Boisson) => modifier(e => {
  if (!chaiDe(e) || chaiDe(e) === k) return false
  e.chai = k
  return [{ type: 'constr', texte: `Le chai améliore maintenant la qualité ${DE_BOISSON[k]}.` }]
})

/* ── Fabrication ── */
const nbFab = ref<Record<string, number>>({})
const liste = (o: Partial<Record<ResKey, number>>) => (Object.entries(o) as [ResKey, number][]).map(([k, q]) => `${q} ${RL[k].toLowerCase()}`).join(' + ')
const fab = (x: Recette) => {
  const n = entier(nbFab.value[x.id] ?? 1)
  let t = ''
  return modifier(e => {
    const r = fabriquer(e, x, n)
    if (!r) return false
    t = r
    return [{ type: 'constr', texte: r }]
  }).then(ok => dire(ok ? t : 'Pas assez de matières premières.'))
}

/* ── Gisements : un de fer, un de charbon (vallée) et un précieux (avant-poste), chacun prospecté une fois ── */
const jetProsp = ref<number | ''>('')
const jetQual = ref<number | ''>('')
const jetMinerai = ref<number | ''>('')
const FILONS_K = Object.keys(FILONS) as Filon[]
const filonPossible = (f: Filon) => !filonTrouve(v.value.etat, f) && (f !== 'precieux' || avantPosteOuvert(v.value.etat))
const prospecter = (f: Filon) => {
  const d = Math.min(DE_PROSPECTION, entier(jetProsp.value)) || lancer(DE_PROSPECTION)
  const q = Math.min(DE_QUALITE, entier(jetQual.value)) || lancer(DE_QUALITE)
  const res: ResKey = f === 'precieux' ? PRECIEUX[(Math.min(PRECIEUX.length, entier(jetMinerai.value)) || lancer(PRECIEUX.length)) - 1] : f
  let texte = ''
  return modifier(e => {
    if ((e.stocks.or || 0) < d || filonTrouve(e, f) || (f === 'precieux' && !avantPosteOuvert(e))) return false
    e.stocks.or = arrondi((e.stocks.or || 0) - d)
    ;(e.gisements ||= []).push({ id: 'g' + Date.now().toString(36), res, qualite: q, mine: false })
    const de = desGisement(res, q)
    texte = `Prospection ${f === 'precieux' ? 'à l’avant-poste' : `du ${f}`} pour ${d} PO (1d6) : gisement de ${RL[res].toLowerCase()}, qualité ${q} (1d${DE_QUALITE})`
      + `${f === 'precieux' ? `, minerai tiré au 1d${PRECIEUX.length}` : ''}. Avec ${f === 'precieux' ? 'la Mine d’or' : 'une Mine'}, il produira ${de > 1 ? '1d' + de : de} par mois.`
    return [{ type: 'constr', texte }]
  }).then(ok => {
    if (ok) { jetProsp.value = jetQual.value = jetMinerai.value = ''; dire(texte) }
    else if (!store.erreur) dire(filonTrouve(v.value.etat, f) ? 'Ce gisement est déjà prospecté.' : `Pas assez d’or : il faut ${d} PO.`)
  })
}

/* ── Logement et avant-poste ── */
const loge = computed(() => logement(v.value.etat))
const nbAP = ref(1)
const versAP = computed(() => Math.max(0, Math.min(loge.value.village, loge.value.placesAvantPoste - loge.value.avantPoste)))
const deplacer = (sens: 1 | -1) => {
  const n = entier(nbAP.value)
  return modifier(e => {
    const l = logement(e)
    if (!n || (sens > 0 ? n > Math.min(l.village, l.placesAvantPoste - l.avantPoste) : n > l.avantPoste)) return false
    e.avantPoste = l.avantPoste + sens * n
    return [{ type: 'constr', texte: sens > 0 ? `${n} villageois partent vivre à l’avant-poste minier (${e.avantPoste} là-haut).` : `${n} villageois redescendent de l’avant-poste au village (${e.avantPoste} là-haut).` }]
  }).then(ok => { if (!ok && !store.erreur) dire(sens > 0 ? `Pas assez de place à l’avant-poste : ${versAP.value} au plus.` : `Il n’y a que ${loge.value.avantPoste} villageois à l’avant-poste.`) })
}
const nouvRes = ref<ResKey>('fer')
const nouvQual = ref(1)
const ajouterGisement = () => modifier(e => {
  const q = Math.min(5, Math.max(1, entier(nouvQual.value)))
  ;(e.gisements ||= []).push({ id: 'g' + Date.now().toString(36), res: nouvRes.value, qualite: q, mine: false })
  return [{ type: 'mj', texte: `Gisement découvert : ${RL[nouvRes.value].toLowerCase()}, qualité ${q} (1d${desGisement(nouvRes.value, q)} par mois avec une mine).` }]
})
const retirerGisement = (id: string) => modifier(e => {
  const g = gisements(e).find(x => x.id === id); if (!g) return false
  e.gisements = gisements(e).filter(x => x !== g)
  return [{ type: 'mj', texte: `Gisement retiré : ${RL[g.res].toLowerCase()}, qualité ${g.qualite}.` }]
})
const basculerMine = (id: string) => modifier(e => {
  const g = gisements(e).find(x => x.id === id); if (!g) return false
  g.mine = !g.mine
  return [{ type: 'mj', texte: `Gisement de ${RL[g.res].toLowerCase()} : ${g.mine ? 'mine en service' : 'mine retirée'}.` }]
})
const etatGisement = (id: string) => {
  const g = gisements(v.value.etat).find(x => x.id === id)!
  if (g.mine) return 'Exploité'
  return (v.value.etat.chantiers || []).some(c => c.gisement === id) ? 'Mine en chantier' : 'Libre : construis une Mine'
}
</script>

<template>
  <section class="eco">
    <p v-if="message" class="banner info" role="status">{{ message }}</p>

    <div class="cols">
      <section class="bloc">
        <h2>Population</h2>
        <template v-if="mo">
          <div class="chiffres">
            <div><span class="l">Villageois</span><b class="num">{{ mo.villageois + mo.religieux }}</b></div>
            <div v-if="mo.religieux"><span class="l">Dont moines et nonnes</span><b class="num">{{ mo.religieux }}</b></div>
            <div><span class="l">Main-d’œuvre libre</span><b class="num" :class="{ m: mo.libres < 0 }">{{ mo.libres }}</b></div>
            <div><span class="l">Au travail</span><b class="num">{{ mo.occupes }}</b></div>
            <div><span class="l">Artisans</span><b class="num">{{ mo.artisans }}</b></div>
            <div><span class="l">Militaires</span><b class="num">{{ mo.armee }}</b></div>
            <div><span class="l">Militaires libres</span><b class="num" :class="{ m: mo.libresArmee < 0 }">{{ mo.libresArmee }}</b></div>
          </div>
          <p v-if="mo.libres < 0 || mo.libresArmee < 0" class="flag petit">Il y a plus de postes que de bras : le MJ peut corriger les chiffres dans Règles.</p>
          <p class="muted petit">Chaque bâtiment occupe sa main-d’œuvre tant qu’il existe. Les défenses sont tenues par les militaires. Chaque villageois mange 1 nourriture par mois ; tous les 2 mois, la population grandit de 1d10 %.<template v-if="mo.religieux"> Les moines et les nonnes tiennent le monastère et mangent ce que fait leur cuisine.</template></p>
        </template>
        <p v-else class="banner info">Le MJ n’a pas encore indiqué le nombre de villageois (onglet Règles). En attendant, la main-d’œuvre n’est pas vérifiée et le recrutement est fermé.</p>
        <div v-if="Object.values(v.etat.artisans || {}).some(n => n)" class="tags">
          <span v-for="(n, m) in v.etat.artisans" v-show="n" :key="m" class="tag">{{ METIERS[m]?.nom ?? m }} ×{{ n }} <span class="muted">({{ artisansLibres(v.etat, v.regles, String(m)) }} libre{{ artisansLibres(v.etat, v.regles, String(m)) > 1 ? 's' : '' }})</span></span>
        </div>
        <div v-if="mo?.armee" class="tags">
          <span v-for="g in GRADES" v-show="v.etat.armee?.[g]" :key="g" class="tag">{{ MILITAIRES[g].nom }} ×{{ v.etat.armee?.[g] }}</span>
        </div>
      </section>

      <section class="bloc">
        <h2>Logement</h2>
        <table class="loge">
          <thead><tr><th></th><th class="num">Habitants</th><th class="num">Charbon l’hiver</th></tr></thead>
          <tbody>
            <tr v-for="x in loge.maisons" :key="x.id" :class="{ vide: !x.places }">
              <td>{{ x.nom }}</td><td class="num">{{ x.habitants }} / {{ x.places }}</td><td class="num">{{ x.charbon }} / mois</td>
            </tr>
            <tr v-if="loge.sansLogis" class="m"><td>Sans logement</td><td class="num">{{ loge.sansLogis }}</td><td class="num">{{ loge.sansLogis }} / mois</td></tr>
          </tbody>
        </table>
        <p v-if="loge.sansLogis" class="flag petit">{{ loge.sansLogis }} villageois n’ont pas de maison : construis des maisons (8 places) ou la maison commune (60 places).</p>
        <p class="muted petit">Les villageois remplissent les maisons en pierre, puis en bois, puis la maison commune. L’hiver, chaque maison brûle du charbon : 1 pour 4 habitants en pierre, 1 pour 2 en bois, 1 par habitant à la maison commune et pour ceux qui n’ont pas de logement.</p>

        <h3>Avant-poste minier</h3>
        <template v-if="loge.placesAvantPoste || loge.avantPoste">
          <p><b>{{ loge.avantPoste }}</b> villageois là-haut, pour {{ loge.placesAvantPoste }} places (campement : 10, maison en pierre : 8).</p>
          <div class="ligne">
            <label class="field court">Villageois<input id="e-nb-ap" v-model.number="nbAP" type="number" min="1"></label>
            <button class="btn" type="button" :disabled="store.enCours || !versAP" @click="deplacer(1)">Envoyer à l’avant-poste</button>
            <button class="btn ghost" type="button" :disabled="store.enCours || !loge.avantPoste" @click="deplacer(-1)">Faire redescendre</button>
          </div>
          <p class="muted petit">Là-haut, chaque villageois mange 1 nourriture de plus (2 par mois) et brûle 1 charbon par mois, toute l’année. Il compte toujours dans la population et la main-d’œuvre.</p>
        </template>
        <p v-else class="muted petit">Construis le campement de tentes ou une maison en pierre de l’avant-poste pour pouvoir y envoyer des villageois.</p>
      </section>

      <section class="bloc">
        <h2>Recruter</h2>
        <fieldset :disabled="!mo || store.enCours">
          <div class="ligne">
            <label class="field">Villageois<input id="e-vill" v-model.number="nbVill" type="number" min="1"></label>
            <button class="btn" type="button" :disabled="or < entier(nbVill) * PRIX_VILLAGEOIS || !entier(nbVill)" @click="recruterVillageois">Recruter ({{ nbTxt(entier(nbVill) * PRIX_VILLAGEOIS) }} PO)</button>
          </div>
          <div class="ligne">
            <label class="field">Artisan
              <select id="e-metier" v-model="metier"><option v-for="(m, k) in METIERS" :key="k" :value="k">{{ m.nom }} ({{ nomBat(batDuMetier(v.regles, String(k))) || 'aucun bâtiment' }})</option></select>
            </label>
            <label class="field court">1d{{ deArtisan }} PO<input id="e-jet-artisan" v-model.number="jetArtisan" type="number" min="1" :max="deArtisan" placeholder="dé"></label>
            <button class="btn" type="button" @click="recruterArtisan">{{ jetArtisan ? `Recruter (${jetArtisan} PO)` : 'Lancer le dé et recruter' }}</button>
          </div>
          <p class="muted petit">{{ guilde ? 'La guilde des artisans fait baisser le prix : 1d4 PO.' : 'Un artisan coûte 1d10 PO (1d4 avec la guilde des artisans). Il est demandé par son bâtiment.' }}</p>
          <div class="ligne">
            <label class="field">Former
              <select id="e-grade" v-model="grade"><option v-for="g in GRADES" :key="g" :value="g">{{ MILITAIRES[g].nom }}</option></select>
            </label>
            <label class="field court">Nombre<input id="e-mil" v-model.number="nbMil" type="number" min="1"></label>
            <button class="btn" type="button" :disabled="!entier(nbMil) || !mo || mo.libres < entier(nbMil) || equipManquant(grade, entier(nbMil)).length > 0" @click="former">Former</button>
          </div>
          <p class="muted petit">
            {{ MILITAIRES[grade].nom }} : {{ liste(MILITAIRES[grade].equipement) }}, puis {{ MILITAIRES[grade].nourriture }} nourriture{{ MILITAIRES[grade].boisson ? ` + ${MILITAIRES[grade].boisson} bière, vin ou spiritueux` : '' }}{{ MILITAIRES[grade].or ? ` + ${MILITAIRES[grade].or} PO` : '' }} par mois. Pris parmi les villageois libres.
            <span v-if="equipManquant(grade, entier(nbMil) || 1).length" class="m">Manque : {{ equipManquant(grade, entier(nbMil) || 1).join(', ') }}.</span>
          </p>
        </fieldset>
      </section>
    </div>

    <section class="bloc">
      <h2>Marché <span class="muted petit">· {{ nbTxt(or) }} PO</span></h2>
      <p v-if="!ouvert" class="banner info">Le commerce avec l’extérieur s’ouvre avec un {{ COMMERCE.map(nomBat).join(', un ').replace(/, un ([^,]*)$/, ' ou un $1') }}.{{ mj ? ' En tant que MJ, tu peux quand même noter des échanges.' : '' }}</p>
      <fieldset :disabled="(!ouvert && !mj) || store.enCours">
        <div class="tablewrap">
          <table class="marche">
            <thead><tr><th>Marchandise</th><th class="r">Stock</th><th class="r">Prix</th><th>Quantité</th><th></th></tr></thead>
            <template v-for="gr in groupesMarche" :key="gr.g">
              <tbody>
                <tr class="sous"><th colspan="5">{{ gr.l }}</th></tr>
                <tr v-for="r in gr.items" :key="r.k" :class="{ off: r.prix == null }">
                  <td>{{ r.l }}<span v-if="estBoisson(r.k) && v.etat.qualites?.[r.k]" class="muted"> (qualité {{ qualiteDe(v.etat, r.k) }}{{ chai === r.k ? ', avec le chai' : '' }})</span></td>
                  <td class="r num">{{ r.stock }}</td>
                  <td class="r num">{{ r.prix == null ? '—' : nbTxt(r.prix) + ' PO' }}</td>
                  <td><input :id="'m-' + r.k" type="number" min="1" class="q" :value="qte[r.k] ?? 1" :disabled="r.prix == null" @input="qte[r.k] = entier(($event.target as HTMLInputElement).value)"></td>
                  <td class="r nowrap">
                    <template v-if="r.prix != null">
                      <button class="btn small" type="button" :disabled="or < r.prix * (qte[r.k] ?? 1)" @click="echange(r.k, 1)">Acheter</button>
                      <button class="btn small ghost" type="button" :disabled="r.stock < (qte[r.k] ?? 1)" @click="echange(r.k, -1)">Vendre</button>
                    </template>
                    <span v-else class="muted petit">Pas de prix</span>
                  </td>
                </tr>
              </tbody>
            </template>
          </table>
        </div>
      </fieldset>
      <div v-if="chai" class="ligne chai">
        <label class="field">Le chai fait vieillir
          <select id="e-chai" :value="chai" :disabled="store.enCours" @change="choisirChai(($event.target as HTMLSelectElement).value as Boisson)"><option v-for="k in BOISSONS_CHAI" :key="k" :value="k">{{ RL[k] }}</option></select>
        </label>
        <span class="muted petit">Un cran de qualité en plus, sur une seule boisson à la fois.</span>
      </div>
      <p class="muted petit">Achat et vente au même prix. Le prix des boissons dépend de leur qualité : 1 PA à 1 PO pour la bière et le vin, 5 PA à 5 PO pour les spiritueux. Le MJ peut changer les prix dans Règles.</p>
      <details>
        <summary>Autres marchandises du tableur (prix de référence)</summary>
        <div class="tablewrap">
          <table><tbody>
            <tr v-for="m in autres" :key="m.nom"><td>{{ m.nom }}</td><td class="muted">{{ m.unite }}</td><td class="r num">{{ m.prix == null ? '—' : nbTxt(m.prix) + ' PO' }}<span v-if="m.ancien" class="muted"> (ancien prix)</span></td></tr>
          </tbody></table>
        </div>
      </details>
    </section>

    <section class="bloc">
      <h2>Fabrication</h2>
      <p class="muted petit">Immédiate, dans un bâtiment du village. Les quantités de la forge et du charbon viennent du tableur ; celles marquées « supposé » sont à confirmer par le MJ.</p>
      <div class="cartes">
        <article v-for="x in RECETTES" :key="x.id" class="carte" :class="{ ko: !atelierOk(v.etat, x) }">
          <div class="nm">{{ x.nom }}</div>
          <div class="petit">{{ liste(x.entrees) }} → {{ liste(x.sorties) }}</div>
          <div class="petit" :class="atelierOk(v.etat, x) ? 'muted' : 'm'">{{ atelierOk(v.etat, x) ? '' : 'Il faut : ' }}{{ x.bat.map(nomBat).join(' ou ') }}</div>
          <div v-if="x.note" class="muted petit">{{ x.note }}</div>
          <div v-if="atelierOk(v.etat, x)" class="ligne">
            <input :id="'f-' + x.id" type="number" min="1" class="q" :value="nbFab[x.id] ?? 1" @input="nbFab[x.id] = entier(($event.target as HTMLInputElement).value)">
            <button class="btn small" type="button" :disabled="store.enCours || maxFabrication(v.etat, x) < (nbFab[x.id] ?? 1) || !(nbFab[x.id] ?? 1)" @click="fab(x)">Fabriquer</button>
            <span class="muted petit">max {{ maxFabrication(v.etat, x) }}</span>
          </div>
        </article>
      </div>
    </section>

    <section class="bloc">
      <h2>Gisements</h2>
      <p class="muted petit">On peut trouver un gisement de fer et un de charbon dans la vallée, et un gisement précieux à l’avant-poste une fois celui-ci ouvert. Une prospection coûte 1d6 PO ; un dé donne la qualité du gisement (1d5) et, pour le précieux, le minerai trouvé (1d6 : or, argent, titane, jade, soufre ou diamant). Une Mine construite dessus (la Mine d’or pour le précieux) le fait produire chaque mois.</p>
      <div class="ligne">
        <label class="field court">1d6 PO<input id="e-jet-prosp" v-model.number="jetProsp" type="number" min="1" max="6" placeholder="dé"></label>
        <label class="field court">Qualité 1d5<input id="e-jet-qual" v-model.number="jetQual" type="number" min="1" max="5" placeholder="dé"></label>
        <label class="field court">Minerai 1d6<input id="e-jet-min" v-model.number="jetMinerai" type="number" min="1" max="6" placeholder="dé"></label>
      </div>
      <p class="muted petit">Laisse les cases vides pour que l’appli lance les dés.</p>
      <div class="ligne">
        <template v-for="f in FILONS_K" :key="f">
          <button v-if="filonPossible(f)" class="btn" type="button" :disabled="store.enCours" @click="prospecter(f)">Prospecter : {{ FILONS[f].toLowerCase() }}</button>
          <span v-else class="tag">{{ FILONS[f] }} : {{ filonTrouve(v.etat, f) ? 'trouvé' : 'avant-poste pas encore ouvert' }}</span>
        </template>
      </div>
      <div v-if="gisements(v.etat).length" class="tablewrap">
        <table>
          <thead><tr><th>Gisement</th><th>Qualité</th><th>Production</th><th>État</th><th v-if="mj"></th></tr></thead>
          <tbody>
            <tr v-for="g in gisements(v.etat)" :key="g.id">
              <td>{{ RL[g.res] }}</td>
              <td class="num">{{ g.qualite }} / 5</td>
              <td class="num">{{ desGisement(g.res, g.qualite) > 1 ? '1d' + desGisement(g.res, g.qualite) : 1 }} / mois</td>
              <td>{{ etatGisement(g.id) }}</td>
              <td v-if="mj" class="r nowrap">
                <button class="btn small ghost" type="button" :disabled="store.enCours" @click="basculerMine(g.id)">{{ g.mine ? 'Retirer la mine' : 'Mine déjà là' }}</button>
                <button class="btn small ghost" type="button" :disabled="store.enCours" @click="retirerGisement(g.id)">Retirer</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="muted petit">Aucun gisement connu pour l’instant.</p>
      <div v-if="mj" class="ligne mj-ajout">
        <label class="field">Nouveau gisement (MJ)
          <select id="e-gis-res" v-model="nouvRes"><option v-for="k in MINERAIS" :key="k" :value="k">{{ RL[k] }}</option><option disabled>──</option><option v-for="r in RES.filter(x => !MINERAIS.includes(x.k))" :key="r.k" :value="r.k">{{ r.l }}</option></select>
        </label>
        <label class="field court">Qualité<input id="e-gis-q" v-model.number="nouvQual" type="number" min="1" max="5"></label>
        <button class="btn" type="button" :disabled="store.enCours" @click="ajouterGisement">Ajouter (1d{{ desGisement(nouvRes, nouvQual || 1) }} / mois)</button>
      </div>
    </section>
  </section>
</template>

<style scoped>
.eco { display: flex; flex-direction: column; gap: 22px }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 22px }
.cols > * { min-width: 0 }
.bloc h2 { margin-top: 0 }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; display: flex; flex-direction: column; gap: 10px }
.chiffres { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px }
.chiffres > div { display: flex; flex-direction: column; padding: 6px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--line) }
.chiffres .l { font-size: .72rem; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); font-weight: 700 }
.chiffres b { font-size: 1.25rem }
.ligne { display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap }
.ligne .field { min-width: 0 }
.court input { width: 80px }
.q { width: 72px; border: 1px solid var(--line); border-radius: 6px; padding: 4px 6px; background: var(--surface); color: var(--fg) }
.petit { font-size: .88rem; margin: 0; max-width: 70ch }
.m { color: var(--bad); font-weight: 700 }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px }
.marche .sous th { background: var(--surface); font-size: .78rem; text-transform: uppercase; letter-spacing: .07em; color: var(--muted) }
.marche tr.off td { color: var(--muted) }
.nowrap { white-space: nowrap }
.cartes { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px }
.carte { background: var(--raised); border: 1px solid var(--line); border-left: 4px solid var(--good); border-radius: var(--r); padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0 }
.carte.ko { border-left-color: var(--line); opacity: .75 }
.nm { font-weight: 800 }
details { margin-top: 8px }
summary { cursor: pointer; font-weight: 600 }
.mj-ajout, .chai { margin-top: 10px }
.chai { align-items: center }
.flag { color: var(--bad) }
h3 { margin: 16px 0 6px; font-size: 1rem }
.loge td, .loge th { padding: 4px 6px }
.loge tr.vide td { color: var(--muted) }
.loge tr.m td { color: var(--bad); font-weight: 700 }
</style>
