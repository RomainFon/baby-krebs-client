<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { confirmLeagueGame, deleteLeagueGame, disputeLeagueGame } from '@/api/league'
import { useAuthStore } from '@/stores/auth'
import { useLeagueStore } from '@/stores/league'
import { extractErrorMessage } from '@/lib/apiError'
import { percent, plural, signed } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import { SEASON_STATUS_LABELS, canAnswer, rankingFor, sideOf } from '@/lib/league'
import type { RankingKind } from '@/lib/league'
import type { LeagueGame } from '@/types'
import LeagueGameRow from '@/components/LeagueGameRow.vue'
import PageTitle from '@/components/ui/PageTitle.vue'

const auth = useAuthStore()
const league = useLeagueStore()
const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const actionError = ref<string | null>(null)
const busyId = ref<number | null>(null)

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
const me = computed(() => auth.user?.player?.id)

const KINDS: { key: RankingKind; label: string }[] = [
  { key: 'overall', label: 'Général' },
  { key: 'attacker', label: 'Attaquants' },
  { key: 'keeper', label: 'Défenseurs' },
]
const kind = ref<RankingKind>('overall')

const rows = computed(() => (season.value ? rankingFor(season.value, kind.value) : []))
const minGames = computed(() => season.value?.rules.min_games ?? 5)
const ranked = computed(() => rows.value.filter((r) => r.count >= minGames.value))
const placing = computed(() => rows.value.filter((r) => r.count < minGames.value))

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
const recent = computed(() => season.value?.games.slice(0, 30) ?? [])

const canEnter = computed(
  () => season.value?.status === 'current' && (auth.user?.player || auth.isAdmin),
)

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
  const h = Math.max(0, Math.ceil((Date.parse(game.auto_confirm_at) - Date.now()) / 3_600_000))
  return h > 1 ? `${h} h` : 'moins d’une heure'
}

function chooseSeason(id: number) {
  router.replace({ query: { ...route.query, saison: id } })
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <PageTitle kicker="Ligue" :title="season?.name ?? 'Classement'" />
      <RouterLink v-if="canEnter" :to="{ name: 'league-entry' }" class="btn-primary">
        + Saisir un match
      </RouterLink>
    </div>

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <div v-else-if="league.seasons.length === 0" class="card p-8 text-center">
      <p class="font-semibold">Pas encore de saison de ligue.</p>
      <p class="mt-1 text-sm text-muted">Un admin doit en créer une pour lancer le classement.</p>
      <RouterLink v-if="auth.isAdmin" :to="{ name: 'admin-league' }" class="btn-primary mt-4">
        Créer une saison
      </RouterLink>
    </div>

    <template v-else>
      <nav v-if="league.seasons.length > 1" class="flex gap-2 overflow-x-auto">
        <button
          v-for="s in league.seasons"
          :key="s.id"
          type="button"
          class="pill"
          :class="s.id === seasonId && 'pill-active'"
          @click="chooseSeason(s.id)"
        >
          {{ s.name }}
        </button>
      </nav>

      <p v-if="league.error" class="text-sm text-danger">{{ league.error }}</p>
      <p v-else-if="!season" class="text-sm text-muted">Chargement…</p>

      <template v-else>
        <p class="-mt-4 text-sm text-muted">
          {{ SEASON_STATUS_LABELS[season.status] }} · du {{ formatDate(season.starts_on) }} au
          {{ formatDate(season.ends_on) }} · {{ plural(season.games_count, 'match', 'matchs') }}
        </p>

        <!-- Visiteur / compte pas encore rattaché -->
        <div
          v-if="!auth.user && season.status === 'current'"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface p-5"
        >
          <p class="text-sm text-muted">
            Connecte-toi avec ton compte Microsoft pour saisir tes matchs.
          </p>
          <RouterLink :to="{ name: 'login' }" class="btn-primary">Se connecter</RouterLink>
        </div>
        <div
          v-else-if="auth.user && !auth.user.player && !auth.isAdmin"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-primary p-5 text-primary-text"
        >
          <p class="font-semibold">Dernière étape : dis-nous quel joueur tu es.</p>
          <RouterLink :to="{ name: 'claim-player' }" class="btn bg-ink text-paper"
            >Je suis…</RouterLink
          >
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
                <p class="text-xs text-muted">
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

        <!-- Classement -->
        <section class="flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="section-title">Classement Elo</h2>
            <div class="flex gap-2">
              <button
                v-for="k in KINDS"
                :key="k.key"
                type="button"
                class="pill"
                :class="kind === k.key && 'pill-active'"
                @click="kind = k.key"
              >
                {{ k.label }}
              </button>
            </div>
          </div>

          <p v-if="rows.length === 0" class="card p-6 text-center text-sm text-muted">
            Aucun match validé pour l'instant : le classement démarre au premier match confirmé.
          </p>

          <div v-if="ranked.length" class="card -mx-4 overflow-x-auto sm:mx-0">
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
                  v-for="(r, i) in ranked"
                  :key="r.player.id"
                  class="border-b border-line last:border-0 hover:bg-surface-alt"
                  :class="r.player.id === me && 'bg-primary/10'"
                >
                  <td class="px-4 py-2.5">
                    <RouterLink
                      :to="{ name: 'player', params: { playerId: r.player.id } }"
                      class="flex items-center gap-2 font-medium"
                    >
                      <span class="w-5 text-xs text-muted tabular-nums">{{ i + 1 }}</span>
                      <span class="hover:underline">{{ r.player.name }}</span>
                      <span v-if="i === 0" aria-hidden="true">👑</span>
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
        </section>

        <!-- Derniers matchs -->
        <section v-if="recent.length" class="flex flex-col gap-4">
          <h2 class="section-title">Derniers matchs</h2>
          <div class="card flex flex-col divide-y divide-line">
            <LeagueGameRow
              v-for="g in recent"
              :key="g.id"
              :season="season"
              :game="g"
              :highlight="me"
            />
          </div>
        </section>

        <details class="text-sm text-muted">
          <summary class="cursor-pointer hover:text-text">Comment marche l'Elo ?</summary>
          <ul class="mt-2 list-disc space-y-1 pl-5">
            <li>Tout le monde démarre la saison à {{ season.rules.start }}.</li>
            <li>
              La force d'une équipe est la moyenne de ses deux joueurs : battre plus fort que soi
              rapporte plus, perdre contre plus faible coûte plus.
            </li>
            <li>
              L'écart compte : une victoire d'un but vaut ×1, une fanny ×2 (K =
              {{ season.rules.k }}, {{ season.rules.provisional_k }} pendant les
              {{ season.rules.provisional_games }} premiers matchs).
            </li>
            <li>
              Un match saisi compte une fois confirmé par un adversaire, ou automatiquement au bout
              de
              {{ season.rules.auto_confirm_hours }} h sans contestation.
            </li>
            <li>
              Classement à partir de {{ plural(season.rules.min_games, 'match', 'matchs') }} ; les
              tournois ne comptent pas.
            </li>
            <li>Attaquants / Défenseurs : même calcul, avec un Elo séparé pour chaque poste.</li>
          </ul>
        </details>
      </template>
    </template>
  </main>
</template>
