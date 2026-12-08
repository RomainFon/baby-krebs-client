<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { percent, signed } from '@/lib/format'

// Podium des 3 premiers du classement de la ligue : 2e à gauche, 1er au
// centre (lime, surélevé), 3e à droite, comme une vraie marche. Une ligne est
// un joueur (carte vers sa fiche) ou un duo (`players`, un nom par ligne).
interface PodiumRow {
  player?: { id: number; name: string }
  players?: [{ id: number; name: string }, { id: number; name: string }]
  value: number
  count: number
  winsAt: number
  last_delta: number | null
}

const props = defineProps<{ rows: PodiumRow[]; me?: number; showDelta?: boolean }>()

const STEPS = [
  // `step` : hauteur de la marche (les cartes reposent sur la même base).
  { rank: 2, medal: '🥈', cls: 'bg-paper text-ink', step: 'pb-6 sm:pb-10' },
  { rank: 1, medal: '🥇', cls: 'bg-primary text-primary-text', step: 'pb-10 sm:pb-16' },
  { rank: 3, medal: '🥉', cls: 'bg-surface text-text', step: 'pb-4 sm:pb-6' },
] as const

const isMine = (row: PodiumRow) =>
  props.me !== undefined &&
  (row.player?.id === props.me || !!row.players?.some((p) => p.id === props.me))

const steps = computed(() =>
  STEPS.map((step) => ({ ...step, row: props.rows[step.rank - 1] })).filter((s) => s.row),
)
</script>

<template>
  <ol class="grid grid-cols-3 items-end gap-2 sm:gap-3" aria-label="Podium">
    <li v-for="step in steps" :key="step.rank">
      <component
        :is="step.row!.player ? RouterLink : 'div'"
        :to="step.row!.player && { name: 'player', params: { playerId: step.row!.player.id } }"
        class="flex flex-col items-center gap-1 rounded-3xl px-2 pt-4 text-center sm:gap-2 sm:px-5 sm:pt-5"
        :class="[
          step.cls,
          step.step,
          step.row!.player && 'transition-transform hover:-translate-y-0.5',
          isMine(step.row!) && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
        ]"
      >
        <span class="text-2xl sm:text-4xl" aria-hidden="true">{{ step.medal }}</span>
        <span class="sr-only">{{ step.rank }}e</span>
        <span
          v-if="step.row!.player"
          class="display w-full truncate pt-[0.15em]"
          :class="step.rank === 1 ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-3xl'"
        >
          {{ step.row!.player.name }}
        </span>
        <span
          v-else-if="step.row!.players"
          class="display flex w-full flex-col pt-[0.15em] leading-[1.05]"
          :class="step.rank === 1 ? 'text-xl sm:text-3xl' : 'text-lg sm:text-2xl'"
        >
          <RouterLink
            v-for="(p, i) in step.row!.players"
            :key="p.id"
            :to="{ name: 'player', params: { playerId: p.id } }"
            class="truncate pt-[0.15em] hover:underline"
            ><span v-if="i" class="font-sans text-sm opacity-60">& </span>{{ p.name }}</RouterLink
          >
        </span>
        <span class="display text-3xl tabular-nums sm:text-5xl">{{ step.row!.value }}</span>
        <span class="text-xs whitespace-nowrap opacity-70 sm:text-sm">
          <span class="hidden sm:inline">{{ step.row!.count }} matchs · </span
          >{{ percent(step.row!.winsAt / step.row!.count) }} V
        </span>
        <span
          v-if="showDelta && step.row!.last_delta !== null"
          class="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
          :class="step.rank === 3 ? 'bg-surface-alt' : 'bg-ink/10'"
        >
          {{ signed(step.row!.last_delta) }}<span class="hidden sm:inline"> au dernier match</span>
        </span>
      </component>
    </li>
  </ol>
</template>
