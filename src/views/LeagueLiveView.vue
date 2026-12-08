<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { createLeagueGame } from '@/api/league'
import { useAuthStore } from '@/stores/auth'
import { useLeagueStore } from '@/stores/league'
import { extractErrorMessage } from '@/lib/apiError'
import { previewDeltas } from '@/lib/league'
import {
  clearLiveMatch,
  goalsOf,
  liveScore,
  liveWinner,
  loadLiveMatch,
  rematch,
  saveLiveMatch,
} from '@/lib/liveMatch'
import type { LiveMatch, Post } from '@/lib/liveMatch'
import type { Slot } from '@/types'

// Match en direct : un gros bouton par joueur, un tap = un but. Le match
// est gardé sur le téléphone (lib/liveMatch.ts) et envoyé à la fin.
const auth = useAuthStore()
const league = useLeagueStore()
const router = useRouter()

const match = ref<LiveMatch | null>(loadLiveMatch())
// Match envoyé : on garde l'affiche pour proposer la revanche.
const saved = ref<LiveMatch | null>(null)
const isSaving = ref(false)
const error = ref<string | null>(null)

onMounted(async () => {
  if (!match.value) {
    router.replace({ name: 'league-entry' })
    return
  }
  // Saison chargée pour l'aperçu « Elo en jeu » de fin de match.
  if (league.current?.id !== match.value.seasonId) await league.load(match.value.seasonId)
})

