<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { TournamentDetail } from '@/types'
import { isPlayed } from '@/lib/tournament'
import { percent, plural } from '@/lib/format'
import { eligible, leaders, MIN_MANCHES, playerLines, teamLines } from '@/lib/tournamentStats'
import type { Leaders, PlayerLine, TeamLine } from '@/lib/tournamentStats'
import StatTile from '@/components/StatTile.vue'

const props = defineProps<{ tournament: TournamentDetail }>()

interface Tile {
  emoji: string
  label: string
  value: string
  detail: string
  to?: RouteLocationRaw
  variant?: 'dark' | 'lime' | 'paper'
}

const teams = computed(() => teamLines(props.tournament))
const players = computed(() => playerLines(props.tournament))

// Un BO3/BO5 joué : on précise que les moyennes se font par manche.
const hasMultiSets = computed(() =>
  props.tournament.games.some((g) => g.best_of > 1 && isPlayed(g)),
)

function avg(n: number): string {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

function names(items: { name: string }[]): string {
  return items.map((i) => i.name).join(' & ')
}

function teamTile(
  base: Omit<Tile, 'value' | 'detail' | 'to'>,
  result: Leaders<TeamLine> | null,
  detail: (line: TeamLine) => string,
): Tile | null {
  if (!result) return null
  const first = result.items[0]!
  return {
    ...base,
    value: names(result.items.map((l) => l.team)),
    detail: result.items.length > 1 ? `${detail(first)} · ex æquo` : detail(first),
    to:
      result.items.length === 1
        ? { name: 'team', params: { tournamentId: props.tournament.id, teamId: first.team.id } }
        : undefined,
  }
}

function playerTile(
  base: Omit<Tile, 'value' | 'detail' | 'to'>,
  result: Leaders<PlayerLine> | null,
  detail: (line: PlayerLine) => string,
): Tile | null {
  if (!result) return null
  const first = result.items[0]!
  const value = names(result.items.map((l) => l.player))
  return {
    ...base,
    value,
    detail:
      result.items.length > 1
        ? `${detail(first)} · ex æquo`
        : `${detail(first)} · ${first.team.name}`,
    to:
      result.items.length === 1
        ? { name: 'player', params: { playerId: first.player.id } }
        : undefined,
  }
}

const perGame = (line: TeamLine) => plural(line.games, 'match')

const mvpTiles = computed(() => {
  const { attackers, defenders, own_goals } = players.value
  return [
    teamTile(
      { emoji: '👑', label: 'MVP équipe', variant: 'lime' },
      leaders(
        teams.value,
        (l) => l.win_rate,
        'max',
        (l) => [l.wins, l.goals_for - l.goals_against, l.goals_for],
      ),
      (l) => `${percent(l.win_rate)} de victoires · ${l.wins}V ${l.games - l.wins}D`,
    ),
    playerTile(
      { emoji: '⚡', label: 'MVP attaquant', variant: 'paper' },
      leaders(
        eligible(attackers),
        (l) => l.avg,
        'max',
        (l) => [l.manches],
      ),
      (l) =>
        `${avg(l.avg)} buts ${own_goals ? 'perso' : 'de son équipe'} par match (${plural(l.manches, 'match')})`,
    ),
    playerTile(
      { emoji: '🧱', label: 'MVP défenseur' },
      leaders(
        eligible(defenders),
        (l) => l.avg,
        'min',
        (l) => [l.manches],
      ),
      (l) => `${avg(l.avg)} buts encaissés par match (${plural(l.manches, 'match')})`,
    ),
  ].filter((t): t is Tile => !!t)
})

const attackTiles = computed(() =>
  [
    teamTile(
      { emoji: '🚀', label: 'Le + de buts marqués' },
      leaders(teams.value, (l) => l.goals_for, 'max'),
      (l) => `${plural(l.goals_for, 'but')} au total en ${perGame(l)}`,
    ),
    teamTile(
      { emoji: '🐌', label: 'Le − de buts marqués' },
      leaders(teams.value, (l) => l.goals_for, 'min'),
      (l) => `${plural(l.goals_for, 'but')} au total en ${perGame(l)}`,
    ),
    teamTile(
      { emoji: '📈', label: 'Meilleure attaque (moyenne)' },
      leaders(
        teams.value,
        (l) => l.avg_for,
        'max',
        (l) => [l.manches],
      ),
      (l) => `${avg(l.avg_for)} buts marqués par match`,
    ),
    teamTile(
      { emoji: '📉', label: 'Pire attaque (moyenne)' },
      leaders(
        teams.value,
        (l) => l.avg_for,
        'min',
        (l) => [l.manches],
      ),
      (l) => `${avg(l.avg_for)} buts marqués par match`,
    ),
  ].filter((t): t is Tile => !!t),
)

const defenseTiles = computed(() =>
  [
    teamTile(
      { emoji: '🧽', label: 'Le + de buts encaissés' },
      leaders(teams.value, (l) => l.goals_against, 'max'),
      (l) => `${plural(l.goals_against, 'but')} encaissés au total en ${perGame(l)}`,
    ),
    teamTile(
      { emoji: '🛡️', label: 'Le − de buts encaissés' },
      leaders(teams.value, (l) => l.goals_against, 'min'),
      (l) => `${plural(l.goals_against, 'but')} encaissés au total en ${perGame(l)}`,
    ),
    teamTile(
      { emoji: '🕳️', label: 'Pire défense (moyenne)' },
      leaders(
        teams.value,
        (l) => l.avg_against,
        'max',
        (l) => [l.manches],
      ),
      (l) => `${avg(l.avg_against)} buts encaissés par match`,
    ),
    teamTile(
      { emoji: '🔒', label: 'Meilleure défense (moyenne)' },
      leaders(
        teams.value,
        (l) => l.avg_against,
        'min',
        (l) => [l.manches],
      ),
      (l) => `${avg(l.avg_against)} buts encaissés par match`,
    ),
  ].filter((t): t is Tile => !!t),
)

const sections = computed(() => [
  { title: 'Les MVP', tiles: mvpTiles.value, cols: 'lg:grid-cols-3' },
  { title: 'Buts marqués', tiles: attackTiles.value, cols: 'lg:grid-cols-4' },
  { title: 'Buts encaissés', tiles: defenseTiles.value, cols: 'lg:grid-cols-4' },
])
</script>

<template>
  <div class="flex flex-col gap-10">
    <div v-if="teams.length === 0" class="card p-8 text-center">
      <p class="font-semibold">Pas encore de stats pour ce tournoi.</p>
      <p class="mt-1 text-sm text-muted">Elles apparaîtront dès le premier match joué.</p>
    </div>

    <template v-else>
      <section v-for="section in sections" :key="section.title" class="flex flex-col gap-4">
        <h2 class="section-title">{{ section.title }}</h2>
        <div class="grid gap-3 sm:grid-cols-2" :class="section.cols">
          <StatTile v-for="tile in section.tiles" :key="tile.label" v-bind="tile" />
        </div>
      </section>

      <p class="text-xs text-muted">
        Attaquant = coéquipier du gardien saisi. MVP attaquant d'après ses propres buts (matchs avec
        buteurs saisis), MVP défenseur d'après les buts encaissés par l'équipe quand il est dans
        les cages ; il faut au moins {{ MIN_MANCHES }} matchs au poste (sauf si personne ne les a
        encore).
        <template v-if="hasMultiSets">
          En BO3/BO5, chaque manche compte comme un match pour les moyennes.
        </template>
        Les matchs en cours ne comptent pas.
      </p>
    </template>
  </div>
</template>
