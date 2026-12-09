<script setup lang="ts">
import { ref, computed } from 'vue'
import { store, pseudo, estMj, noterEvenement } from '../logic/store'
import { dateDe } from '../logic/calendrier'
import type { TypeLigne } from '../logic/regles'

const LAB: Record<TypeLigne, string> = { jour: 'Mois écoulé', constr: 'Construction', mj: 'Ajustement', don: 'Don', probleme: 'Problème', info: 'Événement' }
/** les événements du MJ : juste pour information, ils ne changent rien au village */
const EVENEMENTS = ['don', 'probleme', 'info'] as const
type Filtre = '' | 'jour' | 'constr' | 'mj' | 'evt'
const filtre = ref<Filtre>('')
const lignes = computed(() => store.journal.filter(l => !filtre.value || (filtre.value === 'evt' ? (EVENEMENTS as readonly string[]).includes(l.type) : l.type === filtre.value)))
const heure = (s: string) => new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const nature = ref<typeof EVENEMENTS[number]>('info')
const texte = ref('')
const envoi = ref(false)
async function noter() {
  envoi.value = true
  if (await noterEvenement(nature.value, texte.value)) texte.value = ''
  envoi.value = false
}
</script>

<template>
  <section>
    <div class="hd">
      <h2>Journal du village</h2>
      <select id="j-filtre" v-model="filtre" aria-label="Filtrer le journal">
        <option value="">Tout</option><option value="jour">Passages de mois</option><option value="constr">Constructions</option><option value="mj">Ajustements</option><option value="evt">Événements</option>
      </select>
    </div>
    <form v-if="estMj()" class="evt" @submit.prevent="noter">
      <label class="field">Événement (MJ)
        <input id="j-evt" v-model="texte" maxlength="400" placeholder="Un mécène est venu visiter le village et a donné 10 PO, 25 bois…">
      </label>
      <label class="field">Nature
        <select id="j-nature" v-model="nature"><option value="don">Don (vert)</option><option value="probleme">Problème (rouge)</option><option value="info">Information (bleu)</option></select>
      </label>
      <button class="btn primary" type="submit" :disabled="envoi || !texte.trim()">Ajouter au journal</button>
      <p class="muted petit">Juste un message : les stocks et le village ne changent pas.</p>
    </form>
    <ul v-if="lignes.length" class="log">
      <li v-for="l in lignes" :key="l.id" :class="l.type">
        <span class="dj">{{ dateDe(l.jour) }}</span>
        <span>
          <span class="k" :class="l.type">{{ LAB[l.type] ?? l.type }}</span>{{ l.texte }}
          <span class="qui">{{ pseudo(l.user_id) ? pseudo(l.user_id) + ' · ' : '' }}{{ heure(l.created_at) }}</span>
        </span>
      </li>
    </ul>
    <p v-else class="muted">Rien pour l'instant.</p>
  </section>
</template>

<style scoped>
.hd { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 8px }
.hd h2 { margin: 0 }
select { border: 1px solid var(--line); background: var(--raised); border-radius: 8px; padding: 6px 10px }
.evt { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; padding: 12px; margin-bottom: 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--raised) }
.evt .field:first-child { flex: 1 1 320px }
.evt input { width: 100% }
.evt p { flex-basis: 100%; margin: 0 }
.log { list-style: none; margin: 0; padding: 0 }
.log li { display: grid; grid-template-columns: 110px 1fr; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line) }
.log li.don, .log li.probleme, .log li.info { padding: 9px 10px; margin: 4px 0; border-radius: 8px; border-bottom: none; border-left: 4px solid }
.log li.don { background: #e3f1e1; border-color: #3d8b3d }
.log li.probleme { background: #f8e1de; border-color: #b8443a }
.log li.info { background: #e2ebf5; border-color: #4a76a8 }
.dj { font-family: var(--f-display); color: var(--muted) }
.k { font-size: .72rem; text-transform: uppercase; letter-spacing: .07em; font-weight: 800; margin-right: 6px }
.k.jour { color: var(--accent) } .k.constr { color: var(--good) } .k.mj { color: var(--muted) }
.k.don { color: #2f7a2f } .k.probleme { color: #a83228 } .k.info { color: #3a6694 }
.qui { display: block; font-size: .8rem; color: var(--muted); margin-top: 2px }
@media (prefers-color-scheme: dark) {
  .log li.don { background: #1f3420 } .log li.probleme { background: #3d2220 } .log li.info { background: #1e2b3b }
  .k.don { color: #8fd18f } .k.probleme { color: #f08c82 } .k.info { color: #8fb6e3 }
}
@media (max-width: 560px) { .log li { grid-template-columns: 84px 1fr } }
</style>
