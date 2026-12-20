<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { deletePlayer, fetchPlayers } from '@/api/tournaments'
import { createUser, deleteUser, fetchUsers, updateUser } from '@/api/league'
import { useAuthStore } from '@/stores/auth'
import type { PlayerRef, PlayerWithStats, User } from '@/types'
import { sortByName } from '@/lib/players'
import { extractErrorMessage } from '@/lib/apiError'
import { formatLastSeen, plural } from '@/lib/format'
import AdminTabs from '@/components/admin/AdminTabs.vue'
import PlayerFormModal from '@/components/admin/PlayerFormModal.vue'
import PageTitle from '@/components/ui/PageTitle.vue'

// Joueurs et comptes sur un seul écran (retours du 2026-12-03) : chaque
// joueur a éventuellement un accès (compte = email Microsoft autorisé, liste
// blanche de la connexion). Les admins qui ne jouent pas sont listés à part.
const auth = useAuthStore()
const players = ref<PlayerWithStats[]>([])
const users = ref<User[]>([])
const isLoading = ref(true)
const search = ref('')
const error = ref<string | null>(null)

// Modale : création (player = null) ou renommage.
const modalOpen = ref(false)
const editing = ref<PlayerRef | null>(null)

async function load() {
  const [p, u] = await Promise.all([fetchPlayers(), fetchUsers()])
  players.value = p
  users.value = u
}

onMounted(async () => {
  try {
    await load()
  } finally {
    isLoading.value = false
  }
})

const accountOf = computed(
  () => new Map(users.value.filter((u) => u.player).map((u) => [u.player!.id, u])),
)
const adminsWithoutPlayer = computed(() => users.value.filter((u) => !u.player))

// Filtre : tous, avec accès, sans accès (pratique pour l'ouverture).
const FILTERS = [
  { key: 'all', label: 'Tous' },
  { key: 'with', label: 'Avec accès' },
  { key: 'without', label: 'Sans accès' },
] as const
const filter = ref<(typeof FILTERS)[number]['key']>('all')
const withoutAccess = computed(() => players.value.filter((p) => !accountOf.value.has(p.id)).length)

const rows = computed(() => {
  const q = search.value.trim().toLowerCase()
  return sortByName(
    players.value.filter((p) => {
      const account = accountOf.value.get(p.id)
      if (filter.value === 'with' && !account) return false
      if (filter.value === 'without' && account) return false
      return `${p.name} ${account?.email ?? ''}`.toLowerCase().includes(q)
    }),
  )
})

function openCreate() {
  editing.value = null
  modalOpen.value = true
}

function openRename(player: PlayerRef) {
  editing.value = player
  modalOpen.value = true
}

async function run(action: () => Promise<unknown>, fallback: string) {
  error.value = null
  try {
    await action()
    await load()
  } catch (e) {
    error.value = extractErrorMessage(e, fallback)
  }
}

function removePlayer(player: PlayerWithStats) {
  if (confirm(`Supprimer ${player.name} ?`))
    run(() => deletePlayer(player.id), 'Suppression impossible.')
}

// ---- Accès d'un joueur : email saisi sur sa ligne.
const grantingId = ref<number | null>(null)
const grantEmail = ref('')

function startGrant(player: PlayerRef) {
  grantingId.value = player.id
  grantEmail.value = ''
}

function grant(player: PlayerRef) {
  run(async () => {
    await createUser({ email: grantEmail.value, player_id: player.id })
    grantingId.value = null
  }, 'Création du compte impossible.')
}

function revoke(user: User) {
  if (confirm(`Retirer l'accès de ${user.email} ? Le joueur et ses matchs restent.`))
    run(() => deleteUser(user.id), 'Suppression impossible.')
}

function toggleAdmin(user: User) {
  const action = user.is_admin
    ? `Retirer les droits admin à ${user.email} ?`
    : `Donner les droits admin à ${user.email} ? Ce compte pourra tout modifier.`
  if (confirm(action))
    run(() => updateUser(user.id, { is_admin: !user.is_admin }), 'Modification impossible.')
}

