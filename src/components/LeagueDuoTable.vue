<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { decimal as avg, percent, plural, signed } from '@/lib/format'
import { MIN_GAMES } from '@/lib/leagueStats'
import type { DuoLine } from '@/lib/leagueStats'

// Classement des duos de la saison (onglet Classement › Duos) : recherche par
// joueur, filtres et tri par colonne. Tri par défaut : Elo du duo (classés
// d'abord), puis synergie = Elo du duo − moyenne de l'Elo de ses joueurs.
// Un duo pas encore classé (Elo) est grisé, comme « en placement ».
const props = defineProps<{ duos: DuoLine[]; me?: number }>()

const playerLink = (id: number) => ({ name: 'player', params: { playerId: id } })

type DuoFilter = 'all' | 'regular' | 'mine'
type DuoSort =
  'name' | 'elo' | 'synergy' | 'games' | 'win_rate' | 'goal_diff' | 'avg_for' | 'avg_against'

const duoSearch = ref('')
const duoFilter = ref<DuoFilter>('all')
const duoSort = ref<DuoSort>('elo')
const duoDesc = ref(true)
const DUO_PAGE = 10
const showAllDuos = ref(false)

const DUO_FILTERS = computed(() => [
  { key: 'all' as const, label: 'Tous' },
  { key: 'regular' as const, label: `${MIN_GAMES}+ matchs` },
  ...(props.me ? [{ key: 'mine' as const, label: 'Mes duos' }] : []),
])

// Insensible à la casse et aux accents (« lea » trouve Léa).
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

const duoValue: Record<DuoSort, (d: DuoLine) => number | string> = {
  name: (d) => d.name,
  elo: (d) => d.elo,
  synergy: (d) => d.synergy,
  games: (d) => d.games,
  win_rate: (d) => d.win_rate,
  goal_diff: (d) => d.goals_for - d.goals_against,
  avg_for: (d) => d.avg_for,
  avg_against: (d) => d.avg_against,
}

// Premier clic : décroissant, sauf le nom et les buts encaissés (moins = mieux).
function sortDuos(key: DuoSort) {
  if (duoSort.value === key) duoDesc.value = !duoDesc.value
  else {
    duoSort.value = key
    duoDesc.value = key !== 'name' && key !== 'avg_against'
  }
}

const duoRows = computed(() => {
  const q = normalize(duoSearch.value.trim())
  const rows = props.duos.filter(
    (d) =>
      (!q || normalize(d.name).includes(q)) &&
      (duoFilter.value !== 'regular' || d.games >= MIN_GAMES) &&
      (duoFilter.value !== 'mine' || d.players.some((p) => p.id === props.me)),
  )
  const value = duoValue[duoSort.value]
  const dir = duoDesc.value ? -1 : 1
  return rows.sort((x, y) => {
    // Elo et synergie : les duos classés d'abord, comme le classement des joueurs.
    if (duoSort.value === 'elo' || duoSort.value === 'synergy') {
      const ranked = Number(y.elo_ranked) - Number(x.elo_ranked)
      if (ranked) return ranked
    }
    // Pour les % et moyennes, les duos réguliers d'abord : 1 match gagné ≠ 100 % fiable.
    else if (duoSort.value !== 'name' && duoSort.value !== 'games') {
      const regular = Number(y.games >= MIN_GAMES) - Number(x.games >= MIN_GAMES)
      if (regular) return regular
    }
    const [a, b] = [value(x), value(y)]
    const cmp = typeof a === 'string' ? a.localeCompare(b as string, 'fr') : a - (b as number)
    return cmp * dir || y.games - x.games
  })
})

