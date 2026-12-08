import type { LeagueGame, PlayerRef, SeasonDetail, Slot } from '@/types'
import { gameSides, rankingFor } from '@/lib/league'
import { MIN_GAMES, leagueStats } from '@/lib/leagueStats'

/**
 * Bilan de fin de saison (onglet « Bilan » de la ligue) : trophées de la
 * saison et bilan personnel de chaque joueur, calculés côté client à partir
 * des matchs qui comptent, rejoués dans l'ordre (comme l'Elo côté API).
 */

export interface PlayerSeason {
  player: PlayerRef
  rank: number | null
  rankedCount: number
  elo: number
  peak: number
  lowest: number
  games: number
  wins: number
  losses: number
  goals: number
  gamesWithGoals: number
  gamesAsAttacker: number
  gamesAsKeeper: number
  fannysGiven: number
  fannysTaken: number
  bestStreak: number
  // Match qui a rapporté / coûté le plus d'Elo.
  bestGame: GameMoment | null
  worstGame: GameMoment | null
  // Avec qui / contre qui (au moins MIN_GAMES matchs pour les % ).
  favouritePartner: Versus | null
  bestPartner: Versus | null
  nemesis: Versus | null
  favouriteVictim: Versus | null
}

export interface Versus {
  player: PlayerRef
  games: number
  wins: number
}

export interface GameMoment {
  game: LeagueGame
  delta: number
  partner: PlayerRef
  opponents: [PlayerRef, PlayerRef]
  scoreFor: number
  scoreAgainst: number
}

export interface Award {
  key: string
  emoji: string
  label: string
  winners: PlayerRef[]
  detail: string
}

/** Matchs comptés, du plus ancien au plus récent. */
function countedGames(season: SeasonDetail): LeagueGame[] {
  return season.games.filter((g) => g.counted).reverse()
}

