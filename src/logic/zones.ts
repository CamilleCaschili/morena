/*
 * Les quartiers de la carte, pour s'y rendre d'un clic (menu « Aller à… » de la vue 3D) : en maquette la caméra
 * y vole, en balade le promeneur y est mené à pied d'œuvre. Unités : cases du plan, comme dans carte.ts.
 */
import { BI } from '../data/catalogue'
import { monastique, avantPoste, FIXES } from './plan'
import { ABBAYE, CENTRE_AVANT_POSTE, CHAMPS, FORET_BUCHERONS, SITES, type P } from './carte'

export type ZoneId = 'village' | 'champs' | 'carrieres' | 'foret' | 'monastere' | 'avant_poste'
export interface Zone {
  id: ZoneId
  nom: string
  /** centre du quartier */
  centre: P
  /** d'où la caméra le regarde : décalage depuis le centre (x, hauteur, z) ; les montagnes restent derrière */
  vue: [number, number, number]
  /** bâtiments du quartier : il n'est proposé que si l'un d'eux est construit ou en chantier (absent : toujours),
   * et la caméra les cadre tous, où qu'ils aient été posés. « mine:fer », « mine:charbon »… : une mine creusée
   * sur un gisement de ce minerai */
  avec?: (id: string) => boolean
}

const centreDe = (ps: P[]): P => [ps.reduce((t, p) => t + p[0], 0) / ps.length, ps.reduce((t, p) => t + p[1], 0) / ps.length]
const forme = (id: string) => BI[id]?.shape ?? ''
const auVillage = (id: string) => !monastique(id) && !avantPoste(id)

export const ZONES: Zone[] = [
  { id: 'village', nom: 'Le village', centre: [0, 0], vue: [3.2, 4.4, 5.4] },
  {
    id: 'champs', nom: 'Les champs', centre: centreDe(CHAMPS), vue: [-1.2, 4.6, 6.2],
    avec: id => auVillage(id) && (['champ', 'verger', 'ruches', 'vigne'].includes(forme(id)) || ['elevage', 'elevage_ext', 'silos'].includes(id)),
  },
  {
    // les carrières au pied de la montagne du nord, la mine de fer à l'ouest
    id: 'carrieres', nom: 'Carrières et mine de fer', centre: centreDe([FIXES.carriere, FIXES.carriere_ind, SITES.fer]), vue: [2.6, 4.8, 6.4],
    avec: id => forme(id) === 'carriere' || id === 'mine_fer' || id === 'mine:fer',
  },
  {
    // la scierie au bord du ruisseau, les bûcherons contre la forêt, le gisement de charbon au-dessus
    id: 'foret', nom: 'Forêt et scierie', centre: centreDe([FIXES.scierie, FORET_BUCHERONS, SITES.charbon]), vue: [-1, 4.6, 6.4],
    avec: id => ['scierie', 'scierie_ind', 'bucherons', 'charbonniere'].includes(id) || id === 'mine:charbon',
  },
  {
    id: 'monastere', nom: 'Le monastère', centre: [(ABBAYE.i0 + ABBAYE.i1) / 2, (ABBAYE.j0 + ABBAYE.j1) / 2], vue: [-7.9, 5.3, 6.2],
    avec: monastique,
  },
  {
    // dans sa clairière, vue du haut de la gorge qui y monte
    id: 'avant_poste', nom: 'L’avant-poste minier', centre: CENTRE_AVANT_POSTE, vue: [-4.5, 6.7, 7.5],
    avec: id => avantPoste(id) || id === 'mine_precieuse',
  },
]

/** quartiers à proposer, d'après ce qui est construit ou en chantier (ids, et « mine:<minerai> » des gisements exploités) */
export const zonesAvec = (presents: string[]) => ZONES.filter(z => !z.avec || presents.some(z.avec))

/** pour chercher sans se soucier des accents ni des majuscules */
export const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