const DUO_COLUMNS: { key: DuoSort; label: string; title: string }[] = [
  { key: 'elo', label: 'Elo', title: 'Elo du duo (part de 1000)' },
  {
    key: 'synergy',
    label: 'Syn.',
    title: 'Synergie : Elo du duo − moyenne de l’Elo de ses 2 joueurs (> 0 : meilleurs ensemble)',
  },
  { key: 'games', label: 'J', title: 'Matchs ensemble' },
  { key: 'win_rate', label: '% V', title: 'Pourcentage de victoires' },
  { key: 'goal_diff', label: 'Buts', title: 'Buts marqués – encaissés (tri : différence)' },
  { key: 'avg_for', label: 'Moy. +', title: 'Buts marqués par match' },
  { key: 'avg_against', label: 'Moy. −', title: 'Buts encaissés par match' },
]
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <input
        v-model="duoSearch"
        type="search"
        placeholder="Chercher un joueur…"
        aria-label="Chercher un duo par joueur"
        class="field w-full sm:w-56"
      />
      <button
        v-for="f in DUO_FILTERS"
        :key="f.key"
        type="button"
        class="pill"
        :class="duoFilter === f.key && 'pill-active'"
        @click="duoFilter = f.key"
      >
        {{ f.label }}
      </button>
      <span class="ml-auto text-xs text-muted">
        {{ plural(duoRows.length, 'duo') }}
      </span>
    </div>
    <div class="card -mx-4 overflow-x-auto sm:mx-0">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="px-4 py-2.5 text-left">
              <button
                type="button"
                class="cursor-pointer hover:text-text"
                :class="duoSort === 'name' && 'text-text'"
                @click="sortDuos('name')"
              >
                Duo {{ duoSort === 'name' ? (duoDesc ? '↓' : '↑') : '' }}
              </button>
            </th>
            <th
              v-for="col in DUO_COLUMNS"
              :key="col.key"
              class="px-2 py-2.5 text-right whitespace-nowrap last:pr-4"
              :title="col.title"
            >
              <button
                type="button"
                class="cursor-pointer hover:text-text"
                :class="duoSort === col.key && 'text-text'"
                @click="sortDuos(col.key)"
              >
                {{ col.label }} {{ duoSort === col.key ? (duoDesc ? '↓' : '↑') : '' }}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="duoRows.length === 0">
            <td colspan="8" class="px-4 py-6 text-center text-muted">Aucun duo ne correspond.</td>
          </tr>
          <tr
            v-for="d in showAllDuos ? duoRows : duoRows.slice(0, DUO_PAGE)"
            :key="d.key"
            class="border-b border-line last:border-0 hover:bg-surface-alt"
            :class="[
              d.players.some((p) => p.id === me) && 'bg-primary/10',
              !d.elo_ranked && 'text-muted',
            ]"
          >
            <td class="px-4 py-2.5 font-medium">
              <RouterLink :to="playerLink(d.players[0].id)" class="hover:underline">{{
                d.players[0].name
              }}</RouterLink>
              <span class="text-muted"> & </span>
              <RouterLink :to="playerLink(d.players[1].id)" class="hover:underline">{{
                d.players[1].name
              }}</RouterLink>
            </td>
            <td class="px-2 text-right font-semibold tabular-nums">{{ d.elo }}</td>
            <td
              class="px-2 text-right tabular-nums"
              :class="
                d.elo_ranked && (d.synergy > 0 ? 'text-primary' : d.synergy < 0 && 'text-danger')
              "
            >
              {{ d.elo_ranked ? signed(d.synergy) : '–' }}
            </td>
            <td class="px-2 text-right tabular-nums">{{ d.games }}</td>
            <td class="px-2 text-right tabular-nums">
              {{ percent(d.win_rate) }}
            </td>
            <td class="px-2 text-right tabular-nums">{{ d.goals_for }}–{{ d.goals_against }}</td>
            <td class="px-2 text-right tabular-nums">{{ avg(d.avg_for) }}</td>
            <td class="px-2 pr-4 text-right tabular-nums">{{ avg(d.avg_against) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <button
      v-if="duoRows.length > DUO_PAGE"
      type="button"
      class="btn-ghost self-center"
      @click="showAllDuos = !showAllDuos"
    >
      {{ showAllDuos ? 'Réduire' : `Voir les ${duoRows.length} duos` }}
    </button>
  </div>
</template>
