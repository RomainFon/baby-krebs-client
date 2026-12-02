<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLeagueStore } from '@/stores/league'
import { useAuthStore } from '@/stores/auth'
import { canAnswer, rankingFor } from '@/lib/league'
import { plural } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import LeaguePodium from '@/components/LeaguePodium.vue'
import LeagueGameRow from '@/components/LeagueGameRow.vue'

// Bloc « Ligue » de l'accueil : saison en cours (sinon la plus récente),
// podium Elo, derniers matchs et raccourcis vers la page /ligue.
const league = useLeagueStore()
const auth = useAuthStore()
const isLoading = ref(true)

onMounted(async () => {
  try {
    await league.loadSeasons()
    const id = league.defaultSeasonId()
    if (id && league.current?.id !== id) await league.load(id)
  } finally {
    isLoading.value = false
  }
})

const season = computed(() =>
  league.current && league.current.id === league.defaultSeasonId() ? league.current : null,
)
const me = computed(() => auth.user?.player?.id)

const ranked = computed(() =>
  season.value
    ? rankingFor(season.value, 'overall').filter((r) => r.count >= season.value!.rules.min_games)
    : [],
)
const lastGames = computed(() => season.value?.games.slice(0, 3) ?? [])
const toAnswer = computed(
  () => season.value?.games.filter((g) => canAnswer(g, me.value)).length ?? 0,
)
const canEnter = computed(
  () => season.value?.status === 'current' && (auth.user?.player || auth.isAdmin),
)
</script>

<template>
  <section v-if="!isLoading && season" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-baseline justify-between gap-3">
      <h2 class="section-title">Ligue · {{ season.name }}</h2>
      <RouterLink :to="{ name: 'league' }" class="text-sm text-muted hover:text-text">
        Tout le classement →
      </RouterLink>
    </div>

    <RouterLink
      v-if="toAnswer"
      :to="{ name: 'league' }"
      class="flex items-center justify-between gap-3 rounded-3xl bg-primary px-5 py-3 text-sm font-semibold text-primary-text"
    >
      <span>{{ plural(toAnswer, 'match', 'matchs') }} à confirmer</span>
      <span aria-hidden="true">→</span>
    </RouterLink>

    <div class="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div class="flex flex-col gap-2">
        <p class="px-1 text-sm text-muted">
          Classement Elo · {{ plural(season.games_count, 'match', 'matchs') }} · jusqu'au
          {{ formatDate(season.ends_on) }}
        </p>
        <LeaguePodium v-if="ranked.length >= 3" :rows="ranked.slice(0, 3)" :me="me" show-delta />
        <p v-else class="card p-6 text-center text-sm text-muted">
          Le podium apparaît dès 3 joueurs classés ({{
            plural(season.rules.min_games, 'match', 'matchs')
          }}
          validés chacun).
        </p>
      </div>

      <div class="flex flex-col gap-2">
        <p class="px-1 text-sm text-muted">Derniers matchs</p>
        <div v-if="lastGames.length" class="card flex flex-col divide-y divide-line">
          <LeagueGameRow
            v-for="g in lastGames"
            :key="g.id"
            :season="season"
            :game="g"
            :highlight="me"
          />
        </div>
        <p v-else class="card p-6 text-center text-sm text-muted">Aucun match pour l'instant.</p>
        <div class="flex flex-wrap gap-2 pt-1">
          <RouterLink v-if="canEnter" :to="{ name: 'league-entry' }" class="btn-primary"
            >+ Saisir un match</RouterLink
          >
          <RouterLink :to="{ name: 'league', query: { onglet: 'matchs' } }" class="btn-ghost"
            >Tous les matchs</RouterLink
          >
        </div>
      </div>
    </div>
  </section>
</template>
