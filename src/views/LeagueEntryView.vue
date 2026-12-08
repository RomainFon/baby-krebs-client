<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { createLeagueGame } from '@/api/league'
import { fetchPlayers } from '@/api/tournaments'
import { useAuthStore } from '@/stores/auth'
import { useLeagueStore } from '@/stores/league'
import { extractErrorMessage } from '@/lib/apiError'
import { sortByName } from '@/lib/players'
import { previewDeltas } from '@/lib/league'
import { loadLiveMatch, startLiveMatch } from '@/lib/liveMatch'
import type { PlayerRef, Slot } from '@/types'
import PageTitle from '@/components/ui/PageTitle.vue'

const auth = useAuthStore()
const league = useLeagueStore()
const router = useRouter()

const players = ref<PlayerRef[]>([])
const isLoading = ref(true)
const isSubmitting = ref(false)
const error = ref<string | null>(null)

function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const playedOn = ref(localDay())
// Ton équipe = côté A (toi en gardien par défaut, bouton pour échanger).
const picks = ref<Record<`${Slot}_${'keeper' | 'attacker'}`, number | null>>({
  a_keeper: auth.user?.player?.id ?? null,
  a_attacker: null,
  b_keeper: null,
  b_attacker: null,
})
const scoreA = ref<number | ''>('')
const scoreB = ref<number | ''>('')
// Buteurs, facultatifs par côté : null = pas saisi. Gardien + attaquant
// = points du côté, donc régler l'un règle l'autre.
const goals = ref<Record<`${Slot}_${'keeper' | 'attacker'}_goals`, number | null>>({
  a_keeper_goals: null,
  a_attacker_goals: null,
  b_keeper_goals: null,
  b_attacker_goals: null,
})

onMounted(async () => {
  try {
    const [list] = await Promise.all([fetchPlayers(), league.loadSeasons()])
    players.value = sortByName(list.map(({ id, name }) => ({ id, name })))
    const id = league.seasons.find((s) => s.status === 'current')?.id
    if (id && league.current?.id !== id) await league.load(id)
  } finally {
    isLoading.value = false
  }
})

const season = computed(() => (league.current?.status === 'current' ? league.current : null))
const target = computed(() => season.value?.target_score ?? 10)

const POSTS = [
  { key: 'keeper', label: 'Gardien', icon: '🧤' },
  { key: 'attacker', label: 'Attaquant', icon: '⚡' },
] as const

const SIDES = computed(() => [
  { slot: 'a' as const, title: auth.user?.player ? 'Ton équipe' : 'Équipe A' },
  { slot: 'b' as const, title: 'Adversaires' },
])

// Un joueur ne peut être choisi qu'une fois.
function options(field: keyof typeof picks.value): PlayerRef[] {
  const taken = Object.entries(picks.value)
    .filter(([k, v]) => k !== field && v !== null)
    .map(([, v]) => v)
  return players.value.filter((p) => !taken.includes(p.id))
}

function swap(slot: Slot) {
  const p = picks.value
  ;[p[`${slot}_keeper`], p[`${slot}_attacker`]] = [p[`${slot}_attacker`], p[`${slot}_keeper`]]
}

function setScore(slot: Slot, value: number) {
  if (slot === 'a') scoreA.value = value
  else scoreB.value = value
}

function points(slot: Slot): number | null {
  const v = slot === 'a' ? scoreA.value : scoreB.value
  return v === '' ? null : v
}

function setGoals(slot: Slot, post: 'keeper' | 'attacker', value: number) {
  const total = points(slot)
  if (total === null) return
  const other = post === 'keeper' ? 'attacker' : 'keeper'
  const v = Math.max(0, Math.min(total, value))
  goals.value[`${slot}_${post}_goals`] = v
  goals.value[`${slot}_${other}_goals`] = total - v
}

function clearGoals(slot: Slot) {
  goals.value[`${slot}_keeper_goals`] = null
  goals.value[`${slot}_attacker_goals`] = null
}

// Le score change : on garde les buts du gardien et on recale l'attaquant.
watch([scoreA, scoreB], () => {
  for (const slot of ['a', 'b'] as const) {
    const keeper = goals.value[`${slot}_keeper_goals`]
    if (keeper !== null) setGoals(slot, 'keeper', keeper)
  }
})

const complete = computed(() => Object.values(picks.value).every((v) => v !== null))

const scoreError = computed(() => {
  if (scoreA.value === '' || scoreB.value === '') return null
  const [a, b, t] = [scoreA.value, scoreB.value, target.value]
  return (a === t && b < t) || (b === t && a < t)
    ? null
    : `Une équipe doit avoir exactement ${t}, l'autre moins.`
})

