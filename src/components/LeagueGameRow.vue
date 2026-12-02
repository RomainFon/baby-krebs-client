<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { LeagueGame, SeasonDetail, Slot } from '@/types'
import { formatDate } from '@/lib/tournament'
import { gameSides, playerName } from '@/lib/league'

// Un match de ligue : les deux côtés (🧤 gardien, ⚡ attaquant), le score,
// le statut et le gain Elo de chacun.
const props = defineProps<{ season: SeasonDetail; game: LeagueGame; highlight?: number }>()

const sides = computed(() => gameSides(props.game))
const winner = computed<Slot>(() => (props.game.score_a > props.game.score_b ? 'a' : 'b'))

const STATUS = {
  pending: { label: 'En attente', cls: 'bg-surface-alt text-muted' },
  confirmed: { label: 'Validé', cls: '' },
  disputed: { label: 'Contesté', cls: 'bg-danger/10 text-danger' },
} as const

const status = computed(() =>
  props.game.status === 'pending' && props.game.counted
    ? STATUS.confirmed
    : STATUS[props.game.status],
)

function delta(id: number): string | null {
  const d = props.game.deltas?.[id]
  if (d === undefined || d === null) return null
  return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0'
}

function lines(slot: Slot) {
  const s = sides.value[slot]
  return [
    { id: s.keeper, icon: '🧤', goals: props.game[`${slot}_keeper_goals`] },
    { id: s.attacker, icon: '⚡', goals: props.game[`${slot}_attacker_goals`] },
  ]
}
</script>

<template>
  <div class="flex flex-col gap-2 px-4 py-3">
    <div class="flex items-center justify-between gap-2 text-xs text-muted">
      <span>{{ formatDate(game.played_on) }}</span>
      <span v-if="status.label !== 'Validé'" class="rounded-full px-2 py-0.5" :class="status.cls">
        {{ status.label }}
      </span>
    </div>
    <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <div
        v-for="slot in ['a', 'b'] as const"
        :key="slot"
        class="flex flex-col gap-0.5 text-sm"
        :class="[
          slot === 'b' ? 'order-3 items-end text-right' : '',
          winner === slot ? 'font-semibold' : 'text-muted',
        ]"
      >
        <span
          v-for="line in lines(slot)"
          :key="line.id"
          class="flex items-center gap-1.5"
          :class="slot === 'b' && 'flex-row-reverse'"
        >
          <span aria-hidden="true" class="text-xs">{{ line.icon }}</span>
          <RouterLink
            :to="{ name: 'player', params: { playerId: line.id } }"
            class="truncate hover:underline"
            :class="highlight === line.id && 'text-primary'"
          >
            {{ playerName(season, line.id) }}
          </RouterLink>
          <span
            v-if="line.goals"
            class="text-xs font-normal text-muted tabular-nums"
            :title="`${line.goals} but${line.goals > 1 ? 's' : ''}`"
          >
            ⚽{{ line.goals }}
          </span>
          <span
            v-if="delta(line.id)"
            class="text-xs font-normal tabular-nums"
            :class="(game.deltas?.[line.id] ?? 0) >= 0 ? 'text-primary' : 'text-danger'"
          >
            {{ delta(line.id) }}
          </span>
        </span>
      </div>
      <div class="order-2 display text-3xl tabular-nums">
        {{ game.score_a }}<span class="px-1 text-muted">-</span>{{ game.score_b }}
      </div>
    </div>
    <slot />
  </div>
</template>
