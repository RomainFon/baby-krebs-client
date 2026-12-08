<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { SeasonDetail } from '@/types'
import { decimal as avg, percent, plural, signed } from '@/lib/format'
import { leaders } from '@/lib/tournamentStats'
import type { Leaders } from '@/lib/tournamentStats'
import { MIN_GAMES, leagueStats } from '@/lib/leagueStats'
import type { DuoLine, PostLine } from '@/lib/leagueStats'
import StatTile from '@/components/StatTile.vue'

// Onglet « Stats » d'une saison : tuiles MVP, duos et buteurs. Les tableaux
// complets (duos, avec leurs buts marqués / encaissés, et buteurs) sont dans
// l'onglet Classement.
const props = defineProps<{ season: SeasonDetail; me?: number }>()

interface Tile {
  emoji: string
  label: string
  value: string
  detail: string
  to?: RouteLocationRaw
  variant?: 'dark' | 'lime' | 'paper'
}
type Base = Omit<Tile, 'value' | 'detail' | 'to'>

const stats = computed(() => leagueStats(props.season))
// Moyennes et pourcentages : à partir de MIN_GAMES matchs (ensemble ou au poste).
const regularDuos = computed(() => stats.value.duos.filter((d) => d.games >= MIN_GAMES))

const playerLink = (id: number) => ({ name: 'player', params: { playerId: id } })

function duoTile(
  base: Base,
  result: Leaders<DuoLine> | null,
  detail: (d: DuoLine) => string,
): Tile | null {
  if (!result) return null
  const first = result.items[0]!
  return {
    ...base,
    value: result.items.length > 1 ? `${result.items.length} duos` : first.name,
    detail:
      result.items.length > 1
        ? `${detail(first)} · ex æquo : ${result.items.map((d) => d.name).join(', ')}`
        : detail(first),
  }
}

function postTile(
  base: Base,
  result: Leaders<PostLine> | null,
  detail: (l: PostLine) => string,
): Tile | null {
  if (!result) return null
  const first = result.items[0]!
  return {
    ...base,
    value: result.items.map((l) => l.player.name).join(' & '),
    detail: result.items.length > 1 ? `${detail(first)} · ex æquo` : detail(first),
    to: result.items.length === 1 ? playerLink(first.player.id) : undefined,
  }
}

// Colonnes selon le nombre de tuiles d'une section : 3 sur une ligne, 2 ou 4
// en grille de 2 (les noms de duo sont longs).
const GRID: Record<number, string> = { 3: 'lg:grid-cols-3' }

const record = (d: DuoLine) => `${d.wins}V ${d.games - d.wins}D`

// Une tuile « pire » qui désigne le même duo que la « meilleure » (un seul
// duo régulier, par exemple) n'apprend rien : on la masque.
function unlessSame(worst: Tile | null, best: Tile | null): Tile | null {
  return worst && best && worst.value === best.value ? null : worst
}

const sections = computed(() => {
  const duos = stats.value.duos
  const regular = regularDuos.value
  const attackers = stats.value.attackers.filter((l) => l.games >= MIN_GAMES)
  const keepers = stats.value.keepers.filter((l) => l.games >= MIN_GAMES)
  const moreGamesFirst = (d: DuoLine) => [d.games]

  const bestDuo = duoTile(
    { emoji: '👑', label: 'Meilleur duo', variant: 'lime' },
    leaders(
      regular,
      (d) => d.win_rate,
      'max',
      (d) => [d.wins, d.goals_for - d.goals_against],
    ),
    (d) => `${percent(d.win_rate)} de victoires · ${record(d)}`,
  )
  const worstDuo = duoTile(
    { emoji: '💔', label: 'Duo maudit' },
    leaders(regular, (d) => d.win_rate, 'min', moreGamesFirst),
    (d) => `${percent(d.win_rate)} de victoires · ${record(d)}`,
  )

  return [
    {
      title: 'Les MVP',
      tiles: [
        postTile(
          { emoji: '⚡', label: 'MVP attaquant', variant: 'lime' },
          leaders(
            attackers,
            (l) => l.avg,
            'max',
            (l) => [l.games],
          ),
          (l) => `${avg(l.avg)} buts marqués par match (${plural(l.games, 'match', 'matchs')})`,
        ),
        postTile(
          { emoji: '🧱', label: 'MVP défenseur', variant: 'paper' },
          leaders(
            keepers,
            (l) => l.avg,
            'min',
            (l) => [l.games],
          ),
          (l) => `${avg(l.avg)} buts encaissés par match (${plural(l.games, 'match', 'matchs')})`,
        ),
      ],
    },
    {
      title: 'Duos',
      tiles: [
        bestDuo,
        duoTile(
          { emoji: '🤝', label: 'Duo inséparable' },
          leaders(
            duos,
            (d) => d.games,
            'max',
            (d) => [d.wins],
          ),
          (d) =>
            `${plural(d.games, 'match', 'matchs')} ensemble · ${percent(d.win_rate)} de victoires`,
        ),
        unlessSame(worstDuo, bestDuo),
        // Seulement les duos dans le rouge : sinon ce ne serait pas une « pire » différence.
        duoTile(
          { emoji: '🙈', label: 'Pire différence de buts' },
          leaders(
            regular.filter((d) => d.goals_for < d.goals_against),
            (d) => d.goals_for - d.goals_against,
            'min',
            moreGamesFirst,
          ),
          (d) =>
            `${signed(d.goals_for - d.goals_against)} (${d.goals_for}–${d.goals_against} en ${plural(d.games, 'match', 'matchs')})`,
        ),
      ],
    },
    {
      // Synergie = Elo du duo − moyenne de l'Elo de ses 2 joueurs, sur les
      // duos classés (assez de matchs ensemble). Positive : ils se subliment.
      title: 'Synergie',
      tiles: [
        duoTile(
          { emoji: '✨', label: 'Duo magique', variant: 'lime' },
          leaders(
            duos.filter((d) => d.elo_ranked && d.synergy > 0),
            (d) => d.synergy,
            'max',
            moreGamesFirst,
          ),
          (d) =>
            `${signed(d.synergy)} d’Elo ensemble par rapport à leur niveau · ${plural(d.games, 'match', 'matchs')}`,
        ),
        duoTile(
          { emoji: '🧲', label: 'Mieux séparés', variant: 'paper' },
          leaders(
            duos.filter((d) => d.elo_ranked && d.synergy < 0),
            (d) => d.synergy,
            'min',
            moreGamesFirst,
          ),
          (d) =>
            `${signed(d.synergy)} d’Elo ensemble par rapport à leur niveau · ${plural(d.games, 'match', 'matchs')}`,
        ),
      ],
    },
  ]
    .map((s) => ({ ...s, tiles: s.tiles.filter((t): t is Tile => !!t) }))
    .filter((s) => s.tiles.length)
})

