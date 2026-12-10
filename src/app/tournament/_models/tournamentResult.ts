import { TournamentRound } from './tournamentRound';
import { Player } from '@/_models';
import { Tournament } from '.';
import { TournamentTeam } from './tournamentTeam';


export interface TournamentResult {
  id?: number;
  playedRounds: number;
  // stroke play result
  player?: Player;
  // team result (Texas Scramble)
  team?: TournamentTeam;
  strokesBrutto: number;
  strokesNetto: number;
  tournament?: Tournament;
  stbNet: number;
  stbGross: number;
  tournamentRounds?: TournamentRound[];
  strokeRounds: number;
}

