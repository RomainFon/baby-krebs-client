<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchUsers, updateUser } from '@/api/league'
import { fetchPlayers } from '@/api/tournaments'
import { useAuthStore } from '@/stores/auth'
import { extractErrorMessage } from '@/lib/apiError'
import { sortByName } from '@/lib/players'
import type { PlayerRef, User } from '@/types'
import AdminTabs from '@/components/admin/AdminTabs.vue'
import PageTitle from '@/components/ui/PageTitle.vue'

// Comptes : créés au premier login Microsoft (joueurs) ; ici on corrige le
// joueur rattaché et on donne ou retire les droits admin.
const auth = useAuthStore()
const users = ref<User[]>([])
const players = ref<PlayerRef[]>([])
const isLoading = ref(true)
const error = ref<string | null>(null)
const search = ref('')

onMounted(async () => {
  try {
    const [u, p] = await Promise.all([fetchUsers(), fetchPlayers()])
    users.value = u
    players.value = sortByName(p.map(({ id, name }) => ({ id, name })))
  } finally {
    isLoading.value = false
  }
})

const rows = computed(() => {
  const q = search.value.trim().toLowerCase()
  return users.value.filter((u) =>
    `${u.name} ${u.email} ${u.player?.name ?? ''}`.toLowerCase().includes(q),
  )
})

// Un joueur ne peut être rattaché qu'à un seul compte.
function options(user: User): PlayerRef[] {
  const taken = new Set(users.value.filter((u) => u.id !== user.id).map((u) => u.player?.id))
  return players.value.filter((p) => !taken.has(p.id))
}

async function save(user: User, payload: { player_id?: number | null; is_admin?: boolean }) {
  error.value = null
  try {
    const updated = await updateUser(user.id, payload)
    users.value = users.value.map((u) => (u.id === updated.id ? updated : u))
  } catch (e) {
    error.value = extractErrorMessage(e, 'Modification impossible.')
  }
}

function toggleAdmin(user: User) {
  const action = user.is_admin
    ? `Retirer les droits admin à ${user.name} ?`
    : `Donner les droits admin à ${user.name} ? Il pourra tout modifier.`
  if (confirm(action)) save(user, { is_admin: !user.is_admin })
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
    <PageTitle kicker="Espace" title="Admin" />
    <AdminTabs />

    <input
      v-model="search"
      type="search"
      placeholder="Rechercher un compte…"
      class="field sm:w-64"
    />
    <p v-if="error" class="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{{ error }}</p>
    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>

    <ul v-else class="card flex flex-col divide-y divide-line">
      <li
        v-for="u in rows"
        :key="u.id"
        class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div class="min-w-0">
          <p class="truncate font-medium">
            {{ u.name }}
            <span
              v-if="u.is_admin"
              class="ml-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-text"
              >Admin</span
            >
          </p>
          <p class="truncate text-xs text-muted">{{ u.email }}</p>
        </div>
        <div class="flex items-center gap-2">
          <select
            :value="u.player?.id ?? ''"
            class="field w-44 py-1.5 text-sm"
            aria-label="Joueur rattaché"
            @change="
              save(u, { player_id: Number(($event.target as HTMLSelectElement).value) || null })
            "
          >
            <option value="">— Aucun joueur —</option>
            <option v-for="p in options(u)" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <button
            v-if="u.id !== auth.user?.id"
            type="button"
            class="btn-ghost py-1 text-xs"
            @click="toggleAdmin(u)"
          >
            {{ u.is_admin ? 'Retirer admin' : 'Passer admin' }}
          </button>
        </div>
      </li>
    </ul>
  </main>
</template>