// ---- Buteurs : seulement les matchs où ils sont saisis (moyenne honnête).
const scorers = computed(() =>
  props.season.ranking
    .filter((r) => r.games_with_goals > 0)
    .map((r) => ({ ...r, avg: r.goals / r.games_with_goals }))
    .sort((x, y) => y.goals - x.goals || y.avg - x.avg),
)

const scorerTiles = computed(() => {
  const list = scorers.value
  const top = list[0]
  const bestAvg = [...list]
    .filter((r) => r.games_with_goals >= MIN_GAMES)
    .sort((x, y) => y.avg - x.avg || y.goals - x.goals)[0]
  const keeper = [...list].sort((x, y) => y.goals_as_keeper - x.goals_as_keeper)[0]
  return [
    top && {
      emoji: '🔫',
      label: 'Meilleur buteur',
      value: top.player.name,
      detail: `${plural(top.goals, 'but')} en ${plural(top.games_with_goals, 'match', 'matchs')}`,
      to: playerLink(top.player.id),
      variant: 'lime' as const,
    },
    bestAvg && {
      emoji: '🎯',
      label: 'Meilleure moyenne',
      value: bestAvg.player.name,
      detail: `${avg(bestAvg.avg)} buts par match (${plural(bestAvg.games_with_goals, 'match', 'matchs')})`,
      to: playerLink(bestAvg.player.id),
      variant: 'paper' as const,
    },
    keeper &&
      keeper.goals_as_keeper > 0 && {
        emoji: '🧤',
        label: 'Gardien buteur',
        value: keeper.player.name,
        detail: `${plural(keeper.goals_as_keeper, 'but')} marqués depuis les cages`,
        to: playerLink(keeper.player.id),
      },
  ].filter((t) => !!t)
})
</script>

<template>
  <div class="flex flex-col gap-10">
    <p v-if="stats.duos.length === 0" class="card p-6 text-center text-sm text-muted">
      Pas encore de stats : elles apparaîtront dès le premier match validé.
    </p>

    <template v-else>
      <section v-for="section in sections" :key="section.title" class="flex flex-col gap-4">
        <h2 class="section-title">{{ section.title }}</h2>
        <div class="grid gap-3 sm:grid-cols-2" :class="GRID[section.tiles.length]">
          <StatTile v-for="tile in section.tiles" :key="tile.label" v-bind="tile" />
        </div>
      </section>

      <!-- Buteurs -->
      <section class="flex flex-col gap-4">
        <h2 class="section-title">Buteurs</h2>
        <p v-if="scorers.length === 0" class="card p-6 text-center text-sm text-muted">
          Aucun buteur saisi pour l'instant : ajoute-les en saisissant un match (facultatif).
        </p>
        <template v-else>
          <div class="grid gap-3 sm:grid-cols-3">
            <StatTile v-for="tile in scorerTiles" :key="tile.label" v-bind="tile" />
          </div>
        </template>
      </section>

      <p class="text-xs text-muted">
        Matchs validés uniquement. Duo = deux joueurs ensemble, quel que soit le poste de chacun.
        Moyennes, pourcentages et MVP à partir de {{ MIN_GAMES }} matchs (ensemble ou au poste) ;
        buteurs : seulement les matchs où ils ont été saisis.
      </p>
    </template>
  </div>
</template>
