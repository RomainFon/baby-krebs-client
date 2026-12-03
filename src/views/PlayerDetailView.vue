<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchPlayer } from '@/api/tournaments'
import type { PlayerDetail, PlayerGame } from '@/types'
import { formatDate, STATUS_LABELS } from '@/lib/tournament'
import { percent, plural, signed } from '@/lib/format'
import { SEASON_STATUS_LABELS } from '@/lib/league'
import AppIcon from '@/components/ui/AppIcon.vue'
import LeagueEloChart from '@/components/LeagueEloChart.vue'

const props = defineProps<{ playerId: number }>()

const player = ref<PlayerDetail | null>(null)
const error = ref<string | null>(null)

watch(
  () => props.playerId,
  async (id) => {
    error.value = null
    try {
      player.value = await fetchPlayer(id)
    } catch {
      error.value = 'Joueur introuvable.'
    }
  },
  { immediate: true },
)

const stats = computed(() => player.value?.stats ?? null)

// Bloc "Buts" : ses buts à lui (moyenne sur les matchs avec buteurs saisis)
// et le score cumulé de ses équipes.
const goalsPerGame = computed(() => {
  const s = stats.value
  return s && s.games_with_goals ? (s.goals_scored / s.games_with_goals).toFixed(1) : null
})
// Bloc "Postes" : attaque et défense (gardien), comptés manche par manche
// en BO3/BO5. Seulement les matchs où le gardien a été saisi.
const positions = computed(() => {
  const s = stats.value
  if (!s) return []
  const avg = (n: number, d: number) => (d ? (n / d).toFixed(1) : '–')
  return [
    {
      key: 'attack',
      emoji: '⚽',
      title: 'En attaque',
      played: s.games_as_attacker,
      wins: s.wins_as_attacker,
      rate: s.attacker_win_rate,
      figures: [
        { label: 'Buts', value: s.goals_scored_as_attacker },
        { label: 'Buts / match', value: avg(s.goals_scored_as_attacker, s.games_as_attacker) },
      ],
    },
    {
      key: 'keeper',
      emoji: '🧤',
      title: 'En défense',
      played: s.games_as_keeper,
      wins: s.wins_as_keeper,
      rate: s.keeper_win_rate,
      figures: [
        { label: 'Encaissés', value: s.goals_conceded_as_keeper },
        { label: 'Encaissés / match', value: avg(s.goals_conceded_as_keeper, s.games_as_keeper) },
        { label: 'Buts marqués', value: s.goals_scored_as_keeper },
      ],
    },
  ]
})

// Matchs : tournois + ligue mélangés (déjà triés par l'API). La forme
// reprend les 10 derniers résultats, la liste seulement les 3 derniers.
const won = (g: PlayerGame) => g.score_for > g.score_against
const form = computed(() => (player.value?.games.slice(0, 10) ?? []).slice().reverse())
const lastGames = computed(() => player.value?.games.slice(0, 3) ?? [])

// Ligue : meilleure place sur toutes les saisons (à égalité, le meilleur Elo).
const seasons = computed(() => player.value?.league_seasons ?? [])
const bestSeason = computed(
  () =>
    seasons.value
      .filter((s) => s.rank !== null)
      .sort((a, b) => a.rank! - b.rank! || b.elo - a.elo)[0] ?? null,
)
// Courbe d'Elo : la saison la plus récente par défaut, au choix sinon.
const chartSeasonId = ref<number | null>(null)
const chartSeason = computed(
  () => seasons.value.find((s) => s.id === chartSeasonId.value) ?? seasons.value[0] ?? null,
)

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }

// Répartition des matchs entre les deux postes (matchs avec gardien saisi).
const postShare = computed(() => {
  const s = stats.value
  const total = s ? s.games_as_attacker + s.games_as_keeper : 0
  if (!s || total === 0) return null
  return { attack: s.games_as_attacker / total, keeper: s.games_as_keeper / total }
})

