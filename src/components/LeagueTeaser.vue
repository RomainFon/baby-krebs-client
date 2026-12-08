<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { daysUntil } from '@/lib/league'
import { parseDay } from '@/lib/tournament'
import { plural } from '@/lib/format'
import type { Season } from '@/types'

// Écran d'attente de /ligue avant la toute première saison (demande du
// 2026-12-08) : donner envie, expliquer en 3 étapes, compte à rebours si une
// saison est déjà programmée.
const props = defineProps<{ next: Season | null }>()
const auth = useAuthStore()

const days = computed(() => (props.next ? daysUntil(props.next.starts_on) : null))
const kickoff = computed(() =>
  props.next
    ? parseDay(props.next.starts_on)?.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : null,
)

const FEATURES = [
  {
    emoji: '🤝',
    title: 'Avec qui tu veux',
    text: 'Pas d’équipe figée : chaque match, tu choisis ton coéquipier. Quand tu veux, autant que tu veux.',
  },
  {
    emoji: '📈',
    title: 'Un vrai classement Elo',
    text: 'Battre plus fort que soi rapporte gros, perdre contre plus faible coûte cher. Une fanny compte double.',
  },
  {
    emoji: '🧤',
    title: 'Attaque ou défense',
    text: 'Un classement par poste et un classement des duos : on saura enfin qui est le vrai mur.',
  },
  {
    emoji: '⏱',
    title: 'Saisie en direct',
    text: 'Un tap par but depuis le téléphone, buteurs compris. Le score est prêt au coup de sifflet.',
  },
  {
    emoji: '🏆',
    title: 'Le bilan de fin de saison',
    text: 'Podium, trophées, bête noire, victime préférée, match de la saison… et ton bilan perso.',
  },
  {
    emoji: '😈',
    title: 'Les fannys sont comptées',
    text: 'Chaque 10-0 reste dans l’histoire. Côté vainqueur ou côté dessous.',
  },
]

const STEPS = [
  { n: '1', title: 'Joue un match', text: '2 contre 2, au poste de ton choix.' },
  {
    n: '2',
    title: 'Saisis le score',
    text: 'Un joueur d’en face confirme (sinon ça compte tout seul au bout de 48 h).',
  },
  { n: '3', title: 'Grimpe au classement', text: 'Tout le monde part à 1000. À toi de jouer.' },
]
</script>

<template>
  <div class="flex flex-col gap-8">
    <!-- Coup d'envoi -->
    <section
      class="relative flex flex-col gap-6 overflow-hidden rounded-3xl bg-primary p-6 text-primary-text sm:p-10"
    >
      <span
        class="pointer-events-none absolute -right-8 -bottom-12 text-[11rem] leading-none opacity-15 select-none sm:text-[16rem]"
        aria-hidden="true"
        >⚽</span
      >
      <div class="relative flex flex-col gap-3">
        <p class="text-sm font-semibold tracking-wide uppercase opacity-70">
          {{ next ? next.name : 'Nouveau' }} · bientôt
        </p>
        <p class="display pt-[0.15em] text-5xl sm:text-7xl">
          Chaque match<br />compte.
        </p>
        <p class="max-w-xl text-lg font-medium">
          La ligue, c’est le baby de tous les jours qui devient une compétition : un classement qui
          bouge à chaque partie, toute la saison.
        </p>
      </div>

      <div v-if="next && days !== null" class="relative flex flex-wrap items-end gap-x-6 gap-y-2">
        <div class="flex items-baseline gap-2">
          <span class="display text-7xl leading-none tabular-nums sm:text-8xl">{{
            days === 0 ? 'J-0' : `J-${days}`
          }}</span>
        </div>
        <p class="pb-2 text-base font-semibold">
          {{ days === 0 ? 'C’est aujourd’hui !' : 'Coup d’envoi' }} {{ kickoff }}<br />
          <span class="font-normal opacity-70"
            >Premier à {{ plural(next.target_score, 'point') }}, chaque match.</span
          >
        </p>
      </div>
      <p v-else class="relative text-base font-semibold">
        Coup d’envoi très bientôt. Échauffe-toi.
      </p>

      <div class="relative flex flex-wrap gap-2">
        <RouterLink
          v-if="!auth.user"
          :to="{ name: 'login' }"
          class="btn bg-ink text-paper hover:bg-ink/85"
          >Se connecter pour être prêt</RouterLink
        >
        <span
          v-else-if="auth.user.player"
          class="inline-flex items-center gap-2 rounded-full bg-ink/10 px-4 py-2 text-sm font-semibold"
          >✓ Tu es inscrit, {{ auth.user.player.name }}. Plus qu’à jouer.</span
        >
        <RouterLink
          v-if="auth.isAdmin"
          :to="{ name: 'admin-league' }"
          class="btn bg-ink text-paper hover:bg-ink/85"
          >{{ next ? 'Gérer les saisons' : 'Créer la première saison' }}</RouterLink
        >
      </div>
    </section>

    <!-- Podium à prendre -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Le trône est libre</h2>
      <div class="card flex flex-col items-center gap-6 p-6 sm:p-8">
        <ol class="grid w-full max-w-md grid-cols-3 items-end gap-3" aria-label="Podium à prendre">
          <li
            v-for="step in [
              { place: 2, h: 'h-20', medal: '🥈' },
              { place: 1, h: 'h-28', medal: '👑' },
              { place: 3, h: 'h-14', medal: '🥉' },
            ]"
            :key="step.place"
            class="flex flex-col items-center gap-2"
          >
            <span
              class="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-muted/50 font-display text-xl text-muted"
              >?</span
            >
            <span class="text-xs text-muted tabular-nums">1000</span>
            <span
              class="flex w-full items-start justify-center rounded-t-2xl pt-2 text-xl"
              :class="[step.h, step.place === 1 ? 'bg-primary' : 'bg-surface-alt']"
              >{{ step.medal }}</span
            >
          </li>
        </ol>
        <p class="max-w-md text-center text-muted">
          Personne n’a encore de point d’avance. Le premier roi du baby, ce sera peut-être toi.
        </p>
      </div>
    </section>

    <!-- Ce qui t'attend -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Ce qui t’attend</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="f in FEATURES" :key="f.title" class="card flex flex-col gap-3 p-5">
          <span
            class="flex h-10 w-10 items-center justify-center rounded-full bg-surface-alt text-xl"
            aria-hidden="true"
            >{{ f.emoji }}</span
          >
          <p class="font-semibold">{{ f.title }}</p>
          <p class="text-sm text-muted">{{ f.text }}</p>
        </div>
      </div>
    </section>

    <!-- Comment ça marche -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Comment ça marche</h2>
      <ol class="grid gap-3 sm:grid-cols-3">
        <li v-for="s in STEPS" :key="s.n" class="rounded-3xl bg-paper p-5 text-ink">
          <span class="display text-5xl leading-none">{{ s.n }}</span>
          <p class="mt-3 font-semibold">{{ s.title }}</p>
          <p class="mt-1 text-sm opacity-70">{{ s.text }}</p>
        </li>
      </ol>
    </section>
  </div>
</template>
