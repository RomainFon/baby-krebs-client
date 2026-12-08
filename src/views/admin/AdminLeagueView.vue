<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  createSeason,
  deleteLeagueGame,
  deleteSeason,
  fetchSeason,
  updateLeagueGame,
  updateSeason,
} from '@/api/league'
import type { LeagueGamePayload, SeasonPayload } from '@/api/league'
import { useLeagueStore } from '@/stores/league'
import { extractErrorMessage } from '@/lib/apiError'
import { plural } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import { SEASON_STATUS_LABELS } from '@/lib/league'
import type { LeagueGame, LeagueGameStatus, Season, SeasonDetail } from '@/types'
import AdminTabs from '@/components/admin/AdminTabs.vue'
import LeagueGameRow from '@/components/LeagueGameRow.vue'
import AppModal from '@/components/ui/AppModal.vue'
import PageTitle from '@/components/ui/PageTitle.vue'

const league = useLeagueStore()
const isLoading = ref(true)
const error = ref<string | null>(null)
const selectedId = ref<number | null>(null)
const detail = ref<SeasonDetail | null>(null)

const route = useRoute()
const router = useRouter()

onMounted(async () => {
  try {
    await league.loadSeasons()
    selectedId.value = league.defaultSeasonId()
    // Depuis le bilan d'une saison (?suite=id) : création de la suivante
    // pré-remplie (lendemain de la fin, même durée, même score cible).
    const previous = league.seasons.find((s) => s.id === Number(route.query.suite))
    if (previous) {
      openNext(previous)
      router.replace({ query: {} })
    }
  } finally {
    isLoading.value = false
  }
})

const DAY = 86_400_000
const toDay = (date: string) => Date.parse(`${date}T12:00:00Z`)
const fromDay = (time: number) => new Date(time).toISOString().slice(0, 10)

function openNext(previous: Season) {
  const start = toDay(previous.ends_on) + DAY
  const length = toDay(previous.ends_on) - toDay(previous.starts_on)
  // « Saison 2 » → « Saison 3 » ; sinon nom à saisir.
  const numbered = previous.name.match(/^(.*?)(\d+)$/)
  openCreate()
  form.value = {
    name: numbered ? `${numbered[1]}${Number(numbered[2]) + 1}` : '',
    starts_on: fromDay(start),
    ends_on: fromDay(start + length),
    target_score: previous.target_score,
  }
}

watch(selectedId, async (id) => {
  detail.value = id ? await fetchSeason(id) : null
})

function apply(d: SeasonDetail) {
  detail.value = d
  league.replace(d)
}

// ---- Saisons (création / modification)
const modalOpen = ref(false)
const editingId = ref<number | null>(null)
const form = ref<SeasonPayload>({ name: '', starts_on: '', ends_on: '', target_score: 10 })
const formError = ref<string | null>(null)

function openCreate() {
  editingId.value = null
  form.value = { name: '', starts_on: '', ends_on: '', target_score: 10 }
  formError.value = null
  modalOpen.value = true
}

function openEdit(d: SeasonDetail) {
  editingId.value = d.id
  form.value = {
    name: d.name,
    starts_on: d.starts_on,
    ends_on: d.ends_on,
    target_score: d.target_score,
  }
  formError.value = null
  modalOpen.value = true
}

async function saveSeason() {
  formError.value = null
  try {
    const saved = editingId.value
      ? await updateSeason(editingId.value, form.value)
      : await createSeason(form.value)
    apply(saved)
    selectedId.value = saved.id
    modalOpen.value = false
  } catch (e) {
    formError.value = extractErrorMessage(e, 'Enregistrement impossible.')
  }
}

async function removeSeason(d: SeasonDetail) {
  if (
    !confirm(
      `Supprimer la saison « ${d.name} » et ses ${plural(d.games_count, 'match', 'matchs')} ? C'est définitif.`,
    )
  )
    return
  error.value = null
  try {
    await deleteSeason(d.id)
    await league.loadSeasons()
    selectedId.value = league.defaultSeasonId()
  } catch (e) {
    error.value = extractErrorMessage(e, 'Suppression impossible.')
  }
}

// ---- Matchs : litiges d'abord, puis en attente, puis le reste.
const games = computed(() => {
  const order = (g: LeagueGame) =>
    g.status === 'disputed' ? 0 : g.status === 'pending' && !g.counted ? 1 : 2
  return [...(detail.value?.games ?? [])].sort((x, y) => order(x) - order(y))
})

async function setStatus(game: LeagueGame, status: LeagueGameStatus) {
  error.value = null
  try {
    const payload: LeagueGamePayload = {
      played_on: game.played_on,
      a_keeper_id: game.a_keeper_id,
      a_attacker_id: game.a_attacker_id,
      b_keeper_id: game.b_keeper_id,
      b_attacker_id: game.b_attacker_id,
      score_a: game.score_a,
      score_b: game.score_b,
      a_keeper_goals: game.a_keeper_goals,
      a_attacker_goals: game.a_attacker_goals,
      b_keeper_goals: game.b_keeper_goals,
      b_attacker_goals: game.b_attacker_goals,
    }
    apply(await updateLeagueGame(game.id, { ...payload, status }))
  } catch (e) {
    error.value = extractErrorMessage(e, 'Modification impossible.')
  }
}

