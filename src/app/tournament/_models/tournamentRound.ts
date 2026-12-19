// per player details of a Four Ball Stroke Play team round
export interface TournamentRoundPlayer {
  playerId: number;
  nick?: string;
  position: number;
  tee?: string;
  whs: number;
  courseHcp: number;
  playingHcp: number;
}

export interface TournamentRound {
  id?: number;
  courseName: string;
  tee?: string;
  scrDiff: number;
  stbGross: number;
  stbNet: number;
  strokesBrutto: number;
  strokesNetto: number;
  strokes: boolean;
  nick?: string;
  roundId?: number;
  playingHcp: number;
  hcp: number;
  courseHcp: number;
  // empty for stroke play and Texas Scramble
  players?: TournamentRoundPlayer[];
}

