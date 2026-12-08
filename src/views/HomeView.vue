<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchStats } from '@/api/tournaments'
import { useTournamentStore } from '@/stores/tournament'
import { percent, plural } from '@/lib/format'
import type { GlobalStats, PlayerWithStats } from '@/types'
import StatTile from '@/components/StatTile.vue'
import TournamentCard from '@/components/TournamentCard.vue'
import MatchupCard from '@/components/MatchupCard.vue'
import GameModal from '@/components/GameModal.vue'
import BrandName from '@/components/ui/BrandName.vue'
import LeagueHomeBlock from '@/components/LeagueHomeBlock.vue'
import LastChampionBlock from '@/components/LastChampionBlock.vue'

const store = useTournamentStore()
const stats = ref<GlobalStats | null>(null)
const isLoading = ref(true)

onMounted(async () => {
  try {
    const [, s] = await Promise.all([store.loadList(), fetchStats()])
    stats.value = s
    const first = live.value[0]
    if (first && store.current?.id !== first.id) await store.load(first.id)
  } finally {
    isLoading.value = false
  }
})

const live = computed(() =>
  store.list.filter((t) => t.status === 'groups' || t.status === 'bracket'),
)

// Détail du premier tournoi en cours, pour afficher son prochain match.
const liveDetail = computed(() => (store.current?.id === live.value[0]?.id ? store.current : null))
const nextGame = computed(() => {
  const t = liveDetail.value
  if (!t) return null
  return (
    t.games
      .filter((g) => g.score_a === null && g.team_a_id !== null && g.team_b_id !== null)
      .sort((a, b) => {
        const da = a.scheduled_at ? Date.parse(a.scheduled_at) : Infinity
        const db = b.scheduled_at ? Date.parse(b.scheduled_at) : Infinity
        return da - db || a.number - b.number
      })[0] ?? null
  )
})
const openedGameId = ref<number | null>(null)
const openedGame = computed(
  () => liveDetail.value?.games.find((g) => g.id === openedGameId.value) ?? null,
)

function playerLink(p: PlayerWithStats) {
  return { name: 'player', params: { playerId: p.id } }
}

function perKeeperGame(p: PlayerWithStats): string {
  return (p.stats.goals_conceded_as_keeper / p.stats.games_as_keeper).toFixed(1)
}

// Tuiles "pour rire" : chacune est masquée tant qu'il n'y a pas de quoi la remplir.
const funTiles = computed(() => {
  const s = stats.value
  if (!s || s.games_played === 0) return []
  const tiles = [
    s.best_player && {
      variant: 'lime' as const,
      emoji: '👑',
      label: 'Meilleur joueur',
      value: s.best_player.name,
      detail: `${percent(s.best_player.stats.win_rate)} de victoires sur ${plural(s.best_player.stats.played, 'match')}`,
      to: playerLink(s.best_player),
    },
    s.worst_player && {
      variant: 'paper' as const,
      emoji: '💩',
      label: 'Le Valère Germain du baby',
      value: s.worst_player.name,
      detail: `${percent(s.worst_player.stats.win_rate)} de victoires… courage !`,
      to: playerLink(s.worst_player),
    },
    s.top_scorer && {
      emoji: '🔫',
      label: 'Gâchette d’or',
      value: s.top_scorer.name,
      // Vrais buts perso dès que des buteurs ont été saisis, sinon ceux de son équipe.
      detail: s.top_scorer.stats.goals_scored
        ? `${plural(s.top_scorer.stats.goals_scored, 'but')} marqués`
        : `${plural(s.top_scorer.stats.goals_for, 'but')} marqués avec son équipe`,
      to: playerLink(s.top_scorer),
    },
    s.leakiest && {
      emoji: '🧽',
      label: 'La passoire',
      value: s.leakiest.name,
      // Vrais buts encaissés dans les cages dès que des gardiens ont été saisis.
      detail: s.leakiest.stats.games_as_keeper
        ? `${perKeeperGame(s.leakiest)} buts encaissés par match dans les cages`
        : `${(s.leakiest.stats.goals_against / s.leakiest.stats.played).toFixed(1)} buts encaissés par match`,
      to: playerLink(s.leakiest),
    },
    // Avec un seul gardien saisi, le Mur serait aussi la Passoire : masqué.
    s.best_keeper &&
      s.best_keeper.id !== s.leakiest?.id && {
        emoji: '🧱',
        label: 'Le Mur',
        value: s.best_keeper.name,
        detail: `${perKeeperGame(s.best_keeper)} buts encaissés par match dans les cages`,
        to: playerLink(s.best_keeper),
      },
    s.most_games && {
      emoji: '🏃',
      label: 'L’acharné',
      value: s.most_games.name,
      detail: plural(s.most_games.stats.played, 'match joué', 'matchs joués'),
      to: playerLink(s.most_games),
    },
    s.most_titles && {
      emoji: '🏆',
      label: 'Collectionneur de titres',
      value: s.most_titles.name,
      detail: plural(s.most_titles.stats.titles, 'tournoi gagné', 'tournois gagnés'),
      to: playerLink(s.most_titles),
    },
    s.fanny_victim && {
      emoji: '🙈',
      label: 'Abonné au dessous du baby',
      value: s.fanny_victim.name,
      detail: plural(s.fanny_victim.stats.fannys_taken, 'fanny encaissée', 'fannys encaissées'),
      to: playerLink(s.fanny_victim),
    },
  ]
  return tiles.filter((t) => !!t)
})
</script>

<template>
  <main class="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-6 sm:py-10">
    <header>
      <p class="kicker">Bienvenue sur</p>
      <h1 class="display text-6xl break-words sm:text-8xl"><BrandName /></h1>
    </header>

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>

    <template v-else>
      <LastChampionBlock :tournaments="store.list" />

      <!-- Tournoi en cours seulement s'il y en a un ; sinon la ligue passe devant. -->
      <section v-if="live.length" class="flex flex-col gap-4">
        <h2 class="section-title">Tournoi en cours</h2>
        <div class="grid gap-4 lg:grid-cols-2">
          <TournamentCard v-for="t in live" :key="t.id" :tournament="t" featured />
          <div v-if="liveDetail && nextGame" class="flex flex-col gap-2">
            <p class="px-1 text-sm text-muted">Prochain match</p>
            <MatchupCard
              :tournament="liveDetail"
              :game="nextGame"
              @open="openedGameId = $event.id"
            />
          </div>
        </div>
      </section>

      <LeagueHomeBlock />

      <section v-if="funTiles.length" class="flex flex-col gap-4">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="section-title">
            Le coin des stats
            <span class="ml-1 font-sans text-sm font-normal tracking-normal text-muted normal-case"
              >tournois + ligue</span
            >
          </h2>
          <RouterLink :to="{ name: 'players' }" class="text-sm text-muted hover:text-text">
            Tous les joueurs →
          </RouterLink>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <StatTile v-for="tile in funTiles" :key="tile.label" v-bind="tile" />
        </div>
      </section>
    </template>

    <GameModal
      v-if="liveDetail"
      :tournament="liveDetail"
      :game="openedGame"
      @close="openedGameId = null"
    />
  </main>
</template>