export function playerSeasons(season: SeasonDetail): Map<number, PlayerSeason> {
  const names = new Map(season.players.map((p) => [p.id, p]))
  const ref = (id: number): PlayerRef => names.get(id) ?? { id, name: '?' }
  const minGames = season.rules.min_games
  const ranked = rankingFor(season, 'overall').filter((r) => r.count >= minGames)
  const rankOf = new Map(ranked.map((r, i) => [r.player.id, i + 1]))

  const lines = new Map<number, PlayerSeason>()
  const elo = new Map<number, number>()
  const streak = new Map<number, number>()
  const partners = new Map<number, Map<number, Versus>>()
  const opponents = new Map<number, Map<number, Versus>>()
  const versus = (
    map: Map<number, Map<number, Versus>>,
    id: number,
    other: number,
    won: boolean,
  ) => {
    const byPlayer = map.get(id) ?? new Map<number, Versus>()
    const line = byPlayer.get(other) ?? { player: ref(other), games: 0, wins: 0 }
    line.games++
    line.wins += won ? 1 : 0
    byPlayer.set(other, line)
    map.set(id, byPlayer)
  }

  for (const game of countedGames(season)) {
    const sides = gameSides(game)
    for (const slot of ['a', 'b'] as const) {
      const other: Slot = slot === 'a' ? 'b' : 'a'
      const scoreFor = game[`score_${slot}`]
      const scoreAgainst = game[`score_${other}`]
      const won = scoreFor > scoreAgainst
      const them = sides[other]
      for (const post of ['keeper', 'attacker'] as const) {
        const id = sides[slot][post]
        const partnerId = sides[slot][post === 'keeper' ? 'attacker' : 'keeper']
        const line = lines.get(id) ?? {
          player: ref(id),
          rank: rankOf.get(id) ?? null,
          rankedCount: ranked.length,
          elo: season.rules.start,
          peak: season.rules.start,
          lowest: season.rules.start,
          games: 0,
          wins: 0,
          losses: 0,
          goals: 0,
          gamesWithGoals: 0,
          gamesAsAttacker: 0,
          gamesAsKeeper: 0,
          fannysGiven: 0,
          fannysTaken: 0,
          bestStreak: 0,
          bestGame: null,
          worstGame: null,
          favouritePartner: null,
          bestPartner: null,
          nemesis: null,
          favouriteVictim: null,
        }
        const delta = game.deltas?.[id] ?? 0
        const current = (elo.get(id) ?? season.rules.start) + delta
        elo.set(id, current)
        line.peak = Math.max(line.peak, current)
        line.lowest = Math.min(line.lowest, current)

        line.games++
        if (won) line.wins++
        else line.losses++
        if (post === 'keeper') line.gamesAsKeeper++
        else line.gamesAsAttacker++
        if (scoreAgainst === 0) line.fannysGiven++
        if (scoreFor === 0) line.fannysTaken++
        const goals = game[`${slot}_${post}_goals`]
        if (goals !== null) {
          line.goals += goals
          line.gamesWithGoals++
        }

        const run = won ? (streak.get(id) ?? 0) + 1 : 0
        streak.set(id, run)
        line.bestStreak = Math.max(line.bestStreak, run)

        const moment: GameMoment = {
          game,
          delta,
          partner: ref(partnerId),
          opponents: [ref(them.keeper), ref(them.attacker)],
          scoreFor,
          scoreAgainst,
        }
        if (!line.bestGame || delta > line.bestGame.delta) line.bestGame = moment
        if (!line.worstGame || delta < line.worstGame.delta) line.worstGame = moment

        versus(partners, id, partnerId, won)
        versus(opponents, id, them.keeper, won)
        versus(opponents, id, them.attacker, won)
        lines.set(id, line)
      }
    }
  }

  // Elo final = celui du classement (l'API arrondit la somme, pas chaque gain).
  const finalElo = new Map(season.ranking.map((r) => [r.player.id, r.elo]))
  const rate = (v: Versus) => v.wins / v.games
  const pick = (items: Versus[], better: (x: Versus, y: Versus) => number) =>
    [...items].sort(better)[0] ?? null

  for (const [id, line] of lines) {
    line.elo = finalElo.get(id) ?? elo.get(id) ?? line.elo
    line.peak = Math.max(line.peak, line.elo)
    const mates = [...(partners.get(id)?.values() ?? [])]
    const foes = [...(opponents.get(id)?.values() ?? [])]
    const regularMates = mates.filter((m) => m.games >= MIN_GAMES)
    const regularFoes = foes.filter((f) => f.games >= MIN_GAMES)
    line.favouritePartner = pick(mates, (x, y) => y.games - x.games || y.wins - x.wins)
    line.bestPartner = pick(regularMates, (x, y) => rate(y) - rate(x) || y.games - x.games)
    line.nemesis = pick(regularFoes, (x, y) => rate(x) - rate(y) || y.games - x.games)
    line.favouriteVictim = pick(regularFoes, (x, y) => rate(y) - rate(x) || y.games - x.games)
    // Pas de « bête noire » qu'on bat plus d'une fois sur deux, ni de
    // « victime » qu'on ne bat pas.
    if (line.nemesis && rate(line.nemesis) >= 0.5) line.nemesis = null
    if (line.favouriteVictim && rate(line.favouriteVictim) <= 0.5) line.favouriteVictim = null
  }
  return lines
}

/** Meilleurs selon `value` (égalité parfaite = ex æquo). */
function top(lines: PlayerSeason[], value: (l: PlayerSeason) => number): PlayerSeason[] {
  if (lines.length === 0) return []
  const best = Math.max(...lines.map(value))
  return best > 0 ? lines.filter((l) => value(l) === best) : []
}