// Commentaire « pour rire » sur les postes : d'abord un conseil s'il est
// nettement meilleur à un poste, sinon selon le poste où il joue le plus.
const postComment = computed(() => {
  const s = stats.value
  const share = postShare.value
  if (!s || !share) return null
  const att = s.attacker_win_rate
  const def = s.keeper_win_rate
  const perGame = s.games_as_keeper ? s.goals_conceded_as_keeper / s.games_as_keeper : 0
  if (s.games_as_attacker >= 3 && s.games_as_keeper >= 3 && Math.abs(att - def) >= 0.25) {
    return def > att
      ? {
          emoji: '🧤',
          text: `Conseil d'ami : reste au but. ${percent(def)} de victoires dans les cages, ${percent(att)} devant… les chiffres ont parlé.`,
        }
      : {
          emoji: '⚡',
          text: `Conseil d'ami : évite les cages. ${percent(att)} de victoires devant, ${percent(def)} en défense… tes coéquipiers te remercient d'avance.`,
        }
  }
  if (share.attack >= 0.8) {
    return att >= 0.6
      ? {
          emoji: '🎯',
          text: 'Avant-centre de métier : les cages, c’est seulement pour les regarder de loin.',
        }
      : {
          emoji: '🏃',
          text: 'Toujours devant, même quand ça ne rentre pas. La persévérance, ça compte.',
        }
  }
  if (share.keeper >= 0.8) {
    return perGame <= 7
      ? {
          emoji: '🧱',
          text: 'Un vrai mur : la rumeur dit que les balles font demi-tour toutes seules.',
        }
      : { emoji: '🧽', text: 'Un abonnement aux cages… pas encore aux arrêts.' }
  }
  if (share.attack >= 0.4 && share.attack <= 0.6) {
    return { emoji: '🔧', text: 'Couteau suisse : devant, derrière, partout. Le coéquipier idéal.' }
  }
  return share.attack > share.keeper
    ? { emoji: '⚽', text: 'Plutôt attaquant, mais accepte de dépanner au but (en soupirant).' }
    : {
        emoji: '🧤',
        text: 'Plutôt gardien, avec quelques escapades en attaque pour se dégourdir les poignets.',
      }
})

// Une phrase sur le bilan des fannys.
const fannyVerdict = computed(() => {
  const s = stats.value
  if (!s) return ''
  const { fannys_given: given, fannys_taken: taken } = s
  if (!given && !taken) return 'Jamais de fanny : tout en nuances.'
  if (given === taken) return 'Œil pour œil, fanny pour fanny.'
  if (!taken) return 'Sans pitié, et toujours au sec. 😎'
  if (!given) return 'Le dessous du baby n’a plus de secrets… à charge de revanche !'
  return given > taken ? 'Plus souvent bourreau que victime.' : 'Plus souvent dessous que dessus.'
})

// Petite phrase de bilan, pour le folklore.
const verdict = computed(() => {
  const s = player.value?.stats
  if (!s || s.played === 0) return 'Pas encore de match joué : tout reste à prouver.'
  if (s.titles > 0) return `Déjà ${plural(s.titles, 'titre')} au compteur. Respect.`
  if (s.fannys_taken > 0)
    return `A déjà dû passer sous le baby ${s.fannys_taken > 1 ? `${s.fannys_taken} fois` : 'une fois'} 🙈`
  if (s.win_rate >= 0.7) return 'Une valeur sûre, à prendre dans son équipe.'
  if (s.win_rate <= 0.3) return 'Le cœur y est, les buts un peu moins.'
  return 'Un joueur solide, ni héros ni zéro.'
})
</script>

