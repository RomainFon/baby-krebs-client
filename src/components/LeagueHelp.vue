<script setup lang="ts">
import { computed } from 'vue'
import type { SeasonDetail } from '@/types'
import { plural } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import { expected, margin } from '@/lib/league'
import { MIN_GAMES } from '@/lib/leagueStats'

// Onglet « ? » de la ligue : fonctionnement et calcul de l'Elo, en cartes
// dans le style de l'écran d'attente (LeagueTeaser, retours du 2026-12-08 :
// plus agréable qu'un long texte). Les chiffres viennent des règles renvoyées
// par l'API (LeagueRatings), les exemples sont calculés avec les mêmes
// formules (lib/league.ts).
const props = defineProps<{ season: SeasonDetail }>()

const rules = computed(() => props.season.rules)
const target = computed(() => props.season.target_score)

// Gain d'un joueur confirmé (K normal) selon l'écart d'Elo et le score.
function gain(eloGap: number, scoreDiff: number, k = rules.value.k): number {
  const surprise = 1 - expected(rules.value.start - eloGap, rules.value.start)
  return Math.round(k * margin(scoreDiff, target.value) * surprise)
}

const close = computed(() => `${target.value}-${target.value - 1}`)

const examples = computed(() => [
  {
    emoji: '🤝',
    title: 'Même niveau',
    score: close.value,
    text: 'Le cas de base.',
    value: gain(0, 1),
  },
  {
    emoji: '😈',
    title: 'Même niveau, fanny',
    score: `${target.value}-0`,
    text: 'L’écart au score double la mise.',
    value: gain(0, target.value),
  },
  {
    emoji: '🚀',
    title: 'Contre +200 d’Elo',
    score: close.value,
    text: 'L’exploit rapporte gros.',
    value: gain(200, 1),
  },
  {
    emoji: '😴',
    title: 'Contre −200 d’Elo',
    score: close.value,
    text: 'Le service minimum.',
    value: gain(-200, 1),
  },
])
const bestExample = computed(() => Math.max(...examples.value.map((e) => e.value)))

const steps = computed(() => [
  {
    n: '1',
    title: 'Joue',
    text: `2 contre 2, avec qui tu veux. Une manche, premier à ${target.value}.`,
  },
  {
    n: '2',
    title: 'Saisis',
    text: '« + Saisir un match », même sans compte : les 4 joueurs à leur poste (🧤 gardien, ⚡ attaquant), le score, et l’Elo en jeu s’affiche avant d’envoyer.',
  },
  {
    n: '3',
    title: 'Fais confirmer',
    text: `Un joueur d’en face confirme ou conteste depuis son compte. Saisi par un joueur connecté, ça compte tout seul au bout de ${rules.value.auto_confirm_hours} h sans réponse.`,
  },
  {
    n: '4',
    title: 'Grimpe',
    text: `L’Elo bouge dès que le match est validé. Classé à partir de ${plural(rules.value.min_games, 'match', 'matchs')}.`,
  },
])

const eloIdeas = computed(() => [
  {
    emoji: '⚖️',
    title: 'La force d’une équipe',
    text: 'C’est la moyenne de ses deux joueurs. Battre plus fort que soi rapporte plus, perdre contre plus faible coûte plus. Ce qu’une équipe gagne, l’autre le perd.',
  },
  {
    emoji: '💥',
    title: 'L’écart au score',
    text: `Une victoire d’un but vaut ×1, une fanny ×2, et ça monte progressivement entre les deux.`,
  },
  {
    emoji: '🎢',
    title: 'Le placement',
    text: `Au plus ${rules.value.k * 2} points par match, ${rules.value.provisional_k * 2} pendant tes ${rules.value.provisional_games} premiers matchs pour trouver vite ton niveau.`,
  },
  {
    emoji: '🎟️',
    title: 'L’entrée au classement',
    text: `À partir de ${plural(rules.value.min_games, 'match', 'matchs')}. Avant, tu es « en placement » et tu apparais en gris.`,
  },
])

const rankings = computed(() => [
  {
    emoji: '⚡',
    title: 'Attaquants',
    text: 'Ton Elo calculé seulement sur les matchs où tu étais devant.',
  },
  {
    emoji: '🧤',
    title: 'Défenseurs',
    text: 'Pareil, sur les matchs où tu gardais les cages.',
  },
  {
    emoji: '🤝',
    title: 'Duos',
    text: `Chaque paire a son Elo, quel que soit le poste. Il part de ${rules.value.start} même si ses joueurs sont forts, et se mesure à l’Elo individuel des adversaires. Classé à ${plural(rules.value.min_games, 'match', 'matchs')} ensemble.`,
  },
])

const goodToKnow = computed(() => [
  { emoji: '✅', text: 'Seuls les matchs validés comptent, pour l’Elo comme pour les stats.' },
  {
    emoji: '🔓',
    text: 'Saisi sans compte (ou par quelqu’un qui n’a pas joué), un match ne compte qu’une fois confirmé par un des 4 joueurs : pas de validation automatique.',
  },
  {
    emoji: '⚔️',
    text: 'Un match contesté ne compte pas tant qu’un admin n’a pas tranché.',
  },
  {
    emoji: '✏️',
    text: 'Connecté, tu peux supprimer ta propre saisie tant qu’elle n’est pas validée (faute de frappe). Une saisie sans compte, seul un admin peut la supprimer.',
  },
  {
    emoji: '⚽',
    text: 'Les buteurs sont facultatifs : s’ils sont saisis, les deux joueurs totalisent le score de l’équipe. Ils ne changent pas l’Elo.',
  },
  {
    emoji: '📊',
    text: `Moyennes, pourcentages et MVP demandent au moins ${MIN_GAMES} matchs (ensemble pour un duo, au poste pour un joueur).`,
  },
  { emoji: '🏆', text: 'Les tournois restent à part : ils ne touchent pas à l’Elo de la ligue.' },
])
</script>