// ---- Admin qui ne joue pas.
const adminEmail = ref('')
function addAdmin() {
  run(async () => {
    await createUser({ email: adminEmail.value, is_admin: true })
    adminEmail.value = ''
  }, 'Création du compte impossible.')
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <PageTitle kicker="Espace" title="Admin" />
      <button type="button" class="btn-primary" @click="openCreate">+ Nouveau joueur</button>
    </div>
    <AdminTabs />

    <p class="text-sm text-muted">
      Seuls les joueurs avec un <strong class="text-text">accès</strong> (leur email de
      l'entreprise) peuvent se connecter avec Microsoft pour saisir leurs matchs de ligue.
      <template v-if="withoutAccess">{{ plural(withoutAccess, 'joueur') }} sans accès.</template>
    </p>

    <div class="flex flex-wrap items-center gap-3">
      <input
        v-model="search"
        type="search"
        placeholder="Rechercher un joueur ou un email…"
        class="field sm:w-72"
      />
      <div class="flex gap-1.5">
        <button
          v-for="f in FILTERS"
          :key="f.key"
          type="button"
          class="pill"
          :class="filter === f.key && 'pill-active'"
          @click="filter = f.key"
        >
          {{ f.label }}
        </button>
      </div>
    </div>

    <p v-if="error" class="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
      {{ error }}
    </p>

    <p v-if="isLoading" class="text-sm text-muted">Chargement…</p>
    <p v-else-if="players.length === 0" class="card p-6 text-center text-sm text-muted">
      Aucun joueur pour l'instant : crée les premiers avant d'inscrire des équipes.
    </p>

    <ul v-else class="card flex flex-col divide-y divide-line">
      <li v-for="p in rows" :key="p.id" class="flex flex-col gap-2 px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <RouterLink
              :to="{ name: 'player', params: { playerId: p.id } }"
              class="truncate font-medium hover:underline"
            >
              {{ p.name }}
            </RouterLink>
            <span
              v-if="accountOf.get(p.id)?.is_admin"
              class="ml-1.5 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-text"
              >Admin</span
            >
            <p class="truncate text-xs text-muted">
              <template v-if="accountOf.get(p.id)">🔑 {{ accountOf.get(p.id)!.email }}</template>
              <template v-else>Pas d'accès</template>
              · {{ plural(p.stats.played, 'match', 'matchs') }}
            </p>
            <p v-if="accountOf.get(p.id)" class="text-xs text-muted">
              Dernière connexion : {{ formatLastSeen(accountOf.get(p.id)!.last_seen_at) }}
            </p>
          </div>
          <div class="flex shrink-0 flex-wrap gap-2">
            <button
              v-if="!accountOf.get(p.id) && grantingId !== p.id"
              type="button"
              class="btn-ghost py-1 text-xs"
              @click="startGrant(p)"
            >
              Donner l'accès
            </button>
            <template v-if="accountOf.get(p.id) && accountOf.get(p.id)!.id !== auth.user?.id">
              <button
                type="button"
                class="btn-ghost py-1 text-xs"
                @click="toggleAdmin(accountOf.get(p.id)!)"
              >
                {{ accountOf.get(p.id)!.is_admin ? 'Retirer admin' : 'Passer admin' }}
              </button>
              <button
                type="button"
                class="btn-ghost py-1 text-xs"
                @click="revoke(accountOf.get(p.id)!)"
              >
                Retirer l'accès
              </button>
            </template>
            <button type="button" class="btn-ghost py-1 text-xs" @click="openRename(p)">
              Renommer
            </button>
            <!-- Un joueur qui a joué garde son historique ; un joueur avec accès aussi. -->
            <button
              v-if="p.stats.played === 0 && p.stats.tournaments === 0 && !accountOf.get(p.id)"
              type="button"
              class="btn-danger py-1 text-xs"
              @click="removePlayer(p)"
            >
              Supprimer
            </button>
          </div>
        </div>
        <form
          v-if="grantingId === p.id"
          class="flex flex-wrap items-center gap-2"
          @submit.prevent="grant(p)"
        >
          <input
            v-model="grantEmail"
            type="email"
            required
            placeholder="prenom.nom@entreprise.fr"
            class="field flex-1 py-1.5 text-sm"
            :aria-label="`Email de ${p.name}`"
          />
          <button type="submit" class="btn-primary py-1.5 text-xs">Valider</button>
          <button type="button" class="btn-ghost py-1.5 text-xs" @click="grantingId = null">
            Annuler
          </button>
        </form>
      </li>
    </ul>

    <!-- Admins qui ne jouent pas (pas de joueur rattaché). -->
    <section v-if="!isLoading" class="flex flex-col gap-3">
      <h2 class="section-title">Admins sans joueur</h2>
      <ul v-if="adminsWithoutPlayer.length" class="card flex flex-col divide-y divide-line">
        <li
          v-for="u in adminsWithoutPlayer"
          :key="u.id"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <div class="min-w-0">
            <p class="truncate text-sm">🔑 {{ u.email }}</p>
            <p class="text-xs text-muted">
              Dernière connexion : {{ formatLastSeen(u.last_seen_at) }}
            </p>
          </div>
          <button
            v-if="u.id !== auth.user?.id"
            type="button"
            class="btn-ghost py-1 text-xs"
            @click="revoke(u)"
          >
            Retirer l'accès
          </button>
          <span v-else class="text-xs text-muted">C'est toi</span>
        </li>
      </ul>
      <form class="flex flex-wrap items-center gap-2" @submit.prevent="addAdmin">
        <input
          v-model="adminEmail"
          type="email"
          required
          placeholder="Email d'un admin qui ne joue pas"
          class="field flex-1 sm:max-w-xs"
        />
        <button type="submit" class="btn-ghost">+ Ajouter un admin</button>
      </form>
    </section>

    <PlayerFormModal :open="modalOpen" :player="editing" @close="modalOpen = false" @saved="load" />
  </main>
</template>
