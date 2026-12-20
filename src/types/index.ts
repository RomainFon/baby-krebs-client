export interface User {
  id: number
  name: string
  email: string
  // Admin : gère tournois, joueurs, saisons et comptes. Sinon simple joueur.
  is_admin: boolean
  // Dernière ouverture du site connecté (ISO), null si jamais.
  last_seen_at: string | null
  // Joueur rattaché au compte par l'admin (null pour un admin qui ne joue pas).
  player: PlayerRef | null
}

export type TournamentStatus = 'draft' | 'groups' | 'bracket' | 'finished'
export type Stage = 'group' | 'winner' | 'loser' | 'final'
export type Slot = 'a' | 'b'

export interface TournamentSummary {
  id: number
  name: string
  status: TournamentStatus
  group_count: number
  wb_per_group: number
  lb_per_group: number
  target_score: number
  teams_count: number
  games_total: number
  games_played: number
  starts_at: string | null
  champion: {
    id: number
    name: string
    short_name: string
    color: string | null
    logo_url: string | null
    players: [string, string]
  } | null
  created_at: string
}

export interface PlayerRef {
  id: number
  name: string
}

export interface Team {
  id: number
  name: string
  // Diminutif saisi, sinon initiales calculées par l'API ("CQP").
  short_name: string
  // Couleur de l'écusson (#rrggbb) et logo optionnel (URL relative).
  color: string | null
  logo_url: string | null
  pool_id: number | null
  players: [PlayerRef, PlayerRef]
}

export interface StandingRow {
  team_id: number
  rank: number
  played: number
  wins: number
  losses: number
  goals_for: number
  goals_against: number
  goal_diff: number
}

export interface Pool {
  id: number
  name: string
  standings: StandingRow[]
}

export interface Game {
  id: number
  number: number
  stage: Stage
  pool_id: number | null
  round: number
  position: number
  team_a_id: number | null
  team_b_id: number | null
  // Format du match : BO1 (défaut), BO3 ou BO5.
  best_of: BestOf
  // BO1 : points. BO3/BO5 : manches gagnées (points dans `sets`).
  score_a: number | null
  score_b: number | null
  // BO3/BO5 : points de chaque manche jouée (null en BO1).
  sets: GameSet[] | null
  // Gardien de chaque équipe (facultatif, saisi avec le score).
  keeper_a_id: number | null
  keeper_b_id: number | null
  scheduled_at: string | null
  played_at: string | null
  // Place qualificative "A:1" (1er de la poule A), avant la fin des poules.
  seed_a: string | null
  seed_b: string | null
  winner_to_game_id: number | null
  winner_to_slot: Slot | null
  loser_to_game_id: number | null
  loser_to_slot: Slot | null
  // Buteurs (facultatif) : buts de chaque joueur dans ce match.
  goals: GameGoal[]
}

export type BestOf = 1 | 3 | 5

export interface GameSet {
  a: number
  b: number
  // Gardien de chaque équipe dans la manche (peut changer d'une manche à l'autre).
  keeper_a_id: number | null
  keeper_b_id: number | null
}

export interface GameGoal {
  player_id: number
  // Manche (1 en BO1) : les buteurs se saisissent manche par manche.
  manche: number
  goals: number
}

export interface TournamentDetail extends TournamentSummary {
  // Règlement en texte libre (titres "# ", listes "- ").
  rules: string | null
  teams: Team[]
  pools: Pool[]
  games: Game[]
}

export interface PlayerStats {
  played: number
  wins: number
  losses: number
  goals_for: number
  goals_against: number
  goal_diff: number
  win_rate: number
  tournaments: number
  titles: number
  fannys_given: number
  fannys_taken: number
  // Buts marqués par le joueur lui-même (matchs avec buteurs saisis).
  goals_scored: number
  games_with_goals: number
  // Matchs joués comme gardien et buts encaissés dans ces matchs.
  games_as_keeper: number
  goals_conceded_as_keeper: number
  // Postes déduits du gardien saisi : gardien = défenseur, coéquipier = attaquant.
  wins_as_keeper: number
  keeper_win_rate: number
  games_as_attacker: number
  wins_as_attacker: number
  attacker_win_rate: number
  goals_scored_as_attacker: number
  games_with_goals_as_attacker: number
  goals_scored_as_keeper: number
  games_with_goals_as_keeper: number
}

export interface PlayerWithStats extends PlayerRef {
  stats: PlayerStats
}

export interface PlayerDetail extends PlayerWithStats {
  teams: {
    id: number
    name: string
    tournament_id: number
    tournament_name: string
    tournament_status: TournamentStatus
    partner: PlayerRef
  }[]
  partners: (PlayerRef & { played: number; wins: number })[]
  // Matchs tous confondus (tournois + ligue), du plus récent au plus ancien.
  games: PlayerGame[]
  // Bilan par saison de ligue, la plus récente d'abord.
  league_seasons: PlayerLeagueSeason[]
}