async function removeGame(game: LeagueGame) {
  if (!confirm('Supprimer ce match ?')) return
  error.value = null
  try {
    apply(await deleteLeagueGame(game.id))
  } catch (e) {
    error.value = extractErrorMessage(e, 'Suppression impossible.')
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <PageTitle kicker="Espace" title="Admin" />
      <button type="button" class="btn-primary" @click="openCreate">+ Nouvelle saison</button>
    </div>
    <AdminTabs />

    <p v-if="error" class="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{{ error }}</p>
    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <p v-else-if="league.seasons.length === 0" class="card p-6 text-center text-sm text-muted">
      Aucune saison : crée la première pour ouvrir la ligue.
    </p>

    <template v-else>
      <nav class="flex gap-2 overflow-x-auto">
        <button
          v-for="s in league.seasons"
          :key="s.id"
          type="button"
          class="pill"
          :class="s.id === selectedId && 'pill-active'"
          @click="selectedId = s.id"
        >
          {{ s.name }}
        </button>
      </nav>

      <template v-if="detail">
        <div class="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p class="font-semibold">
              {{ detail.name }} · {{ SEASON_STATUS_LABELS[detail.status] }}
            </p>
            <p class="text-sm text-muted">
              Du {{ formatDate(detail.starts_on) }} au {{ formatDate(detail.ends_on) }} · matchs en
              {{ detail.target_score }} · {{ plural(detail.games_count, 'match', 'matchs') }}
            </p>
          </div>
          <div class="flex gap-2">
            <RouterLink
              :to="{ name: 'league', query: { saison: detail.id } }"
              class="btn-ghost py-1 text-xs"
              >Voir</RouterLink
            >
            <button type="button" class="btn-ghost py-1 text-xs" @click="openEdit(detail)">
              Modifier
            </button>
            <button type="button" class="btn-danger py-1 text-xs" @click="removeSeason(detail)">
              Supprimer
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-3">
          <h2 class="section-title">Matchs</h2>
          <RouterLink
            v-if="detail.status === 'current'"
            :to="{ name: 'league-entry' }"
            class="btn-ghost py-1 text-xs"
          >
            + Saisir un match
          </RouterLink>
        </div>
        <p v-if="games.length === 0" class="text-sm text-muted">Aucun match dans cette saison.</p>
        <div v-else class="card flex flex-col divide-y divide-line">
          <LeagueGameRow v-for="g in games" :key="g.id" :season="detail" :game="g">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-muted">
                {{ g.anonymous ? 'Saisi sans compte' : `Saisi par ${g.created_by_name ?? '?'}` }}
              </p>
              <div class="flex gap-2">
                <button
                  v-if="g.status !== 'confirmed'"
                  type="button"
                  class="btn-primary py-1 text-xs"
                  @click="setStatus(g, 'confirmed')"
                >
                  Valider
                </button>
                <button
                  v-if="g.status !== 'disputed'"
                  type="button"
                  class="btn-ghost py-1 text-xs"
                  @click="setStatus(g, 'disputed')"
                >
                  Annuler (litige)
                </button>
                <button type="button" class="btn-danger py-1 text-xs" @click="removeGame(g)">
                  Supprimer
                </button>
              </div>
            </div>
          </LeagueGameRow>
        </div>
      </template>
    </template>

    <AppModal
      :open="modalOpen"
      :title="editingId ? 'Modifier la saison' : 'Nouvelle saison'"
      @close="modalOpen = false"
    >
      <form class="flex flex-col gap-4" @submit.prevent="saveSeason">
        <label class="block text-sm">
          <span class="mb-1 block text-muted">Nom</span>
          <input
            v-model="form.name"
            required
            maxlength="100"
            placeholder="Saison d'hiver"
            class="field"
          />
        </label>
        <div class="grid grid-cols-2 gap-3">
          <label class="block text-sm">
            <span class="mb-1 block text-muted">Début</span>
            <input v-model="form.starts_on" type="date" required class="field" />
          </label>
          <label class="block text-sm">
            <span class="mb-1 block text-muted">Fin</span>
            <input
              v-model="form.ends_on"
              type="date"
              required
              :min="form.starts_on"
              class="field"
            />
          </label>
        </div>
        <label class="block text-sm">
          <span class="mb-1 block text-muted">Points pour gagner un match</span>
          <input
            v-model.number="form.target_score"
            type="number"
            min="2"
            max="99"
            required
            class="field"
          />
        </label>
        <p class="text-xs text-muted">
          Chaque saison repart de zéro : tout le monde recommence à 1000.
        </p>
        <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
        <button type="submit" class="btn-primary w-full py-3">Enregistrer</button>
      </form>
    </AppModal>
  </main>
</template>
