export interface TournamentTeamPlayer {
  playerId: number;
  nick?: string;
}

export interface TournamentTeam {
  id?: number;
  teamNumber: number;
  players: TournamentTeamPlayer[];
}

export interface TournamentTeams {
  finalized: boolean;
  teamSizeMode?: number;
  teams: TournamentTeam[];
}

// modification of the draft teams: swap two players or move a player to a team (0 - a new team, -1 - unassigned)
export interface TeamModification {
  playerId: number;
  swapWithPlayerId?: number;
  targetTeam?: number;
}

export const NEW_TEAM = 0;
export const UNASSIGNED = -1;

export interface TeamRoundPlayerTee {
  playerId: number;
  teeId: number;
  // Four Ball Stroke Play: 18 strokes of the player (16 means the ball has been picked up)
  strokes?: number[];
  pats?: number[];
  penalties?: number[];
}

export interface TeamRound {
  courseId: number;
  // Texas Scramble: the team strokes, 16 means the ball has been picked up
  strokes?: number[];
  playerTees: TeamRoundPlayerTee[];
}
