<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchAvailablePlayers } from '@/api/league'
import { useAuthStore } from '@/stores/auth'
import { extractErrorMessage } from '@/lib/apiError'
import type { PlayerRef } from '@/types'
import PageTitle from '@/components/ui/PageTitle.vue'

// « Je suis… » : premier passage d'un compte SSO pas encore rattaché à un
// joueur. Une seule fois : ensuite seul un admin peut changer le lien.
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const players = ref<PlayerRef[]>([])
const isLoading = ref(true)
const choice = ref<number | 'new' | null>(null)
const newName = ref(auth.user?.name ?? '')
const error = ref<string | null>(null)
const isSubmitting = ref(false)

function next() {
  const suite = typeof route.query.suite === 'string' ? route.query.suite : null
  router.replace(suite ?? { name: 'league' })
}

onMounted(async () => {
  if (auth.user?.player) return next()
  try {
    players.value = await fetchAvailablePlayers()
  } finally {
    isLoading.value = false
  }
})

async function submit() {
  if (choice.value === null) return
  error.value = null
  isSubmitting.value = true
  try {
    await auth.claimPlayer(
      choice.value === 'new' ? { name: newName.value } : { player_id: choice.value },
    )
    next()
  } catch (e) {
    error.value = extractErrorMessage(e, 'Impossible de rattacher ton compte.')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-6">
    <PageTitle :kicker="`Bienvenue ${auth.user?.name ?? ''}`" title="Je suis…" />
    <p class="text-sm text-muted">
      Choisis ton joueur pour saisir tes matchs de ligue et voir ta progression. Tu ne le choisis
      qu'une fois (un admin peut corriger en cas d'erreur).
    </p>

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <form v-else class="card flex flex-col gap-4 p-6" @submit.prevent="submit">
      <label class="block text-sm">
        <span class="mb-1 block text-muted">Ton joueur</span>
        <select v-model="choice" required class="field">
          <option :value="null" disabled>Choisir…</option>
          <option v-for="p in players" :key="p.id" :value="p.id">{{ p.name }}</option>
          <option value="new">Je ne suis pas dans la liste</option>
        </select>
      </label>
      <label v-if="choice === 'new'" class="block text-sm">
        <span class="mb-1 block text-muted">Ton nom de joueur</span>
        <input v-model="newName" required maxlength="50" class="field" />
      </label>
      <p v-if="error" class="text-sm text-danger">{{ error }}</p>
      <button
        type="submit"
        class="btn-primary w-full py-3"
        :disabled="isSubmitting || choice === null"
      >
        {{ isSubmitting ? 'Enregistrement…' : 'C’est moi' }}
      </button>
    </form>
  </main>
</template>
