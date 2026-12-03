import type { PlayerRef, Slot } from '@/types'

/**
 * Match de ligue saisi en direct (demande du 2026-12-04) : il vit seulement
 * sur le téléphone qui compte les buts (localStorage, donc gardé si on ferme
 * l'onglet) et n'est envoyé à l'API qu'à la fin, comme une saisie normale.
 * Chaque but est attribué à un joueur : le score et les buteurs en découlent.
 */

export type Post = 'keeper' | 'attacker'
export type LiveLineup = Record<`${Slot}_${Post}`, number>

export interface LiveGoal {
  slot: Slot
  post: Post
  at: string
}

export interface LiveMatch {
  seasonId: number
  target: number
  lineup: LiveLineup
  // Noms au lancement (l'écran n'a pas besoin de recharger les joueurs).
  names: Record<number, string>
  goals: LiveGoal[]
  startedAt: string
}

const KEY = 'baby-footenor:live-match'

export function loadLiveMatch(): LiveMatch | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as LiveMatch) : null
  } catch {
    return null
  }
}

export function saveLiveMatch(match: LiveMatch): void {
  localStorage.setItem(KEY, JSON.stringify(match))
}

export function clearLiveMatch(): void {
  localStorage.removeItem(KEY)
}

export function startLiveMatch(
  seasonId: number,
  target: number,
  lineup: LiveLineup,
  players: PlayerRef[],
): LiveMatch {
  const ids = Object.values(lineup)
  const match: LiveMatch = {
    seasonId,
    target,
    lineup,
    names: Object.fromEntries(players.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.name])),
    goals: [],
    startedAt: new Date().toISOString(),
  }
  saveLiveMatch(match)
  return match
}

export function liveScore(match: LiveMatch): Record<Slot, number> {
  return {
    a: match.goals.filter((g) => g.slot === 'a').length,
    b: match.goals.filter((g) => g.slot === 'b').length,
  }
}

export function goalsOf(match: LiveMatch, slot: Slot, post: Post): number {
  return match.goals.filter((g) => g.slot === slot && g.post === post).length
}

/** Côté vainqueur une fois la cible atteinte, sinon null. */
export function liveWinner(match: LiveMatch): Slot | null {
  const score = liveScore(match)
  return score.a >= match.target ? 'a' : score.b >= match.target ? 'b' : null
}

/** Même affiche, mêmes postes, compteur à zéro. */
export function rematch(match: LiveMatch): LiveMatch {
  const next = { ...match, goals: [], startedAt: new Date().toISOString() }
  saveLiveMatch(next)
  return next
}
