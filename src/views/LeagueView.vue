<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { confirmLeagueGame, deleteLeagueGame, disputeLeagueGame } from '@/api/league'
import { useAuthStore } from '@/stores/auth'
import { useLeagueStore } from '@/stores/league'
import { extractErrorMessage } from '@/lib/apiError'
import { percent, plural, signed } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import { SEASON_STATUS_LABELS, canAnswer, leagueTeaser, rankingFor, sideOf } from '@/lib/league'
import type { RankingKind } from '@/lib/league'
import { leagueStats } from '@/lib/leagueStats'
import type { LeagueGame } from '@/types'
import LeagueGameRow from '@/components/LeagueGameRow.vue'
import LeagueDuoTable from '@/components/LeagueDuoTable.vue'
import LeagueHelp from '@/components/LeagueHelp.vue'
import LeaguePodium from '@/components/LeaguePodium.vue'
import LeagueScorersTable from '@/components/LeagueScorersTable.vue'
import LeagueStats from '@/components/LeagueStats.vue'
import LeagueRecap from '@/components/LeagueRecap.vue'
import LeagueTeaser from '@/components/LeagueTeaser.vue'
import { liveScore, loadLiveMatch } from '@/lib/liveMatch'
import PageTitle from '@/components/ui/PageTitle.vue'

const auth = useAuthStore()
const league = useLeagueStore()
const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const actionError = ref<string | null>(null)
const busyId = ref<number | null>(null)

// Match en direct en cours sur ce téléphone : bandeau pour le reprendre.
const liveMatch = loadLiveMatch()
const liveScoreText = liveMatch ? `${liveScore(liveMatch).a} – ${liveScore(liveMatch).b}` : ''

// Saison choisie dans l'URL (?saison=), sinon celle en cours.
const seasonId = computed(() => Number(route.query.saison) || league.defaultSeasonId())

onMounted(async () => {
  try {
    await league.loadSeasons()
  } finally {
    isLoading.value = false
  }
})

watch(
  seasonId,
  (id) => {
    if (id && league.current?.id !== id) league.load(id)
  },
  { immediate: true },
)

const season = computed(() => (league.current?.id === seasonId.value ? league.current : null))
// Aucune saison commencée : écran d'attente à la place du classement vide.
const teaser = computed(() => (isLoading.value ? null : leagueTeaser(league.seasons)))
const me = computed(() => auth.user?.player?.id)

// Vues du classement : les classements Elo (joueurs, par poste, duos),
// mis en avant, puis le classement secondaire des buteurs.
type RankingView = RankingKind | 'duos' | 'buteurs'
const KINDS: { key: RankingView; label: string; icon: string; title: string }[] = [
  { key: 'overall', label: 'Général', icon: '🏆', title: 'Classement Elo' },
  { key: 'attacker', label: 'Attaquants', icon: '⚡', title: 'Classement Elo · attaquants' },
  { key: 'keeper', label: 'Défenseurs', icon: '🧤', title: 'Classement Elo · défenseurs' },
  { key: 'duos', label: 'Duos', icon: '🤝', title: 'Classement des duos' },
  { key: 'buteurs', label: 'Buteurs', icon: '⚽', title: 'Classement des buteurs' },
]
const MAIN_KINDS = KINDS.slice(0, 4)
const OTHER_KINDS = KINDS.slice(4)
const kind = ref<RankingView>('overall')
const isElo = (k: RankingView): k is RankingKind => k !== 'duos' && k !== 'buteurs'

const rows = computed(() =>
  season.value && isElo(kind.value) ? rankingFor(season.value, kind.value) : [],
)
const duos = computed(() => (season.value ? leagueStats(season.value).duos : []))
// Podium des duos : les 3 meilleurs Elo parmi les duos classés.
const duoPodium = computed(() => {
  const top = duos.value
    .filter((d) => d.elo_ranked)
    .sort((x, y) => y.elo - x.elo || y.games - x.games)
    .slice(0, 3)
  return top.length === 3
    ? top.map((d) => ({
        players: d.players,
        value: d.elo,
        count: d.games,
        winsAt: d.wins,
        last_delta: d.last_delta,
      }))
    : []
})
const minGames = computed(() => season.value?.rules.min_games ?? 5)
const ranked = computed(() => rows.value.filter((r) => r.count >= minGames.value))
const placing = computed(() => rows.value.filter((r) => r.count < minGames.value))
// Podium dès 3 joueurs classés ; le tableau reprend au 4e.
const podiumSize = computed(() => (ranked.value.length >= 3 ? 3 : 0))
const tableRows = computed(() => ranked.value.slice(podiumSize.value))