const preview = computed(() => {
  if (
    !season.value ||
    !complete.value ||
    scoreA.value === '' ||
    scoreB.value === '' ||
    scoreError.value
  )
    return null
  const p = picks.value
  return previewDeltas(
    season.value,
    { keeper: p.a_keeper!, attacker: p.a_attacker! },
    { keeper: p.b_keeper!, attacker: p.b_attacker! },
    scoreA.value,
    scoreB.value,
  )
})

function elo(id: number): number {
  return (
    season.value?.ranking.find((r) => r.player.id === id)?.elo ?? season.value?.rules.start ?? 1000
  )
}

// Saisie publique : sans compte, ou par un compte qui n'est pas dans le match,
// le match est anonyme et ne compte qu'une fois confirmé par un des 4 joueurs
// (jamais validé tout seul au bout de 48 h).
const isAnonymous = computed(
  () => !auth.isAdmin && !Object.values(picks.value).includes(auth.user?.player?.id ?? -1),
)

// Match pas encore joué : on le lance en direct (buts comptés au fil de l'eau).
const liveInProgress = loadLiveMatch()
const canGoLive = computed(() => complete.value && scoreA.value === '' && scoreB.value === '')
function goLive() {
  if (!season.value || !canGoLive.value) return
  if (liveInProgress && !confirm('Un match en direct est déjà en cours : le remplacer ?')) return
  const p = picks.value
  startLiveMatch(
    season.value.id,
    target.value,
    {
      a_keeper: p.a_keeper!,
      a_attacker: p.a_attacker!,
      b_keeper: p.b_keeper!,
      b_attacker: p.b_attacker!,
    },
    players.value,
  )
  router.push({ name: 'league-live' })
}

