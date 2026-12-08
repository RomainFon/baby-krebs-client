<script setup lang="ts">
import { computed } from 'vue'
import type { SeasonDetail } from '@/types'
import { plural } from '@/lib/format'
import { formatDate } from '@/lib/tournament'
import { expected, margin } from '@/lib/league'
import { MIN_GAMES } from '@/lib/leagueStats'

// Onglet « ? » de la ligue : fonctionnement et calcul de l'Elo. Les chiffres
// viennent des règles renvoyées par l'API (LeagueRatings), les exemples sont
// calculés avec les mêmes formules (lib/league.ts).
const props = defineProps<{ season: SeasonDetail }>()

const rules = computed(() => props.season.rules)
const target = computed(() => props.season.target_score)

// Gain d'un joueur confirmé (K normal) selon l'écart d'Elo et le score.
function gain(eloGap: number, scoreDiff: number, k = rules.value.k): number {
  const surprise = 1 - expected(rules.value.start - eloGap, rules.value.start)
  return Math.round(k * margin(scoreDiff, target.value) * surprise)
}

const examples = computed(() => [
  {
    label: `Deux équipes de même niveau, victoire ${target.value}-${target.value - 1}`,
    value: gain(0, 1),
  },
  { label: `Deux équipes de même niveau, fanny (${target.value}-0)`, value: gain(0, target.value) },
  {
    label: `Contre une équipe plus forte de 200 points, victoire ${target.value}-${target.value - 1}`,
    value: gain(200, 1),
  },
  {
    label: `Contre une équipe plus faible de 200 points, victoire ${target.value}-${target.value - 1}`,
    value: gain(-200, 1),
  },
])
</script>

<template>
  <article class="rules card max-w-3xl p-6 sm:p-8">
    <h2>En bref</h2>
    <p>
      La ligue, ce sont les matchs de tous les jours, <strong>avec qui tu veux</strong> : pas
      d'équipe fixe, chaque match se joue à 2 contre 2 et compte pour un classement
      <strong>Elo</strong> individuel. Les tournois restent à part et ne changent pas l'Elo.
    </p>

    <h2>Saisons</h2>
    <ul>
      <li>
        Le classement vit le temps d'une saison (celle-ci : du {{ formatDate(season.starts_on) }} au
        {{ formatDate(season.ends_on) }}), puis tout le monde repart à
        <strong>{{ rules.start }}</strong> à la saison suivante.
      </li>
      <li>Les saisons passées restent consultables (pastilles en haut de la page).</li>
      <li>Un match se joue en une manche, premier à {{ target }}.</li>
    </ul>

    <h2>Saisir un match</h2>
    <ul>
      <li>
        Connecte-toi avec ton compte Microsoft, puis « + Saisir un match » : les 4 joueurs à leur
        poste (🧤 gardien, ⚡ attaquant), le score et la date.
      </li>
      <li>Tu ne peux saisir qu'un match auquel tu as joué.</li>
      <li>
        Les <strong>buteurs</strong> sont facultatifs : s'ils sont saisis pour une équipe, ses deux
        joueurs doivent totaliser son score.
      </li>
      <li>Avant d'envoyer, l'écran montre l'Elo en jeu pour chacun.</li>
    </ul>

    <h2>Confirmation</h2>
    <ul>
      <li>
        Un match saisi est <strong>en attente</strong> : un joueur de l'équipe adverse le confirme
        ou le conteste (bloc « À confirmer » en haut de la page).
      </li>
      <li>
        Sans réponse, il compte automatiquement au bout de
        <strong>{{ rules.auto_confirm_hours }} h</strong>.
      </li>
      <li>
        Un match contesté ne compte pas tant qu'un admin n'a pas tranché. Tu peux supprimer ta
        propre saisie tant qu'elle n'est pas validée (faute de frappe).
      </li>
    </ul>

    <h2>Comment marche l'Elo ?</h2>
    <ul>
      <li>Tout le monde démarre la saison à {{ rules.start }}.</li>
      <li>
        La force d'une équipe est la <strong>moyenne de ses deux joueurs</strong> : battre plus fort
        que soi rapporte plus, perdre contre plus faible coûte plus. En général, ce qu'une équipe
        gagne, l'autre le perd (sauf pendant le placement, qui bouge plus vite).
      </li>
      <li>
        L'<strong>écart au score</strong> compte : une victoire d'un but vaut ×1, une fanny ×2
        (entre les deux, ça monte progressivement).
      </li>
      <li>
        Chaque match bouge l'Elo d'au plus {{ rules.k * 2 }} points ({{
          rules.provisional_k * 2
        }}
        pendant tes {{ rules.provisional_games }} premiers matchs, pour trouver vite ton niveau).
      </li>
      <li>
        Tu apparais au classement à partir de
        {{ plural(rules.min_games, 'match', 'matchs') }} ; avant, tu es « en placement ».
      </li>
    </ul>
    <p>Quelques exemples, pour chaque joueur de l'équipe gagnante (après le placement) :</p>
    <ul>
      <li v-for="ex in examples" :key="ex.label">
        {{ ex.label }} : <strong>+{{ ex.value }}</strong>
      </li>
    </ul>

    <h3>Attaquants et défenseurs</h3>
    <p>
      En plus de l'Elo général, chacun a un Elo d'attaquant et un Elo de défenseur, calculés pareil
      mais seulement sur les matchs joués à ce poste (onglets du classement).
    </p>

    <h3>Elo des duos</h3>
    <p>
      Chaque duo (deux joueurs, quel que soit le poste) a aussi son propre Elo. Il part de
      {{ rules.start }} comme tout le monde, même si ses joueurs sont déjà forts : un duo se fait sa
      place en jouant. À chaque match, il est comparé aux adversaires d'après leur Elo individuel,
      plus fiable que celui de leur duo. Il est classé à partir de
      {{ plural(rules.min_games, 'match', 'matchs') }} ensemble.
    </p>
    <p>
      La <strong>synergie</strong> compare l'Elo du duo à la moyenne de l'Elo de ses deux joueurs :
      positive, ils jouent mieux ensemble que séparément ; négative, ils feraient mieux de changer
      de partenaire.
    </p>

    <h2>Stats</h2>
    <ul>
      <li>Seuls les matchs validés comptent.</li>
      <li>
        Un <strong>duo</strong>, ce sont deux joueurs ensemble, quel que soit le poste de chacun.
      </li>
      <li>
        Les moyennes, pourcentages et MVP demandent au moins {{ MIN_GAMES }} matchs (ensemble pour
        un duo, au poste pour un joueur).
      </li>
      <li>
        Les buteurs ne comptent que sur les matchs où ils ont été saisis, et ne changent pas l'Elo.
      </li>
    </ul>
  </article>
</template>