// Matchs qui attendent ma réponse, et ceux que j'ai saisis en attente.
const toAnswer = computed(() => season.value?.games.filter((g) => canAnswer(g, me.value)) ?? [])
const myPending = computed(
  () =>
    season.value?.games.filter(
      (g) =>
        g.status === 'pending' &&
        !g.counted &&
        !canAnswer(g, me.value) &&
        sideOf(g, me.value) !== null,
    ) ?? [],
)
// Onglets (?onglet=), comme l'admin d'un tournoi.
const TABS = [
  { key: 'classement', label: 'Classement' },
  { key: 'matchs', label: 'Matchs' },
  { key: 'stats', label: 'Stats' },
  { key: 'bilan', label: 'Bilan' },
  { key: 'aide', label: '?', title: 'Comment marche la ligue' },
] as const
type TabKey = (typeof TABS)[number]['key']
// Le bilan n'existe qu'une fois la saison terminée, et c'est alors la page
// d'arrivée (premier onglet).
const isFinished = computed(() => season.value?.status === 'finished')
const tabs = computed(() =>
  isFinished.value
    ? [TABS[3], ...TABS.filter((t) => t.key !== 'bilan')]
    : TABS.filter((t) => t.key !== 'bilan'),
)
const defaultTab = computed<TabKey>(() => (isFinished.value ? 'bilan' : 'classement'))
const tab = computed<TabKey>(() =>
  tabs.value.some((t) => t.key === route.query.onglet)
    ? (route.query.onglet as TabKey)
    : defaultTab.value,
)
function setTab(key: TabKey) {
  router.replace({ query: { ...route.query, onglet: key === defaultTab.value ? undefined : key } })
}

// Onglet Matchs : toute la saison, par paquets de 10.
const PAGE = 10
const shownGames = ref(PAGE)
watch(seasonId, () => (shownGames.value = PAGE))
const games = computed(() => season.value?.games.slice(0, shownGames.value) ?? [])

// Saisie publique : tout le monde peut saisir dans la saison en cours.
const canEnter = computed(() => season.value?.status === 'current')

async function act(game: LeagueGame, action: 'confirm' | 'dispute' | 'delete') {
  if (
    action === 'dispute' &&
    !confirm('Contester ce match ? Il ne comptera pas tant qu’un admin n’aura pas tranché.')
  )
    return
  if (action === 'delete' && !confirm('Supprimer ce match ?')) return
  actionError.value = null
  busyId.value = game.id
  try {
    const call = {
      confirm: confirmLeagueGame,
      dispute: disputeLeagueGame,
      delete: deleteLeagueGame,
    }[action]
    league.replace(await call(game.id))
  } catch (e) {
    actionError.value = extractErrorMessage(e, 'Action impossible.')
  } finally {
    busyId.value = null
  }
}

function hoursLeft(game: LeagueGame): string {
  if (!game.auto_confirm_at) return ''
  const h = Math.max(0, Math.ceil((Date.parse(game.auto_confirm_at) - Date.now()) / 3_600_000))
  return h > 1 ? `${h} h` : 'moins d’une heure'
}

// Saisons : celle en cours en avant ; les autres (passées, à venir) dans un
// menu discret. Changer de saison repart sur sa page d'arrivée.
const currentSeason = computed(() => league.seasons.find((s) => s.status === 'current') ?? null)
const otherSeasons = computed(() => league.seasons.filter((s) => s.id !== currentSeason.value?.id))
// Dernière saison (aucune ne commence après) : on peut préparer la suivante.
const isLatestSeason = computed(
  () => !!season.value && !league.seasons.some((s) => s.starts_on > season.value!.ends_on),
)
const lastFinished = computed(() => league.seasons.find((s) => s.status === 'finished') ?? null)
const isArchive = computed(() => !!currentSeason.value && seasonId.value !== currentSeason.value.id)

