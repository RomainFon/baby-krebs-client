<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { TournamentSummary } from '@/types'
import { parseDay } from '@/lib/tournament'
import TeamBadge from '@/components/TeamBadge.vue'

// Vainqueur du dernier tournoi terminé, mis en avant sur l'accueil
// (demande du 2026-12-08). Masqué tant qu'aucun tournoi n'est fini.
const props = defineProps<{ tournaments: TournamentSummary[] }>()

const last = computed(() => {
  const time = (t: TournamentSummary) =>
    parseDay(t.starts_at)?.getTime() ?? Date.parse(t.created_at)
  return (
    props.tournaments
      .filter((t) => t.status === 'finished' && t.champion)
      .sort((a, b) => time(b) - time(a) || b.id - a.id)[0] ?? null
  )
})

const when = computed(() => {
  const d = parseDay(last.value?.starts_at ?? null)
  return d ? d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null
})
</script>

<template>
  <section v-if="last && last.champion" class="flex flex-col gap-4">
    <h2 class="section-title">Champions en titre</h2>
    <RouterLink
      :to="{ name: 'team', params: { tournamentId: last.id, teamId: last.champion.id } }"
      class="relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-primary p-6 text-primary-text transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:gap-8 sm:p-8"
    >
      <span
        class="pointer-events-none absolute -right-6 -bottom-10 text-[10rem] leading-none opacity-15 select-none sm:text-[14rem]"
        aria-hidden="true"
        >🏆</span
      >
      <TeamBadge :team="last.champion" size="xl" class="ring-4 ring-ink/10" />
      <div class="relative flex min-w-0 flex-col gap-1">
        <p class="text-sm font-medium opacity-70">
          🏆 Vainqueurs · {{ last.name }}<template v-if="when"> · {{ when }}</template>
        </p>
        <p class="display truncate pt-[0.15em] text-5xl sm:text-7xl">{{ last.champion.name }}</p>
        <p class="text-lg font-semibold">{{ last.champion.players.join(' & ') }}</p>
      </div>
      <span class="relative text-sm font-semibold sm:ml-auto sm:self-end">Voir l’équipe →</span>
    </RouterLink>
  </section>
</template>