export interface PlayerTournamentGame {
  kind: 'tournament'
  id: number
  number: number
  stage: Stage
  tournament_id: number
  tournament_name: string
  team_name: string
  opponent_name: string
  score_for: number
  score_against: number
  best_of: BestOf
  // BO3/BO5 : manches vues du joueur, [pour, contre].
  sets: [number, number][] | null
  goals_scored: number | null
  // Gardien de son équipe dans ce match (null si non saisi).
  keeper: boolean | null
  // BO3/BO5 : nombre de manches jouées comme gardien (null en BO1).
  keeper_manches: number | null
  played_at: string | null
}

export interface PlayerLeagueGame {
  kind: 'league'
  id: number
  season_id: number
  season_name: string | null
  partner_name: string
  // « Hugo & Zoé »
  opponent_name: string
  score_for: number
  score_against: number
  goals_scored: number | null
  keeper: boolean
  elo_delta: number | null
  played_at: string
}

export type PlayerGame = PlayerTournamentGame | PlayerLeagueGame

export interface PlayerLeagueSeason {
  id: number
  name: string
  status: SeasonStatus
  starts_on: string
  ends_on: string
  // Place au classement Elo général (null : moins de matchs que le minimum).
  rank: number | null
  ranked_count: number
  elo: number
  games: number
  wins: number
  // Courbe : Elo de départ, record, et Elo général après chaque match.
  start: number
  peak: number
  history: { played_on: string; elo: number }[]
}

export interface GlobalStats {
  games_played: number
  best_player: PlayerWithStats | null
  worst_player: PlayerWithStats | null
  top_scorer: PlayerWithStats | null
  // Gardien qui encaisse le plus par match (à défaut : l'équipe).
  leakiest: PlayerWithStats | null
  // Gardien qui encaisse le moins par match (null si aucun gardien saisi).
  best_keeper: PlayerWithStats | null
  most_titles: PlayerWithStats | null
  // Le plus de matchs joués (tournois + ligue, comme toutes ces stats).
  most_games: PlayerWithStats | null
  fanny_victim: PlayerWithStats | null
  min_games_for_ranking: number
}

// ---- Ligues (saisons, matchs 2 contre 2 à coéquipiers libres, Elo)

export type SeasonStatus = 'upcoming' | 'current' | 'finished'
export type LeagueGameStatus = 'pending' | 'confirmed' | 'disputed'

export interface Season {
  id: number
  name: string
  starts_on: string
  ends_on: string
  target_score: number
  status: SeasonStatus
  games_count: number
}

export interface PostRating {
  elo: number
  games: number
  wins: number
}

export interface RankingRow {
  player: PlayerRef
  elo: number
  games: number
  wins: number
  losses: number
  goals_for: number
  goals_against: number
  last_delta: number | null
  // Buts perso, comptés sur les matchs où les buteurs sont saisis.
  goals: number
  games_with_goals: number
  goals_as_keeper: number
  goals_as_attacker: number
  attacker: PostRating
  keeper: PostRating
  // Au moins `rules.min_games` matchs (sinon « en placement »).
  ranked: boolean
}

export interface LeagueGame {
  id: number
  played_on: string
  a_keeper_id: number
  a_attacker_id: number
  b_keeper_id: number
  b_attacker_id: number
  score_a: number
  score_b: number
  // Buts de chaque joueur (null : buteurs non saisis pour ce côté).
  a_keeper_goals: number | null
  a_attacker_goals: number | null
  b_keeper_goals: number | null
  b_attacker_goals: number | null
  status: LeagueGameStatus
  // Compte pour l'Elo : confirmé, ou validé faute de réponse au bout de 48 h.
  counted: boolean
  // Validation automatique ; null pour une saisie anonyme (jamais toute seule).
  auto_confirm_at: string | null
  // Saisi sans compte (ou par un compte hors du match) : un des 4 doit confirmer.
  anonymous: boolean
  // Côté de celui qui a saisi : l'autre côté confirme (null : admin hors match).
  created_side: Slot | null
  created_by_name: string | null
  // Gain Elo de chaque joueur ({player_id: delta}), null s'il ne compte pas.
  deltas: Record<string, number> | null
}

export interface LeagueRules {
  start: number
  k: number
  provisional_k: number
  provisional_games: number
  min_games: number
  auto_confirm_hours: number
}

/** Elo d'un duo (2 joueurs quel que soit le poste), calculé par l'API. */
export interface DuoRating {
  players: [PlayerRef, PlayerRef]
  elo: number
  games: number
  wins: number
  losses: number
  goals_for: number
  goals_against: number
  last_delta: number | null
  // Elo du duo − moyenne de l'Elo général de ses 2 joueurs.
  synergy: number
  ranked: boolean
}

export interface SeasonDetail extends Season {
  ranking: RankingRow[]
  duos: DuoRating[]
  players: PlayerRef[]
  games: LeagueGame[]
  rules: LeagueRules
}
