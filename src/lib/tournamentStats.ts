import type { Game, PlayerRef, Slot, Team, TournamentDetail } from '@/types'
import { gameManches } from '@/lib/tournament'

/**
 * Stats d'un tournoi (sous-onglet « Stats »), calculées à partir du tournoi
 * complet déjà chargé. Moyennes par manche : en BO1 une manche = le match,
 * en BO3/BO5 chaque manche compte comme un match (sinon un BO3 gonflerait
 * les moyennes face aux BO1). Les matchs en cours ne comptent pas.
 */

export interface TeamLine {
  team: Team
  games: number
  wins: number
  manches: number
  goals_for: number
  goals_against: number
  win_rate: number
  avg_for: number
  avg_against: number
}

export interface PlayerLine {
  player: PlayerRef
  team: Team
  // Manches comptées au poste et buts sur ces manches : pour un défenseur,
  // buts encaissés par l'équipe ; pour un attaquant, ses propres buts
  // (seulement les manches où les buteurs de son équipe sont saisis), sinon
  // buts de l'équipe si aucun buteur n'est saisi dans le tournoi (`own_goals`).
  manches: number
  goals: number
  avg: number
}

/** Nombre minimum de manches au poste pour un MVP attaquant / défenseur. */
export const MIN_MANCHES = 3

export interface Leaders<T> {
  // Plusieurs entrées en cas d'égalité parfaite.
  items: T[]
  value: number
}

/** Gardien de chaque côté dans une manche (colonnes du match en BO1). */
function mancheKeepers(game: Game, index: number): Record<Slot, number | null> {
  const set = game.best_of > 1 ? game.sets?.[index] : null
  return set
    ? { a: set.keeper_a_id, b: set.keeper_b_id }
    : { a: game.keeper_a_id, b: game.keeper_b_id }
}

export function teamLines(tournament: TournamentDetail): TeamLine[] {
  return tournament.teams
    .map((team) => {
      const line: TeamLine = {
        team,
        games: 0,
        wins: 0,
        manches: 0,
        goals_for: 0,
        goals_against: 0,
        win_rate: 0,
        avg_for: 0,
        avg_against: 0,
      }
      for (const game of tournament.games) {
        const own: Slot | null =
          game.team_a_id === team.id ? 'a' : game.team_b_id === team.id ? 'b' : null
        const manches = gameManches(game)
        if (!own || manches.length === 0) continue
        const other: Slot = own === 'a' ? 'b' : 'a'
        line.games++
        if (game[`score_${own}`]! > game[`score_${other}`]!) line.wins++
        for (const m of manches) {
          line.manches++
          line.goals_for += m[own]
          line.goals_against += m[other]
        }
      }
      if (line.games) line.win_rate = line.wins / line.games
      if (line.manches) {
        line.avg_for = line.goals_for / line.manches
        line.avg_against = line.goals_against / line.manches
      }
      return line
    })
    .filter((line) => line.games > 0)
}

/**
 * Attaquants et défenseurs (gardiens) du tournoi, d'après les gardiens saisis.
 * `own_goals` : vrai si les attaquants sont jugés sur leurs propres buts
 * (dès qu'un buteur est saisi pour un attaquant), sinon sur ceux de l'équipe.
 */
export function playerLines(tournament: TournamentDetail): {
  attackers: PlayerLine[]
  defenders: PlayerLine[]
  own_goals: boolean
} {
  const attackers = new Map<number, PlayerLine>()
  const ownAttackers = new Map<number, PlayerLine>()
  const defenders = new Map<number, PlayerLine>()
  const add = (map: Map<number, PlayerLine>, player: PlayerRef, team: Team, goals: number) => {
    const line = map.get(player.id) ?? { player, team, manches: 0, goals: 0, avg: 0 }
    line.manches++
    line.goals += goals
    map.set(player.id, line)
  }

  for (const game of tournament.games) {
    gameManches(game).forEach((m, index) => {
      const keepers = mancheKeepers(game, index)
      const scorers = game.goals.filter((g) => g.manche === index + 1)
      for (const own of ['a', 'b'] as const) {
        const team = tournament.teams.find((t) => t.id === game[`team_${own}_id`])
        const keeperId = keepers[own]
        if (!team || keeperId == null) continue
        const other = own === 'a' ? 'b' : 'a'
        const keeper = team.players.find((p) => p.id === keeperId)
        const attacker = team.players.find((p) => p.id !== keeperId)
        if (keeper) add(defenders, keeper, team, m[other])
        if (!attacker) continue
        add(attackers, attacker, team, m[own])
        // Buteurs saisis pour cette équipe dans la manche : on prend ses buts à lui.
        if (scorers.some((g) => team.players.some((p) => p.id === g.player_id))) {
          const goals = scorers.find((g) => g.player_id === attacker.id)?.goals ?? 0
          add(ownAttackers, attacker, team, goals)
        }
      }
    })
  }

  const finish = (map: Map<number, PlayerLine>) =>
    [...map.values()].map((line) => ({ ...line, avg: line.goals / line.manches }))
  const own_goals = ownAttackers.size > 0
  return {
    attackers: finish(own_goals ? ownAttackers : attackers),
    defenders: finish(defenders),
    own_goals,
  }
}

/**
 * Candidats d'un MVP : ceux qui ont au moins `MIN_MANCHES` manches au poste,
 * ou tout le monde si personne ne les atteint (début de tournoi).
 */
export function eligible(lines: PlayerLine[]): PlayerLine[] {
  const regulars = lines.filter((l) => l.manches >= MIN_MANCHES)
  return regulars.length ? regulars : lines
}

/**
 * Meilleur(s) selon `value` (max ou min), départagés par `tiebreak` (plus
 * grand = mieux) ; égalité parfaite → tous affichés.
 */
export function leaders<T>(
  items: T[],
  value: (item: T) => number,
  dir: 'max' | 'min',
  tiebreak: (item: T) => number[] = () => [],
): Leaders<T> | null {
  if (items.length === 0) return null
  // Arrondi pour comparer des moyennes sans bruit de virgule flottante.
  const key = (item: T) => [
    Math.round(value(item) * 1000) * (dir === 'max' ? 1 : -1),
    ...tiebreak(item),
  ]
  const compare = (x: number[], y: number[]) => {
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i]! - x[i]!
    return 0
  }
  const sorted = [...items].sort((x, y) => compare(key(x), key(y)))
  const best = key(sorted[0]!)
  return {
    items: sorted.filter((item) => compare(key(item), best) === 0),
    value: value(sorted[0]!),
  }
}