<template>
  <main class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6">
    <RouterLink
      :to="{ name: 'players' }"
      class="flex h-11 w-11 items-center justify-center rounded-full bg-surface-alt text-muted hover:text-text"
      aria-label="Tous les joueurs"
    >
      <AppIcon name="arrow-left" class="h-5 w-5" />
    </RouterLink>

    <p v-if="error" class="text-sm text-danger">{{ error }}</p>
    <p v-else-if="!player" class="text-sm text-muted">Chargement…</p>

    <template v-else>
      <header>
        <p class="kicker">Joueur</p>
        <h1 class="display text-6xl sm:text-8xl">{{ player.name }}</h1>
        <p class="text-muted">{{ verdict }}</p>
      </header>

      <template v-if="stats">
        <!-- Bilan : matchs joués, % de victoires (V/D), titres. -->
        <section class="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <div class="flex flex-col justify-between gap-2 rounded-3xl bg-paper p-5 text-ink">
            <p class="text-sm font-semibold opacity-60">Matchs joués</p>
            <p class="display pt-[0.15em] text-7xl tabular-nums">{{ stats.played }}</p>
            <p class="text-sm opacity-60">
              tournois et ligue
              <template v-if="stats.titles">
                · <strong class="opacity-100">🏆 {{ plural(stats.titles, 'titre') }}</strong>
              </template>
            </p>
          </div>
          <div
            class="flex flex-col justify-between gap-4 rounded-3xl bg-primary p-5 text-primary-text"
          >
            <p class="flex items-baseline gap-2">
              <span class="display pt-[0.15em] text-7xl tabular-nums">{{
                stats.played ? percent(stats.win_rate) : '–'
              }}</span>
              <span class="text-sm font-semibold opacity-60">de victoires</span>
            </p>
            <div class="flex flex-col gap-1.5">
              <div class="flex h-3 gap-1 overflow-hidden rounded-full">
                <span
                  v-if="stats.wins"
                  class="h-full rounded-full bg-ink"
                  :style="{ width: `${(stats.wins / stats.played) * 100}%` }"
                />
                <span
                  v-if="stats.losses"
                  class="h-full rounded-full bg-ink/20"
                  :style="{ width: `${(stats.losses / stats.played) * 100}%` }"
                />
              </div>
              <p class="flex justify-between text-sm font-semibold">
                <span>{{ plural(stats.wins, 'victoire') }}</span>
                <span class="opacity-60">{{ plural(stats.losses, 'défaite') }}</span>
              </p>
            </div>
          </div>
        </section>

        <!-- Buts : les siens, puis le score cumulé de ses équipes. -->
        <section class="flex flex-col gap-3">
          <h2 class="section-title">Buts</h2>
          <div class="grid gap-3 md:grid-cols-3">
            <div class="flex flex-col gap-1 rounded-3xl bg-surface p-5">
              <p class="text-sm text-muted">⚽ Ses buts</p>
              <p class="display pt-[0.15em] text-5xl tabular-nums">{{ stats.goals_scored }}</p>
              <p class="text-sm text-muted">
                <template v-if="goalsPerGame">soit {{ goalsPerGame }} par match</template>
                <template v-else>buteurs pas encore saisis</template>
              </p>
            </div>
            <div class="flex flex-col gap-1 rounded-3xl bg-surface p-5">
              <p class="text-sm text-muted">🤝 Score cumulé de ses équipes</p>
              <p class="flex items-baseline gap-3">
                <span class="display pt-[0.15em] text-5xl tabular-nums"
                  >{{ stats.goals_for }}<span class="text-muted">–</span
                  >{{ stats.goals_against }}</span
                >
                <span
                  class="rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums"
                  :class="
                    stats.goal_diff >= 0 ? 'bg-primary text-primary-text' : 'bg-danger text-ink'
                  "
                  >{{ signed(stats.goal_diff) }}</span
                >
              </p>
              <p class="text-sm text-muted">buts marqués – encaissés</p>
            </div>
            <!-- Fannys : match gagné ou perdu 10-0. -->
            <div class="flex flex-col gap-3 rounded-3xl bg-paper p-5 text-ink">
              <p class="text-sm font-semibold opacity-60">🍑 Le coin des fannys</p>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <p class="display pt-[0.15em] text-5xl tabular-nums">
                    {{ stats.fannys_given }}<span class="ml-1 text-3xl">😈</span>
                  </p>
                  <p class="text-sm leading-tight opacity-60">adversaires envoyés dessous</p>
                </div>
                <div>
                  <p class="display pt-[0.15em] text-5xl tabular-nums">
                    {{ stats.fannys_taken }}<span class="ml-1 text-3xl">🙈</span>
                  </p>
                  <p class="text-sm leading-tight opacity-60">passages dessous</p>
                </div>
              </div>
              <p class="border-t border-ink/10 pt-2 text-sm font-semibold">{{ fannyVerdict }}</p>
            </div>
          </div>
        </section>

        <!-- Postes : répartition des matchs entre attaque et but, puis bilan à chaque poste. -->
        <section class="flex flex-col gap-3">
          <h2 class="section-title">Postes</h2>

          <div v-if="postShare" class="flex flex-col gap-2 rounded-3xl bg-surface p-5">
            <p class="text-xs text-muted">Matchs joués à chaque poste</p>
            <div class="flex items-end justify-between gap-4">
              <p>
                <span class="display text-4xl tabular-nums">{{ percent(postShare.attack) }}</span>
                <span class="ml-1.5 text-sm font-semibold">⚽ en attaque</span>
              </p>
              <p class="text-right">
                <span class="mr-1.5 text-sm font-semibold">en défense 🧤</span>
                <span class="display text-4xl tabular-nums">{{ percent(postShare.keeper) }}</span>
              </p>
            </div>
            <div class="flex h-3 gap-1 overflow-hidden rounded-full">
              <span
                v-if="postShare.attack"
                class="h-full rounded-full bg-primary"
                :style="{ width: `${postShare.attack * 100}%` }"
              />
              <span
                v-if="postShare.keeper"
                class="h-full rounded-full bg-paper"
                :style="{ width: `${postShare.keeper * 100}%` }"
              />
            </div>
            <p class="flex justify-between text-xs text-muted">
              <span>{{ plural(stats.games_as_attacker, 'match', 'matchs') }}</span>
              <span>{{ plural(stats.games_as_keeper, 'match', 'matchs') }}</span>
            </p>
          </div>

          <div class="grid gap-3 md:grid-cols-2">
            <article
              v-for="pos in positions"
              :key="pos.key"
              class="flex flex-col gap-4 rounded-3xl bg-surface p-5"
            >
              <header class="flex items-center gap-2">
                <span
                  class="flex h-9 w-9 items-center justify-center rounded-full bg-surface-alt text-lg"
                  >{{ pos.emoji }}</span
                >
                <span class="font-semibold">{{ pos.title }}</span>
              </header>
              <p v-if="pos.played === 0" class="text-sm text-muted">Jamais joué à ce poste.</p>
              <template v-else>
                <div class="flex flex-col gap-2">
                  <p class="flex items-baseline gap-2">
                    <span class="display text-5xl tabular-nums">{{ percent(pos.rate) }}</span>
                    <span class="text-sm text-muted">de victoires</span>
                  </p>
                  <!-- Victoires (lime) contre défaites (rouge), chiffres à chaque bout. -->
                  <div class="flex h-2.5 gap-1 overflow-hidden rounded-full">
                    <span
                      v-if="pos.wins"
                      class="h-full rounded-full bg-primary"
                      :style="{ width: `${pos.rate * 100}%` }"
                    />
                    <span
                      v-if="pos.played - pos.wins"
                      class="h-full rounded-full bg-danger"
                      :style="{ width: `${(1 - pos.rate) * 100}%` }"
                    />
                  </div>
                  <p class="flex justify-between text-xs font-semibold">
                    <span class="text-primary">{{ plural(pos.wins, 'victoire') }}</span>
                    <span class="text-danger">{{ plural(pos.played - pos.wins, 'défaite') }}</span>
                  </p>
                </div>
                <dl class="grid grid-cols-3 gap-3 border-t border-line pt-3">
                  <div v-for="f in pos.figures" :key="f.label">
                    <dt class="text-[11px] text-muted">{{ f.label }}</dt>
                    <dd class="display text-2xl tabular-nums">{{ f.value }}</dd>
                  </div>
                </dl>
              </template>
            </article>
          </div>
          <p
            v-if="postComment"
            class="flex items-start gap-3 rounded-3xl bg-paper px-5 py-4 font-medium text-ink"
          >
            <span class="text-2xl leading-none" aria-hidden="true">{{ postComment.emoji }}</span>
            <span>{{ postComment.text }}</span>
          </p>
        </section>
      </template>

      <!-- Derniers matchs (tournois + ligue) : forme sur 10, détail des 3 derniers. -->
      <section class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="section-title">Derniers matchs</h2>
          <div v-if="form.length" class="flex items-center gap-1" aria-label="Forme">
            <span class="mr-1 text-xs text-muted">Forme</span>
            <span
              v-for="g in form"
              :key="`${g.kind}-${g.id}`"
              class="flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold"
              :class="won(g) ? 'bg-primary text-primary-text' : 'bg-danger text-ink'"
              :title="`${g.score_for}–${g.score_against}`"
              >{{ won(g) ? 'V' : 'D' }}</span
            >
          </div>
        </div>
        <p v-if="lastGames.length === 0" class="text-sm text-muted">Aucun match joué.</p>
        <RouterLink
          v-for="game in lastGames"
          :key="`${game.kind}-${game.id}`"
          :to="
            game.kind === 'tournament'
              ? { name: 'games', params: { tournamentId: game.tournament_id } }
              : { name: 'league', query: { onglet: 'matchs' } }
          "
          class="card flex items-stretch overflow-hidden hover:bg-surface-alt"
        >
          <!-- Résultat bien visible : bandeau lime (victoire) ou rouge (défaite). -->
          <span
            class="flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 sm:w-24"
            :class="won(game) ? 'bg-primary text-primary-text' : 'bg-danger text-ink'"
          >
            <span class="display pt-[0.15em] text-3xl">{{ won(game) ? 'V' : 'D' }}</span>
            <span class="hidden text-[10px] font-bold tracking-wide uppercase sm:block">{{
              won(game) ? 'Victoire' : 'Défaite'
            }}</span>
          </span>
          <div class="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3">
            <div class="min-w-0">
              <p class="truncate text-xs text-muted">
                <template v-if="game.kind === 'tournament'">
                  🏆 {{ game.tournament_name }} · M{{ game.number }}
                </template>
                <template v-else>🪜 Ligue · {{ game.season_name }}</template>
                · {{ formatDate(game.played_at) }}
              </p>
              <p class="truncate">
                <template v-if="game.kind === 'tournament'">{{ game.team_name }}</template>
                <template v-else>avec {{ game.partner_name }}</template>
                <span class="text-muted"> contre </span>{{ game.opponent_name }}
              </p>
              <p class="mt-1 flex flex-wrap gap-1.5 text-xs">
                <span
                  v-if="game.keeper !== null"
                  class="rounded-full bg-surface-alt px-2 py-0.5 font-semibold"
                  >{{ game.keeper ? '🧤 Gardien' : '⚡ Attaquant'
                  }}<template
                    v-if="game.kind === 'tournament' && game.keeper && game.keeper_manches !== null"
                    >&nbsp;{{ game.keeper_manches }}/{{ game.sets?.length ?? 0 }}</template
                  ></span
                >
                <span
                  v-if="game.goals_scored !== null"
                  class="rounded-full bg-surface-alt px-2 py-0.5 font-semibold"
                  title="Buts marqués par le joueur"
                  >{{ game.goals_scored }} ⚽</span
                >
                <span
                  v-if="game.kind === 'league' && game.elo_delta !== null"
                  class="rounded-full bg-surface-alt px-2 py-0.5 font-semibold tabular-nums"
                  title="Elo gagné ou perdu"
                  >Elo {{ signed(game.elo_delta) }}</span
                >
              </p>
            </div>
            <span class="flex shrink-0 flex-col items-end">
              <span class="display text-3xl tabular-nums">
                {{ game.score_for }}–{{ game.score_against }}
              </span>
              <!-- BO3/BO5 : score = manches, détail des points en dessous. -->
              <span
                v-if="game.kind === 'tournament' && game.sets"
                class="text-[10px] text-muted tabular-nums"
              >
                {{ game.sets.map(([f, a]) => `${f}-${a}`).join(' · ') }}
              </span>
            </span>
          </div>
        </RouterLink>
      </section>

      <!-- Ligue : meilleur résultat et bilan de chaque saison. -->
      <section v-if="seasons.length" class="flex flex-col gap-3">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="section-title">Ligue</h2>
          <RouterLink :to="{ name: 'league' }" class="text-sm text-muted hover:text-text"
            >Classement →</RouterLink
          >
        </div>
        <div class="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <div
            class="flex flex-col justify-between gap-3 rounded-3xl bg-primary p-5 text-primary-text"
          >
            <p class="text-xs font-semibold opacity-60">Meilleur résultat</p>
            <template v-if="bestSeason">
              <p class="display pt-[0.15em] text-6xl tabular-nums">
                {{ MEDALS[bestSeason.rank!] ?? '' }} {{ bestSeason.rank
                }}<sup class="text-2xl normal-case">{{ bestSeason.rank === 1 ? 'er' : 'e' }}</sup>
              </p>
              <p class="text-sm font-medium opacity-70">
                sur {{ bestSeason.ranked_count }} · {{ bestSeason.name }}
                <template v-if="bestSeason.status === 'current'">(en cours)</template>
              </p>
            </template>
            <p v-else class="text-sm font-medium opacity-70">
              Pas encore classé : toujours en placement.
            </p>
          </div>
          <div class="card flex flex-col divide-y divide-line self-start">
            <div
              v-for="s in seasons"
              :key="s.id"
              class="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div class="min-w-0">
                <p class="truncate font-medium">{{ s.name }}</p>
                <p class="text-xs text-muted">
                  {{ SEASON_STATUS_LABELS[s.status] }} · {{ plural(s.games, 'match', 'matchs') }} ·
                  {{ percent(s.wins / s.games) }} V
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-4 text-right">
                <div>
                  <p class="text-[11px] text-muted">Elo</p>
                  <p class="display text-2xl tabular-nums">{{ s.elo }}</p>
                </div>
                <div class="w-14">
                  <p class="text-[11px] text-muted">Place</p>
                  <p class="display text-2xl tabular-nums">
                    <template v-if="s.rank"
                      >{{ MEDALS[s.rank] ?? '' }}{{ s.rank
                      }}<span class="normal-case">e</span></template
                    >
                    <span v-else class="text-base text-muted" title="En placement">–</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Courbe d'Elo de la saison choisie. -->
        <div v-if="chartSeason && chartSeason.history.length" class="card flex flex-col gap-3 p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-semibold">Évolution de l'Elo</p>
              <p class="text-xs text-muted">
                {{ chartSeason.name }} · de {{ chartSeason.start }} à {{ chartSeason.elo }}
                <template v-if="chartSeason.peak > chartSeason.start">
                  · record {{ chartSeason.peak }}</template
                >
              </p>
            </div>
            <div v-if="seasons.length > 1" class="flex flex-wrap gap-1.5">
              <button
                v-for="s in seasons"
                :key="s.id"
                type="button"
                class="pill py-1 text-xs"
                :class="s.id === chartSeason.id && 'pill-active'"
                @click="chartSeasonId = s.id"
              >
                {{ s.name }}
              </button>
            </div>
          </div>
          <LeagueEloChart
            :key="chartSeason.id"
            :history="chartSeason.history"
            :start="chartSeason.start"
            :peak="chartSeason.peak"
          />
        </div>
      </section>

      <div class="grid gap-6 md:grid-cols-2">
        <section class="flex flex-col gap-2">
          <h2 class="section-title">Coéquipiers</h2>
          <p v-if="player.partners.length" class="-mt-1 text-xs text-muted">
            Les 3 partenaires les plus fréquents.
          </p>
          <p v-if="player.partners.length === 0" class="text-sm text-muted">
            Aucun pour l'instant.
          </p>
          <RouterLink
            v-for="partner in player.partners.slice(0, 3)"
            :key="partner.id"
            :to="{ name: 'player', params: { playerId: partner.id } }"
            class="card flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-alt"
          >
            <span class="font-medium">{{ partner.name }}</span>
            <span class="text-xs text-muted">
              {{ partner.wins }} V / {{ plural(partner.played, 'match', 'matchs') }}
            </span>
          </RouterLink>
        </section>

        <section class="flex flex-col gap-2">
          <h2 class="section-title">Tournois</h2>
          <p v-if="player.teams.length === 0" class="text-sm text-muted">
            Aucun tournoi joué pour l'instant.
          </p>
          <RouterLink
            v-for="team in player.teams"
            :key="team.id"
            :to="{ name: 'team', params: { tournamentId: team.tournament_id, teamId: team.id } }"
            class="card flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-alt"
          >
            <div class="min-w-0">
              <p class="truncate font-medium">{{ team.tournament_name }}</p>
              <p class="truncate text-xs text-muted">
                {{ team.name }} · avec {{ team.partner.name }}
              </p>
            </div>
            <span class="shrink-0 text-xs text-muted">{{
              STATUS_LABELS[team.tournament_status]
            }}</span>
          </RouterLink>
        </section>
      </div>
    </template>
  </main>
</template>
