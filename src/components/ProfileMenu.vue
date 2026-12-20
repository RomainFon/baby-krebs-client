<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { initialsOf } from '@/lib/format'
import AppIcon from '@/components/ui/AppIcon.vue'

// Pastille du compte connecté (initiales) : au clic, qui est connecté, sa
// fiche joueur et la déconnexion.
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const isOpen = ref(false)

const name = computed(() => auth.user?.player?.name ?? auth.user?.name ?? '')

function onPointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) isOpen.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !isOpen.value) return
  isOpen.value = false
  trigger.value?.focus()
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
})
watch(
  () => route.fullPath,
  () => (isOpen.value = false),
)

async function handleLogout() {
  isOpen.value = false
  await auth.logout()
  router.replace({ name: 'home' })
}
</script>

<template>
  <div v-if="auth.user" ref="root" class="relative shrink-0">
    <button
      ref="trigger"
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-text hover:bg-primary-hover"
      :title="`Connecté : ${name}`"
      :aria-label="`Mon compte : ${name}`"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      {{ initialsOf(name) }}
    </button>

    <div
      v-if="isOpen"
      class="absolute top-full right-0 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-3xl bg-surface p-4 shadow-2xl shadow-black/60 ring-1 ring-line"
    >
      <div class="min-w-0">
        <p class="text-xs text-muted">Connecté en tant que</p>
        <p class="flex items-center gap-1.5 font-semibold">
          <span class="truncate">{{ name }}</span>
          <span
            v-if="auth.isAdmin"
            class="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-text"
            >Admin</span
          >
        </p>
        <p class="text-sm break-all text-muted">{{ auth.user.email }}</p>
      </div>
      <RouterLink
        v-if="auth.user.player"
        :to="{ name: 'player', params: { playerId: auth.user.player.id } }"
        class="btn-ghost"
        @click="isOpen = false"
      >
        Ma fiche joueur
      </RouterLink>
      <button type="button" class="btn-ghost" @click="handleLogout">
        <AppIcon name="logout" class="h-4 w-4" />
        Se déconnecter
      </button>
    </div>
  </div>
</template>