async function submit() {
  if (!season.value || !complete.value || scoreA.value === '' || scoreB.value === '') return
  error.value = null
  isSubmitting.value = true
  try {
    const p = picks.value
    league.replace(
      await createLeagueGame(season.value.id, {
        played_on: playedOn.value,
        a_keeper_id: p.a_keeper!,
        a_attacker_id: p.a_attacker!,
        b_keeper_id: p.b_keeper!,
        b_attacker_id: p.b_attacker!,
        score_a: scoreA.value,
        score_b: scoreB.value,
        ...goals.value,
      }),
    )
    router.push({ name: 'league' })
  } catch (e) {
    error.value = extractErrorMessage(e, 'Enregistrement impossible.')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
    <PageTitle kicker="Ligue" title="Saisir un match" />

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <div v-else-if="!season" class="card p-8 text-center">
      <p class="font-semibold">Aucune saison en cours.</p>
      <RouterLink :to="{ name: 'league' }" class="btn-ghost mt-4">Retour à la ligue</RouterLink>
    </div>

    <RouterLink
      v-if="!isLoading && liveInProgress"
      :to="{ name: 'league-live' }"
      class="flex items-center justify-between gap-3 rounded-3xl bg-primary px-5 py-3 font-semibold text-primary-text"
    >
      <span>⏱ Un match en direct est en cours</span>
      <span>Reprendre →</span>
    </RouterLink>

    <form v-if="!isLoading && season" class="flex flex-col gap-5" @submit.prevent="submit">
      <label class="block text-sm sm:w-56">
        <span class="mb-1 block text-muted">Date du match</span>
        <input
          v-model="playedOn"
          type="date"
          required
          :min="season.starts_on"
          :max="localDay() < season.ends_on ? localDay() : season.ends_on"
          class="field"
        />
      </label>

      <div class="grid gap-4 sm:grid-cols-2">
        <fieldset v-for="side in SIDES" :key="side.slot" class="card flex flex-col gap-3 p-5">
          <div class="flex items-center justify-between">
            <legend class="section-title">{{ side.title }}</legend>
            <button
              type="button"
              class="btn-ghost py-1 text-xs"
              title="Échanger les postes"
              @click="swap(side.slot)"
            >
              ⇅ Postes
            </button>
          </div>
          <label v-for="post in POSTS" :key="post.key" class="block text-sm">
            <span class="mb-1 block text-muted">{{ post.icon }} {{ post.label }}</span>
            <select v-model="picks[`${side.slot}_${post.key}`]" required class="field">
              <option :value="null" disabled>Choisir…</option>
              <option v-for="p in options(`${side.slot}_${post.key}`)" :key="p.id" :value="p.id">
                {{ p.name }} · {{ elo(p.id) }}
              </option>
            </select>
          </label>
          <label class="block text-sm">
            <span class="mb-1 block text-muted">Score</span>
            <div class="flex gap-2">
              <input
                :value="side.slot === 'a' ? scoreA : scoreB"
                type="number"
                inputmode="numeric"
                min="0"
                :max="target"
                required
                class="field text-center text-lg font-semibold"
                @input="setScore(side.slot, Number(($event.target as HTMLInputElement).value))"
              />
              <button type="button" class="btn-ghost shrink-0" @click="setScore(side.slot, target)">
                {{ target }}
              </button>
            </div>
          </label>

          <!-- Buteurs (facultatif) : une fois les joueurs et le score connus. -->
          <div
            v-if="
              points(side.slot) !== null &&
              !scoreError &&
              picks[`${side.slot}_keeper`] &&
              picks[`${side.slot}_attacker`]
            "
            class="flex flex-col gap-2 border-t border-line pt-3"
          >
            <div class="flex items-center justify-between text-sm">
              <span class="text-muted">⚽ Buteurs <span class="text-xs">(facultatif)</span></span>
              <button
                v-if="goals[`${side.slot}_keeper_goals`] !== null"
                type="button"
                class="cursor-pointer text-xs text-muted hover:text-text"
                @click="clearGoals(side.slot)"
              >
                Effacer
              </button>
            </div>
            <div
              v-for="post in POSTS"
              :key="post.key"
              class="flex items-center justify-between gap-2 text-sm"
            >
              <span class="truncate">
                {{ post.icon }}
                {{ players.find((p) => p.id === picks[`${side.slot}_${post.key}`])?.name }}
              </span>
              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="btn-ghost h-8 w-8 p-0"
                  :aria-label="`Un but de moins pour le ${post.label.toLowerCase()}`"
                  @click="
                    setGoals(
                      side.slot,
                      post.key,
                      (goals[`${side.slot}_${post.key}_goals`] ?? 1) - 1,
                    )
                  "
                >
                  −
                </button>
                <span class="w-7 text-center font-semibold tabular-nums">
                  {{ goals[`${side.slot}_${post.key}_goals`] ?? '–' }}
                </span>
                <button
                  type="button"
                  class="btn-ghost h-8 w-8 p-0"
                  :aria-label="`Un but de plus pour le ${post.label.toLowerCase()}`"
                  @click="
                    setGoals(
                      side.slot,
                      post.key,
                      (goals[`${side.slot}_${post.key}_goals`] ?? 0) + 1,
                    )
                  "
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </fieldset>
      </div>

      <!-- Le match n'a pas encore eu lieu : saisie en direct. -->
      <div
        v-if="canGoLive"
        class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-paper px-5 py-4 text-ink"
      >
        <p>
          <span class="block font-semibold">Le match va commencer ?</span>
          <span class="block text-sm opacity-60"
            >Compte les buts en direct : le score et les buteurs se remplissent tout seuls.</span
          >
        </p>
        <button type="button" class="btn bg-ink text-paper" @click="goLive">
          ⏱ Lancer en direct
        </button>
      </div>

      <p v-if="scoreError" class="text-sm text-danger">{{ scoreError }}</p>

      <div v-if="preview" class="card flex flex-col gap-2 p-5">
        <p class="text-sm text-muted">Elo en jeu</p>
        <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <span v-for="[id, d] in preview" :key="id" class="flex justify-between gap-2">
            <span class="truncate">{{ players.find((p) => p.id === id)?.name }}</span>
            <span
              class="font-semibold tabular-nums"
              :class="d >= 0 ? 'text-primary' : 'text-danger'"
            >
              {{ d > 0 ? `+${d}` : d }}
            </span>
          </span>
        </div>
        <p v-if="isAnonymous" class="text-xs text-muted">
          {{ auth.user ? 'Tu n’es pas dans ce match : saisie' : 'Saisie sans compte' }} : il ne
          comptera qu’une fois confirmé par un des 4 joueurs (pas de validation automatique).
        </p>
        <p v-else-if="!auth.isAdmin" class="text-xs text-muted">
          Compte une fois confirmé par un adversaire (ou au bout de
          {{ season.rules.auto_confirm_hours }} h).
        </p>
      </div>

      <p v-if="error" class="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2">
        <RouterLink :to="{ name: 'league' }" class="btn-ghost">Annuler</RouterLink>
        <button
          type="submit"
          class="btn-primary"
          :disabled="isSubmitting || !complete || !!scoreError || scoreA === '' || scoreB === ''"
        >
          {{ isSubmitting ? 'Envoi…' : 'Enregistrer le match' }}
        </button>
      </div>
    </form>
  </main>
</template>