// Chrono depuis le coup d'envoi.
const now = ref(Date.now())
const timer = setInterval(() => (now.value = Date.now()), 1000)
onBeforeUnmount(() => clearInterval(timer))
const elapsed = computed(() => {
  if (!match.value) return ''
  const s = Math.max(0, Math.floor((now.value - Date.parse(match.value.startedAt)) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

const POSTS = [
  { key: 'keeper' as const, icon: '🧤' },
  { key: 'attacker' as const, icon: '⚡' },
]
const SIDES = [
  { slot: 'a' as const, cls: 'bg-primary text-primary-text' },
  { slot: 'b' as const, cls: 'bg-paper text-ink' },
]

const score = computed(() => (match.value ? liveScore(match.value) : { a: 0, b: 0 }))
const winner = computed(() => (match.value ? liveWinner(match.value) : null))

function name(id: number): string {
  return match.value?.names[id] ?? saved.value?.names[id] ?? '?'
}
function playerAt(slot: Slot, post: Post): number {
  return (match.value ?? saved.value)!.lineup[`${slot}_${post}`]
}
function team(slot: Slot): string {
  return `${name(playerAt(slot, 'keeper'))} & ${name(playerAt(slot, 'attacker'))}`
}

function goal(slot: Slot, post: Post) {
  if (!match.value || winner.value) return
  match.value.goals.push({ slot, post, at: new Date().toISOString() })
  saveLiveMatch(match.value)
  navigator.vibrate?.(30)
}

const lastGoal = computed(() => match.value?.goals.at(-1) ?? null)
function undo() {
  if (!match.value?.goals.length) return
  match.value.goals.pop()
  saveLiveMatch(match.value)
}

function abandon() {
  if (!confirm('Abandonner ce match ? Le score ne sera pas enregistré.')) return
  clearLiveMatch()
  router.push({ name: 'league' })
}

// Fin de match : Elo en jeu, comme sur la saisie classique.
const season = computed(() =>
  league.current?.id === match.value?.seasonId ? league.current : null,
)
const preview = computed(() => {
  const m = match.value
  if (!m || !winner.value || !season.value) return null
  return previewDeltas(
    season.value,
    { keeper: m.lineup.a_keeper, attacker: m.lineup.a_attacker },
    { keeper: m.lineup.b_keeper, attacker: m.lineup.b_attacker },
    score.value.a,
    score.value.b,
  )
})

function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Saisie publique : sans compte (ou hors du match), le match attend qu'un des
// 4 joueurs le confirme, sans validation automatique.
const savedAnonymous = computed(() => {
  const m = saved.value ?? match.value
  const ids = m ? Object.values(m.lineup) : []
  return !ids.includes(auth.user?.player?.id ?? -1)
})

async function save() {
  const m = match.value
  if (!m || !winner.value) return
  error.value = null
  isSaving.value = true
  try {
    league.replace(
      await createLeagueGame(m.seasonId, {
        played_on: localDay(new Date(m.startedAt)),
        a_keeper_id: m.lineup.a_keeper,
        a_attacker_id: m.lineup.a_attacker,
        b_keeper_id: m.lineup.b_keeper,
        b_attacker_id: m.lineup.b_attacker,
        score_a: score.value.a,
        score_b: score.value.b,
        a_keeper_goals: goalsOf(m, 'a', 'keeper'),
        a_attacker_goals: goalsOf(m, 'a', 'attacker'),
        b_keeper_goals: goalsOf(m, 'b', 'keeper'),
        b_attacker_goals: goalsOf(m, 'b', 'attacker'),
      }),
    )
    saved.value = m
    match.value = null
    clearLiveMatch()
  } catch (e) {
    error.value = extractErrorMessage(e, 'Enregistrement impossible.')
  } finally {
    isSaving.value = false
  }
}

function playAgain() {
  if (!saved.value) return
  match.value = rematch(saved.value)
  saved.value = null
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
    <!-- Match enregistré : revanche ou retour. -->
    <template v-if="saved">
      <div class="card flex flex-col items-center gap-3 p-8 text-center">
        <span class="text-5xl" aria-hidden="true">✅</span>
        <h1 class="display pt-[0.15em] text-4xl">Match enregistré</h1>
        <p class="text-muted">
          {{
            auth.isAdmin
              ? 'Saisi par un admin : il compte tout de suite.'
              : savedAnonymous
                ? 'Saisi sans compte : il comptera une fois confirmé par un des 4 joueurs.'
                : 'Il attend la confirmation d’un adversaire (ou compte tout seul au bout de 48 h).'
          }}
        </p>
      </div>
      <button type="button" class="btn-primary py-4 text-lg" @click="playAgain">🔁 Revanche</button>
      <p class="-mt-2 text-center text-sm text-muted">{{ team('a') }} contre {{ team('b') }}</p>
      <RouterLink :to="{ name: 'league' }" class="btn-ghost">Retour à la ligue</RouterLink>
    </template>

    <template v-else-if="match">
      <div class="flex items-center justify-between gap-3">
        <p class="flex items-center gap-2 text-sm text-muted">
          <span class="live-badge"
            ><span class="h-2 w-2 animate-pulse rounded-full bg-live" /> Live</span
          >
          <span class="tabular-nums">⏱ {{ elapsed }}</span> · premier à {{ match.target }}
        </p>
        <button type="button" class="btn-ghost py-1 text-xs" @click="abandon">Abandonner</button>
      </div>

      <!-- Tableau de score. -->
      <section class="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
        <div v-for="(side, i) in SIDES" :key="side.slot" :class="i === 1 && 'order-3'">
          <p class="display pt-[0.15em] text-7xl tabular-nums sm:text-8xl">
            {{ score[side.slot] }}
          </p>
          <p class="truncate text-sm text-muted">{{ team(side.slot) }}</p>
        </div>
        <span class="order-2 display text-4xl text-muted">–</span>
      </section>

      <!-- Un bouton par joueur : un tap = un but. -->
      <section v-if="!winner" class="grid grid-cols-2 gap-3">
        <div v-for="side in SIDES" :key="side.slot" class="flex flex-col gap-3">
          <button
            v-for="post in POSTS"
            :key="post.key"
            type="button"
            class="flex min-h-28 flex-col items-center justify-center gap-1 rounded-3xl px-3 py-4 transition-transform select-none active:scale-95"
            :class="side.cls"
            :aria-label="`But de ${name(playerAt(side.slot, post.key))}`"
            @click="goal(side.slot, post.key)"
          >
            <span class="text-2xl" aria-hidden="true">{{ post.icon }}</span>
            <span class="w-full truncate font-semibold">{{
              name(playerAt(side.slot, post.key))
            }}</span>
            <span class="text-sm tabular-nums opacity-60">
              {{ goalsOf(match, side.slot, post.key) }} ⚽
            </span>
          </button>
        </div>
      </section>

      <!-- Fin du match : on vérifie et on envoie. -->
      <section v-else class="card flex flex-col gap-4 p-5">
        <p class="text-center">
          <span class="text-3xl" aria-hidden="true">🏆</span><br />
          <span class="font-semibold">Victoire de {{ team(winner) }}</span>
        </p>
        <div v-if="preview" class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <span v-for="[id, d] in preview" :key="id" class="flex justify-between gap-2">
            <span class="truncate">{{ name(id) }}</span>
            <span
              class="font-semibold tabular-nums"
              :class="d >= 0 ? 'text-primary' : 'text-danger'"
              >{{ d > 0 ? `+${d}` : d }}</span
            >
          </span>
        </div>
        <p v-if="error" class="text-sm text-danger">{{ error }}</p>
        <button type="button" class="btn-primary py-3" :disabled="isSaving" @click="save">
          {{ isSaving ? 'Enregistrement…' : 'Enregistrer le match' }}
        </button>
      </section>

      <button v-if="lastGoal" type="button" class="btn-ghost" @click="undo">
        ↶ Annuler le dernier but ({{ name(playerAt(lastGoal.slot, lastGoal.post)) }})
      </button>
    </template>
  </main>
</template>
