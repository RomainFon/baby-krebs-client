import { ensureCsrfCookie, http } from './client'
import type { LeagueGameStatus, PlayerRef, Season, SeasonDetail, User } from '@/types'

type Detail = Promise<SeasonDetail>

async function unwrap(request: Promise<{ data: { data: SeasonDetail } }>): Detail {
  return (await request).data.data
}

export async function fetchSeasons(): Promise<Season[]> {
  const { data } = await http.get<{ data: Season[] }>('/api/seasons')
  return data.data
}

export function fetchSeason(id: number): Detail {
  return unwrap(http.get(`/api/seasons/${id}`))
}

export interface SeasonPayload {
  name: string
  starts_on: string
  ends_on: string
  target_score: number
}

export function createSeason(payload: SeasonPayload): Detail {
  return unwrap(http.post('/api/seasons', payload))
}

export function updateSeason(id: number, payload: Partial<SeasonPayload>): Detail {
  return unwrap(http.patch(`/api/seasons/${id}`, payload))
}

export async function deleteSeason(id: number): Promise<void> {
  await http.delete(`/api/seasons/${id}`)
}

export interface LeagueGamePayload {
  played_on: string
  a_keeper_id: number
  a_attacker_id: number
  b_keeper_id: number
  b_attacker_id: number
  score_a: number
  score_b: number
  // Buteurs, facultatifs par côté (gardien + attaquant = points du côté).
  a_keeper_goals?: number | null
  a_attacker_goals?: number | null
  b_keeper_goals?: number | null
  b_attacker_goals?: number | null
}

// Route publique (saisie sans compte) : il faut le cookie CSRF même sans session.
export async function createLeagueGame(
  seasonId: number,
  payload: LeagueGamePayload,
): Promise<SeasonDetail> {
  await ensureCsrfCookie()
  return unwrap(http.post(`/api/seasons/${seasonId}/games`, payload))
}

export function confirmLeagueGame(id: number): Detail {
  return unwrap(http.post(`/api/league-games/${id}/confirm`))
}

export function disputeLeagueGame(id: number): Detail {
  return unwrap(http.post(`/api/league-games/${id}/dispute`))
}

export function deleteLeagueGame(id: number): Detail {
  return unwrap(http.delete(`/api/league-games/${id}`))
}

// Admin : corriger un match et/ou trancher son statut.
export function updateLeagueGame(
  id: number,
  payload: LeagueGamePayload & { status?: LeagueGameStatus },
): Detail {
  return unwrap(http.patch(`/api/league-games/${id}`, payload))
}

// ---- Comptes

export async function fetchUsers(): Promise<User[]> {
  const { data } = await http.get<{ data: User[] }>('/api/users')
  return data.data
}

export interface UserPayload {
  email: string
  is_admin?: boolean
  // Joueur existant, ou nom d'un nouveau joueur créé avec le compte.
  player_id?: number | null
  player_name?: string | null
}

export async function createUser(payload: UserPayload): Promise<User> {
  const { data } = await http.post<{ data: User }>('/api/users', payload)
  return data.data
}

export async function deleteUser(id: number): Promise<void> {
  await http.delete(`/api/users/${id}`)
}

export async function updateUser(
  id: number,
  payload: { player_id?: number | null; is_admin?: boolean },
): Promise<User> {
  const { data } = await http.patch<{ data: User }>(`/api/users/${id}`, payload)
  return data.data
}