export function seasonAwards(season: SeasonDetail, lines: Map<number, PlayerSeason>): Award[] {
  const all = [...lines.values()]
  const minGames = season.rules.min_games
  const regulars = all.filter((l) => l.games >= minGames)
  const awards: Award[] = []
  const add = (
    key: string,
    emoji: string,
    label: string,
    winners: PlayerSeason[],
    detail: (l: PlayerSeason) => string,
  ) => {
    if (winners.length)
      awards.push({
        key,
        emoji,
        label,
        winners: winners.map((w) => w.player),
        detail: detail(winners[0]!),
      })
  }

  for (const [kind, emoji, label] of [
    ['attacker', '⚡', 'Meilleur attaquant'],
    ['keeper', '🧤', 'Meilleur défenseur'],
  ] as const) {
    const best = rankingFor(season, kind).filter((r) => r.count >= minGames)[0]
    if (best) {
      awards.push({
        key: kind,
        emoji,
        label,
        winners: [best.player],
        detail: `${best.value} d'Elo ${kind === 'attacker' ? 'en attaque' : 'en défense'}`,
      })
    }
  }

  const duo = leagueStats(season)
    .duos.filter((d) => d.games >= MIN_GAMES)
    .sort((x, y) => y.win_rate - x.win_rate || y.games - x.games)[0]
  if (duo) {
    awards.push({
      key: 'duo',
      emoji: '🤝',
      label: 'Duo de la saison',
      winners: duo.players,
      detail: `${Math.round(duo.win_rate * 100)} % de victoires sur ${duo.games} matchs`,
    })
  }

  add(
    'scorer',
    '⚽',
    'Meilleur buteur',
    top(all, (l) => l.goals),
    (l) => `${l.goals} buts`,
  )
  add(
    'streak',
    '🔥',
    'Série en feu',
    top(all, (l) => l.bestStreak),
    (l) => `${l.bestStreak} victoires d'affilée`,
  )
  add(
    'marathon',
    '🏃',
    "L'acharné",
    top(all, (l) => l.games),
    (l) => `${l.games} matchs joués`,
  )
  add(
    'perf',
    '💥',
    'Le casse du siècle',
    top(all, (l) => l.bestGame?.delta ?? 0),
    (l) => `+${l.bestGame!.delta} d'Elo en un match`,
  )
  add(
    'comeback',
    '📈',
    'La remontada',
    top(regulars, (l) => l.elo - l.lowest),
    (l) => `de ${l.lowest} à ${l.elo} d’Elo`,
  )
  add(
    'fanny',
    '😈',
    'Sans pitié',
    top(all, (l) => l.fannysGiven),
    (l) => `${l.fannysGiven} fannys données`,
  )
  add(
    'fannyTaken',
    '🙈',
    'Abonnement au dessous du baby',
    top(all, (l) => l.fannysTaken),
    (l) => `${l.fannysTaken} fannys prises`,
  )

  return awards
}

/** Phrase d'accroche du bilan perso, selon la place et le parcours. */
export function recapHeadline(line: PlayerSeason, start: number): string {
  const { rank, rankedCount } = line
  if (rank === 1) return 'Numéro 1 de la saison. Rien à ajouter. 👑'
  if (rank !== null && rank <= 3) return 'Sur le podium : la gloire, presque toute la gloire.'
  if (rank === null)
    return 'Pas assez de matchs pour être classé… la prochaine saison sera la bonne !'
  if (rank === rankedCount)
    return 'Dernière place : quelqu’un devait s’y coller, merci pour le sacrifice.'
  // Gros pic puis redescente, ou gros creux puis remontée (100 points d'écart).
  if (line.peak >= start + 50 && line.peak - line.elo >= 100)
    return `Un sommet à ${line.peak} d’Elo, puis la descente : la recette est à retrouver.`
  if (line.lowest <= start - 50 && line.elo - line.lowest >= 100)
    return `Un creux à ${line.lowest} d’Elo, puis la remontée jusqu’à ${line.elo} : montagnes russes !`
  if (line.wins / line.games >= 0.5)
    return 'Plus de victoires que de défaites : une saison réussie.'
  return 'Une saison pour apprendre. La revanche, c’est la saison prochaine.'
}