function chooseSeason(id: number | null) {
  router.push({ query: id && id !== currentSeason.value?.id ? { saison: id } : {} })
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <PageTitle
        kicker="Ligue"
        :title="teaser ? 'La ligue arrive' : (season?.name ?? 'Classement')"
      />
      <RouterLink v-if="canEnter" :to="{ name: 'league-entry' }" class="btn-primary">
        + Saisir un match
      </RouterLink>
    </div>

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <LeagueTeaser v-else-if="teaser" :next="teaser.next" />

    <template v-else>
      <RouterLink
        v-if="liveMatch"
        :to="{ name: 'league-live' }"
        class="flex items-center justify-between gap-3 rounded-3xl bg-primary px-5 py-3 font-semibold text-primary-text"
      >
        <span class="flex min-w-0 items-center gap-2">
          <span class="live-badge shrink-0"
            ><span class="h-2 w-2 animate-pulse rounded-full bg-live" /> Live</span
          >
          <span class="truncate">Match en direct</span>
          <span class="shrink-0 whitespace-nowrap tabular-nums">{{ liveScoreText }}</span>
        </span>
        <span class="shrink-0 whitespace-nowrap">Reprendre →</span>
      </RouterLink>

      <p v-if="league.error" class="text-sm text-danger">{{ league.error }}</p>
      <p v-else-if="!season" class="text-sm text-muted">Chargement…</p>

      <template v-else>
        <div class="-mt-4 flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-muted">
            <span v-if="season.status === 'current'" class="live-badge mr-1 align-middle"
              ><span class="h-2 w-2 animate-pulse rounded-full bg-live" /> En cours</span
            >
            <template v-else>{{ SEASON_STATUS_LABELS[season.status] }} · </template>
            du {{ formatDate(season.starts_on) }} au {{ formatDate(season.ends_on) }} ·
            {{ plural(season.games_count, 'match', 'matchs') }}
          </p>
          <!-- Autres saisons : menu discret (la saison en cours reste en avant). -->
          <select
            v-if="otherSeasons.length"
            :value="isArchive || !currentSeason ? season.id : ''"
            class="field w-auto py-1.5 text-sm text-muted"
            aria-label="Changer de saison"
            @change="chooseSeason(Number(($event.target as HTMLSelectElement).value) || null)"
          >
            <option v-if="currentSeason" value="">
              {{ isArchive ? `← ${currentSeason.name} (en cours)` : 'Saisons précédentes…' }}
            </option>
            <option v-for="s in otherSeasons" :key="s.id" :value="s.id">
              {{ s.name }} · {{ SEASON_STATUS_LABELS[s.status].toLowerCase() }}
            </option>
          </select>
        </div>

        <!-- Saison passée consultée : retour facile à la saison en cours. -->
        <div
          v-if="isArchive"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-3"
        >
          <p class="text-sm text-muted">
            {{
              isFinished ? '📦 Saison terminée : tu consultes les archives.' : '📅 Saison à venir.'
            }}
          </p>
          <button type="button" class="btn-primary py-1.5 text-sm" @click="chooseSeason(null)">
            Revenir à {{ currentSeason!.name }}
          </button>
        </div>

        <!-- Saison en cours : le bilan de la dernière saison terminée, en vitrine. -->
        <button
          v-else-if="lastFinished && season.status === 'current'"
          type="button"
          class="flex items-center justify-between gap-4 rounded-3xl bg-paper px-5 py-4 text-left text-ink transition-transform hover:-translate-y-0.5"
          @click="chooseSeason(lastFinished.id)"
        >
          <span class="flex items-center gap-3">
            <span class="text-3xl" aria-hidden="true">🏆</span>
            <span>
              <span class="block font-semibold">Bilan · {{ lastFinished.name }}</span>
              <span class="block text-sm opacity-60"
                >Podium final, trophées et ton bilan perso.</span
              >
            </span>
          </span>
          <span class="shrink-0 font-semibold">Voir →</span>
        </button>

        <!-- Visiteur / compte pas encore rattaché -->
        <div
          v-if="!auth.user && season.status === 'current'"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface p-5"
        >
          <p class="text-sm text-muted">
            Pas besoin de compte pour saisir un match. Connecte-toi avec ton compte Microsoft pour
            confirmer ceux où tu as joué.
          </p>
          <RouterLink :to="{ name: 'login' }" class="btn-primary">Se connecter</RouterLink>
        </div>
        <div
          v-else-if="auth.user && !auth.user.player && !auth.isAdmin"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-primary p-5 text-primary-text"
        >
          <p class="font-semibold">
            Ton compte n'est rattaché à aucun joueur : demande à un admin de le faire.
          </p>
        </div>

        <p v-if="actionError" class="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {{ actionError }}
        </p>

        <!-- À confirmer par moi -->
        <section v-if="toAnswer.length" class="flex flex-col gap-3">
          <h2 class="section-title">À confirmer</h2>
          <div class="card flex flex-col divide-y divide-line ring-2 ring-primary">
            <LeagueGameRow
              v-for="g in toAnswer"
              :key="g.id"
              :season="season"
              :game="g"
              :highlight="me"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p v-if="g.anonymous" class="text-xs text-muted">
                  Saisi sans compte · ne compte qu’une fois confirmé par un des 4 joueurs
                </p>
                <p v-else class="text-xs text-muted">
                  Saisi par {{ g.created_by_name }} · validé automatiquement dans {{ hoursLeft(g) }}
                </p>
                <div class="flex gap-2">
                  <button
                    type="button"
                    class="btn-danger py-1 text-xs"
                    :disabled="busyId === g.id"
                    @click="act(g, 'dispute')"
                  >
                    Contester
                  </button>
                  <button
                    type="button"
                    class="btn-primary py-1 text-xs"
                    :disabled="busyId === g.id"
                    @click="act(g, 'confirm')"
                  >
                    Confirmer
                  </button>
                </div>
              </div>
            </LeagueGameRow>
          </div>
        </section>

        <!-- Onglets -->
        <nav class="flex gap-1.5 overflow-x-auto rounded-full bg-surface p-1.5 sm:w-fit">
          <button
            v-for="t in tabs"
            :key="t.key"
            type="button"
            class="pill flex-1 sm:flex-none sm:px-6"
            :class="tab === t.key && 'pill-active'"
            :title="'title' in t ? t.title : undefined"
            :aria-label="'title' in t ? t.title : undefined"
            @click="setTab(t.key)"
          >
            {{ t.label }}
            <span
              v-if="t.key === 'matchs' && myPending.length"
              class="rounded-full bg-ink/20 px-1.5 text-xs tabular-nums"
              :title="`${myPending.length} en attente de l'adversaire`"
            >
              {{ myPending.length }}
            </span>
          </button>
        </nav>

        <!-- Classement -->
        <section v-if="tab === 'classement'" class="flex flex-col gap-4">
          <!-- Sélecteur de classement : onglets texte (≠ pilules de la navigation
               au-dessus) pour les 3 classements Elo, pastilles pour les autres. -->
          <div
            class="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line"
          >
            <div
              class="-mb-px flex gap-4 overflow-x-auto sm:gap-8"
              role="group"
              aria-label="Classements Elo"
            >
              <button
                v-for="k in MAIN_KINDS"
                :key="k.key"
                type="button"
                class="relative shrink-0 cursor-pointer pt-[0.15em] pb-3 font-display text-lg tracking-wide uppercase transition-colors sm:text-3xl"
                :class="kind === k.key ? 'text-text' : 'text-muted hover:text-text'"
                :title="k.title"
                :aria-pressed="kind === k.key"
                @click="kind = k.key"
              >
                {{ k.label }}
                <span
                  v-if="kind === k.key"
                  class="absolute inset-x-0 bottom-0 h-1 rounded-full bg-primary"
                  aria-hidden="true"
                />
              </button>
            </div>
            <div class="flex items-center gap-2 pb-3 text-sm text-muted">
              <span>Aussi :</span>
              <button
                v-for="k in OTHER_KINDS"
                :key="k.key"
                type="button"
                class="cursor-pointer rounded-full border px-3 py-1 transition-colors"
                :class="
                  kind === k.key
                    ? 'border-primary text-primary'
                    : 'border-line hover:border-muted hover:text-text'
                "
                :title="k.title"
                :aria-pressed="kind === k.key"
                @click="kind = k.key"
              >
                <span aria-hidden="true">{{ k.icon }}</span> {{ k.label }}
              </button>
            </div>
          </div>

          <template v-if="kind === 'duos'">
            <LeaguePodium v-if="duoPodium.length" :rows="duoPodium" :me="me" show-delta />
            <LeagueDuoTable :duos="duos" :me="me" />
          </template>
          <LeagueScorersTable v-else-if="kind === 'buteurs'" :season="season" :me="me" />
          <template v-else>
            <p v-if="rows.length === 0" class="card p-6 text-center text-sm text-muted">
              Aucun match validé pour l'instant : le classement démarre au premier match confirmé.
            </p>

            <LeaguePodium
              v-if="podiumSize"
              :rows="ranked.slice(0, podiumSize)"
              :me="me"
              :show-delta="kind === 'overall'"
            />

            <div v-if="tableRows.length" class="card -mx-4 overflow-x-auto sm:mx-0">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-line text-xs text-muted">
                    <th class="px-4 py-2.5 text-left">Joueur</th>
                    <th class="px-2 py-2.5 text-right">Elo</th>
                    <th class="px-2 py-2.5 text-right" title="Matchs joués">J</th>
                    <th class="px-2 py-2.5 text-right" title="Pourcentage de victoires">% V</th>
                    <th
                      v-if="kind === 'overall'"
                      class="px-2 py-2.5 pr-4 text-right"
                      title="Dernier gain"
                    >
                      Dern.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(r, i) in tableRows"
                    :key="r.player.id"
                    class="border-b border-line last:border-0 hover:bg-surface-alt"
                    :class="r.player.id === me && 'bg-primary/10'"
                  >
                    <td class="px-4 py-2.5">
                      <RouterLink
                        :to="{ name: 'player', params: { playerId: r.player.id } }"
                        class="flex items-center gap-2 font-medium"
                      >
                        <span class="w-5 text-xs text-muted tabular-nums">{{
                          i + podiumSize + 1
                        }}</span>
                        <span class="hover:underline">{{ r.player.name }}</span>
                        <span v-if="i + podiumSize === 0" aria-hidden="true">👑</span>
                      </RouterLink>
                    </td>
                    <td class="px-2 text-right font-semibold tabular-nums">{{ r.value }}</td>
                    <td class="px-2 text-right tabular-nums text-muted">{{ r.count }}</td>
                    <td class="px-2 text-right tabular-nums text-muted">
                      {{ percent(r.winsAt / r.count) }}
                    </td>
                    <td
                      v-if="kind === 'overall'"
                      class="px-2 pr-4 text-right tabular-nums"
                      :class="(r.last_delta ?? 0) >= 0 ? 'text-primary' : 'text-danger'"
                    >
                      {{ r.last_delta === null ? '' : signed(r.last_delta) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="placing.length" class="flex flex-col gap-2">
              <p class="text-sm text-muted">
                En placement (moins de {{ plural(minGames, 'match', 'matchs')
                }}{{ kind === 'overall' ? '' : ' à ce poste' }})
              </p>
              <div class="flex flex-wrap gap-2">
                <RouterLink
                  v-for="r in placing"
                  :key="r.player.id"
                  :to="{ name: 'player', params: { playerId: r.player.id } }"
                  class="rounded-full bg-surface-alt px-3 py-1 text-sm hover:text-primary"
                >
                  {{ r.player.name }}
                  <span class="text-muted tabular-nums"
                    >{{ r.value }} · {{ r.count }}/{{ minGames }}</span
                  >
                </RouterLink>
              </div>
            </div>
          </template>
        </section>

        <!-- Aide -->
        <LeagueHelp v-if="tab === 'aide'" :season="season" />

        <!-- Stats -->
        <LeagueStats v-if="tab === 'stats'" :season="season" :me="me" />
        <LeagueRecap
          v-if="tab === 'bilan'"
          :season="season"
          :me="me"
          :can-prepare-next="auth.isAdmin && isLatestSeason"
        />

        <!-- Matchs -->
        <template v-if="tab === 'matchs'">
          <!-- Mes saisies en attente -->
          <section v-if="myPending.length" class="flex flex-col gap-3">
            <h2 class="section-title">En attente de l'adversaire</h2>
            <div class="card flex flex-col divide-y divide-line">
              <LeagueGameRow
                v-for="g in myPending"
                :key="g.id"
                :season="season"
                :game="g"
                :highlight="me"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs text-muted">
                    Compte automatiquement dans {{ hoursLeft(g) }} sans réponse.
                  </p>
                  <button
                    type="button"
                    class="btn-ghost py-1 text-xs"
                    :disabled="busyId === g.id"
                    @click="act(g, 'delete')"
                  >
                    Supprimer
                  </button>
                </div>
              </LeagueGameRow>
            </div>
          </section>

          <section class="flex flex-col gap-4">
            <h2 class="section-title">Tous les matchs</h2>
            <p v-if="!season.games.length" class="card p-6 text-center text-sm text-muted">
              Aucun match dans cette saison pour l'instant.
            </p>
            <div v-else class="card flex flex-col divide-y divide-line">
              <LeagueGameRow
                v-for="g in games"
                :key="g.id"
                :season="season"
                :game="g"
                :highlight="me"
              />
            </div>
            <button
              v-if="season.games.length > shownGames"
              type="button"
              class="btn-ghost self-center"
              @click="shownGames += PAGE"
            >
              Voir plus ({{ season.games.length - shownGames }} restants)
            </button>
          </section>
        </template>
      </template>
    </template>
  </main>
</template>
