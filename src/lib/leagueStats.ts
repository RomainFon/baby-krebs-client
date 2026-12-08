import type { PlayerRef, SeasonDetail, Slot } from '@/types'
import { gameSides } from '@/lib/league'

/**
 * Stats de l'onglet « Stats » d'une saison de ligue, calculées côté client à
 * partir des matchs qui comptent (confirmés ou validés au bout de 48 h).
 * Comme pour les tournois (lib/tournamentStats.ts), mais l'« équipe » d'un
 * match de ligue est un duo de joueurs qui peut changer à chaque match.
 */

/** Seuil pour les moyennes et pourcentages : évite qu'un seul match gagne tout. */
export const MIN_GAMES = 3

export interface DuoLine {
  key: string
  players: [PlayerRef, PlayerRef]
  name: string
  games: number
  wins: number
  goals_for: number
  goals_against: number
  win_rate: number
  avg_for: number
  avg_against: number
  // Elo du duo et synergie (API, LeagueRatings) ; classé = assez de matchs ensemble.
  elo: number
  synergy: number
  elo_ranked: boolean
  last_delta: number | null
}

export interface PostLine {
  player: PlayerRef
  games: number
  // Buts marqués (attaquant) ou encaissés (gardien) par son équipe.
  goals: number
  avg: number
}

export function leagueStats(season: SeasonDetail): {
  duos: DuoLine[]
  attackers: PostLine[]
  keepers: PostLine[]
} {
  const names = new Map(season.players.map((p) => [p.id, p]))
  const ref = (id: number): PlayerRef => names.get(id) ?? { id, name: '?' }

  const duos = new Map<string, DuoLine>()
  const attackers = new Map<number, PostLine>()
  const keepers = new Map<number, PostLine>()
  const addPost = (map: Map<number, PostLine>, id: number, goals: number) => {
    const line = map.get(id) ?? { player: ref(id), games: 0, goals: 0, avg: 0 }
    line.games++
    line.goals += goals
    map.set(id, line)
  }

  for (const game of season.games) {
    if (!game.counted) continue
    const sides = gameSides(game)
    for (const slot of ['a', 'b'] as const) {
      const other: Slot = slot === 'a' ? 'b' : 'a'
      const scored = game[`score_${slot}`]
      const conceded = game[`score_${other}`]
      const { keeper, attacker } = sides[slot]

      // Duo : clé indépendante des postes (Léa gardienne ou attaquante = même duo).
      const pair = [ref(keeper), ref(attacker)].sort((x, y) =>
        x.name.localeCompare(y.name, 'fr'),
      ) as [PlayerRef, PlayerRef]
      const key = pair.map((p) => p.id).join('-')
      const duo = duos.get(key) ?? {
        key,
        players: pair,
        name: `${pair[0].name} & ${pair[1].name}`,
        games: 0,
        wins: 0,
        goals_for: 0,
        goals_against: 0,
        win_rate: 0,
        avg_for: 0,
        avg_against: 0,
        elo: season.rules.start,
        synergy: 0,
        elo_ranked: false,
        last_delta: null,
      }
      duo.games++
      duo.wins += scored > conceded ? 1 : 0
      duo.goals_for += scored
      duo.goals_against += conceded
      duos.set(key, duo)

      addPost(attackers, attacker, scored)
      addPost(keepers, keeper, conceded)
    }
  }

  // Elo des duos : clé API = ids triés, indépendante du nom.
  const ratings = new Map(
    (season.duos ?? []).map((d) => [
      d.players
        .map((p) => p.id)
        .sort((a, b) => a - b)
        .join('-'),
      d,
    ]),
  )
  const ratingOf = (d: DuoLine) =>
    ratings.get(
      d.players
        .map((p) => p.id)
        .sort((a, b) => a - b)
        .join('-'),
    )

  const finishPost = (map: Map<number, PostLine>) =>
    [...map.values()].map((l) => ({ ...l, avg: l.goals / l.games }))

  return {
    duos: [...duos.values()].map((d) => ({
      ...d,
      elo: ratingOf(d)?.elo ?? d.elo,
      synergy: ratingOf(d)?.synergy ?? 0,
      elo_ranked: ratingOf(d)?.ranked ?? false,
      last_delta: ratingOf(d)?.last_delta ?? null,
      win_rate: d.wins / d.games,
      avg_for: d.goals_for / d.games,
      avg_against: d.goals_against / d.games,
    })),
    attackers: finishPost(attackers),
    keepers: finishPost(keepers),
  }
}