<template>
  <div class="flex flex-col gap-10">
    <!-- En bref -->
    <section
      class="relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-primary p-6 text-primary-text sm:p-8"
    >
      <span
        class="pointer-events-none absolute -right-6 -bottom-10 text-[9rem] leading-none opacity-15 select-none sm:text-[13rem]"
        aria-hidden="true"
        >📈</span
      >
      <div class="relative flex flex-col gap-2">
        <p class="text-sm font-semibold tracking-wide uppercase opacity-70">En bref</p>
        <p class="display pt-[0.15em] text-4xl sm:text-6xl">Avec qui tu veux.<br />Ça compte.</p>
        <p class="max-w-xl text-base font-medium sm:text-lg">
          Pas d’équipe fixe : chaque match se joue à 2 contre 2 et fait bouger un classement
          <strong>Elo</strong> individuel, toute la saison.
        </p>
      </div>
      <ul class="relative flex flex-wrap gap-2 text-sm font-semibold">
        <li class="rounded-full bg-ink/10 px-3 py-1.5">Tout le monde part à {{ rules.start }}</li>
        <li class="rounded-full bg-ink/10 px-3 py-1.5">Premier à {{ target }}</li>
        <li class="rounded-full bg-ink/10 px-3 py-1.5">
          Du {{ formatDate(season.starts_on) }} au {{ formatDate(season.ends_on) }}
        </li>
      </ul>
      <p class="relative text-sm opacity-70">
        À la saison suivante, tout le monde repart à {{ rules.start }}. Les saisons passées restent
        consultables.
      </p>
    </section>

    <!-- Du match au classement -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Du match au classement</h2>
      <ol class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="s in steps" :key="s.n" class="rounded-3xl bg-paper p-5 text-ink">
          <span class="display text-5xl leading-none">{{ s.n }}</span>
          <p class="mt-3 font-semibold">{{ s.title }}</p>
          <p class="mt-1 text-sm opacity-70">{{ s.text }}</p>
        </li>
      </ol>
    </section>

    <!-- L'Elo -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">L’Elo en 4 idées</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <div v-for="idea in eloIdeas" :key="idea.title" class="card flex gap-4 p-5">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-alt text-xl"
            aria-hidden="true"
            >{{ idea.emoji }}</span
          >
          <div>
            <p class="font-semibold">{{ idea.title }}</p>
            <p class="mt-1 text-sm text-muted">{{ idea.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Exemples -->
    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="section-title">Combien je gagne ?</h2>
        <p class="text-sm text-muted">Pour chaque gagnant, après le placement</p>
      </div>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div
          v-for="ex in examples"
          :key="ex.title"
          class="flex flex-col gap-2 rounded-3xl p-5"
          :class="ex.value === bestExample ? 'bg-primary text-primary-text' : 'bg-surface'"
        >
          <span class="text-2xl" aria-hidden="true">{{ ex.emoji }}</span>
          <span class="display text-5xl leading-none tabular-nums sm:text-6xl"
            >+{{ ex.value }}</span
          >
          <p class="font-semibold">{{ ex.title }}</p>
          <p class="text-sm" :class="ex.value === bestExample ? 'opacity-70' : 'text-muted'">
            {{ ex.score }} · {{ ex.text }}
          </p>
        </div>
      </div>
    </section>

    <!-- Autres classements -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Et aussi</h2>
      <div class="grid gap-3 sm:grid-cols-3">
        <div v-for="r in rankings" :key="r.title" class="card flex flex-col gap-3 p-5">
          <span
            class="flex h-10 w-10 items-center justify-center rounded-full bg-surface-alt text-xl"
            aria-hidden="true"
            >{{ r.emoji }}</span
          >
          <p class="font-semibold">{{ r.title }}</p>
          <p class="text-sm text-muted">{{ r.text }}</p>
        </div>
      </div>

      <!-- Synergie -->
      <div
        class="flex flex-col gap-4 rounded-3xl bg-paper p-5 text-ink sm:flex-row sm:items-center sm:p-6"
      >
        <div class="flex-1">
          <p class="font-semibold">✨ La synergie d’un duo</p>
          <p class="mt-1 text-sm opacity-70">
            Elo du duo moins la moyenne de l’Elo de ses deux joueurs. Elle dit si un duo joue mieux
            ensemble que séparément.
          </p>
        </div>
        <div class="flex gap-2 text-sm font-semibold">
          <span class="rounded-full bg-primary px-3 py-1.5 text-primary-text"
            >+40 · duo magique</span
          >
          <span class="rounded-full bg-ink/10 px-3 py-1.5">−40 · mieux séparés</span>
        </div>
      </div>
    </section>

    <!-- Bon à savoir -->
    <section class="flex flex-col gap-4">
      <h2 class="section-title">Bon à savoir</h2>
      <ul class="card grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 sm:p-6">
        <li v-for="item in goodToKnow" :key="item.text" class="flex gap-3 text-sm">
          <span class="shrink-0 text-lg leading-5" aria-hidden="true">{{ item.emoji }}</span>
          <span class="text-muted">{{ item.text }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
