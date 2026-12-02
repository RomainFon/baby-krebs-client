<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { SeasonDetail } from '@/types'
import { decimal as avg } from '@/lib/format'

// Classement des buteurs de la saison (onglet Classement › Buteurs) : seuls
// les matchs où les buteurs sont saisis comptent (moyenne honnête).
const props = defineProps<{ season: SeasonDetail; me?: number }>()

const playerLink = (id: number) => ({ name: 'player', params: { playerId: id } })

const scorers = computed(() =>
  props.season.ranking
    .filter((r) => r.games_with_goals > 0)
    .map((r) => ({ ...r, avg: r.goals / r.games_with_goals }))
    .sort((x, y) => y.goals - x.goals || y.avg - x.avg),
)
</script>

<template>
  <p v-if="scorers.length === 0" class="card p-6 text-center text-sm text-muted">
    Aucun buteur saisi pour l'instant : ajoute-les en saisissant un match (facultatif).
  </p>
  <div v-else class="flex flex-col gap-2">
    <div class="card -mx-4 overflow-x-auto sm:mx-0">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="px-4 py-2.5 text-left">Joueur</th>
            <th class="px-2 py-2.5 text-right">Buts</th>
            <th class="px-2 py-2.5 text-right" title="Matchs avec buteurs saisis">J</th>
            <th class="px-2 py-2.5 text-right" title="Buts par match">Moy.</th>
            <th class="px-2 py-2.5 text-right" title="Buts en attaque">⚡</th>
            <th class="px-2 py-2.5 pr-4 text-right" title="Buts dans les cages">🧤</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(r, i) in scorers"
            :key="r.player.id"
            class="border-b border-line last:border-0 hover:bg-surface-alt"
            :class="r.player.id === me && 'bg-primary/10'"
          >
            <td class="px-4 py-2.5">
              <RouterLink :to="playerLink(r.player.id)" class="flex items-center gap-2 font-medium">
                <span class="w-5 text-xs text-muted tabular-nums">{{ i + 1 }}</span>
                <span class="hover:underline">{{ r.player.name }}</span>
              </RouterLink>
            </td>
            <td class="px-2 text-right font-semibold tabular-nums">{{ r.goals }}</td>
            <td class="px-2 text-right text-muted tabular-nums">{{ r.games_with_goals }}</td>
            <td class="px-2 text-right text-muted tabular-nums">{{ avg(r.avg) }}</td>
            <td class="px-2 text-right text-muted tabular-nums">
              {{ r.goals_as_attacker }}
            </td>
            <td class="px-2 pr-4 text-right text-muted tabular-nums">
              {{ r.goals_as_keeper }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-xs text-muted">
      J = matchs où les buteurs ont été saisis ; ⚡ buts en attaque, 🧤 dans les cages.
    </p>
  </div>
</template>
