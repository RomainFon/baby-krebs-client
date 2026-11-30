import type { LeagueGame, LeagueRules, PlayerRef, RankingRow, SeasonDetail, Slot } from '@/types'

/**
 * Elo des ligues, mêmes formules que l'API (App\\Services\\LeagueRatings) :
 * sert à l'aperçu « Elo en jeu » avant d'envoyer un match.
 */
export function expected(ra: number, rb: number): number {
  return 1 / (1 + 10 ** ((rb - ra) / 400))
}

/** ×1 pour une victoire d'un but, ×2 pour une fanny. */
export function margin(diff: number, target: number): number {
  return target > 1 ? 1 + (Math.abs(diff) - 1) / (target - 1) : 1
}

export interface Side {
  keeper: number
  attacker: number
}

/** Gain de chacun des 4 joueurs si le match se termine sur ce score. */
export function previewDeltas(
  season: SeasonDetail,
  a: Side,
  b: Side,
  scoreA: number,
  scoreB: number,
): Map<number, number> {
  const rows = new Map(season.ranking.map((r) => [r.player.id, r]))
  const rating = (id: number) => rows.get(id)?.elo ?? season.rules.start
  const games = (id: number) => rows.get(id)?.games ?? 0
  const k = (id: number, rules: LeagueRules) =>
    games(id) < rules.provisional_games ? rules.provisional_k : rules.k

  const strength = (s: Side) => (rating(s.keeper) + rating(s.attacker)) / 2
  const m = margin(scoreA - scoreB, season.target_score)
  const resultA = scoreA > scoreB ? 1 : 0
  const surpriseA = resultA - expected(strength(a), strength(b))

  const deltas = new Map<number, number>()
  for (const id of [a.keeper, a.attacker])
    deltas.set(id, Math.round(k(id, season.rules) * m * surpriseA))
  for (const id of [b.keeper, b.attacker])
    deltas.set(id, Math.round(k(id, season.rules) * m * -surpriseA))
  return deltas
}

export function gameSides(game: LeagueGame): Record<Slot, Side> {
  return {
    a: { keeper: game.a_keeper_id, attacker: game.a_attacker_id },
    b: { keeper: game.b_keeper_id, attacker: game.b_attacker_id },
  }
}

/** Côté d'un joueur dans un match ('a', 'b' ou null). */
export function sideOf(game: LeagueGame, playerId: number | undefined): Slot | null {
  if (playerId === undefined) return null
  const sides = gameSides(game)
  for (const slot of ['a', 'b'] as const) {
    if (sides[slot].keeper === playerId || sides[slot].attacker === playerId) return slot
  }
  return null
}

/** Le joueur peut confirmer / contester : en attente, et il est en face de celui qui a saisi. */
export function canAnswer(game: LeagueGame, playerId: number | undefined): boolean {
  const side = sideOf(game, playerId)
  return game.status === 'pending' && !game.counted && side !== null && side !== game.created_side
}

export function playerName(season: SeasonDetail, id: number): string {
  return season.players.find((p: PlayerRef) => p.id === id)?.name ?? '?'
}

export type RankingKind = 'overall' | 'attacker' | 'keeper'

/** Classement d'un poste : Elo du poste, joueurs ayant joué à ce poste. */
export function rankingFor(
  season: SeasonDetail,
  kind: RankingKind,
): (RankingRow & { value: number; count: number; winsAt: number })[] {
  return season.ranking
    .map((r) => {
      const post = kind === 'overall' ? r : r[kind]
      return { ...r, value: post.elo, count: post.games, winsAt: post.wins }
    })
    .filter((r) => r.count > 0)
    .sort((x, y) => y.value - x.value || y.count - x.count)
}

export const SEASON_STATUS_LABELS = {
  upcoming: 'À venir',
  current: 'En cours',
  finished: 'Terminée',
} as const
