import { Format } from '@/_models/format';
import { Tournament } from '../_models/tournament';
import { TournamentType } from '../_models/tournamentType';

export type TournamentTab = 'strokePlayResults' | 'teamResults' | 'players' | 'teams' | 'teeTime' | 'notifications' | 'info';

export interface NotificationSort {
  value: number;
  label: string;
}

/**
 * Type specific behaviour of a tournament on the frontend. A new tournament format requires a new entry here
 * (and the corresponding backend handler) instead of conditions spread over the components.
 */
export interface TournamentTypeConfig {
  type: number;
  label: string;
  // abbreviation used in compact views such as the tournament list
  shortLabel: string;
  tabs: TournamentTab[];
  // the tournament is played by teams defined in the Teams tab
  teams: boolean;
  notificationSorts: NotificationSort[];
  defaultNotificationSort: number;
  // route of the screen used to enter a round on behalf
  addRoundOnBehalfRoute: string;
  // format of the rounds that can be added to the tournament
  isRoundEligible: (format: number) => boolean;
}

export const TOURNAMENT_TYPES: Record<number, TournamentTypeConfig> = {
  [TournamentType.STROKE_PLAY]: {
    type: TournamentType.STROKE_PLAY,
    label: $localize`:@@tourType-strokePlay:Stroke play`,
    shortLabel: 'SP',
    tabs: ['strokePlayResults', 'players', 'teeTime', 'notifications', 'info'],
    teams: false,
    notificationSorts: [
      { value: 1, label: 'STB Net.' },
      { value: 2, label: 'STB' },
      { value: 3, label: 'STR Net.' },
      { value: 4, label: 'STR' }
    ],
    defaultNotificationSort: 3,
    addRoundOnBehalfRoute: '/tournaments/addRound',
    isRoundEligible: () => true
  },
  [TournamentType.TEXAS_SCRAMBLE]: {
    type: TournamentType.TEXAS_SCRAMBLE,
    label: $localize`:@@tourType-texasScramble:Texas Scramble`,
    shortLabel: 'TS',
    tabs: ['teamResults', 'players', 'teams', 'notifications', 'info'],
    teams: true,
    notificationSorts: [
      { value: 5, label: 'STR Net.' }
    ],
    defaultNotificationSort: 5,
    addRoundOnBehalfRoute: '/tournaments/addTeamRound',
    isRoundEligible: (format: number) => format === Format.TEXAS_SCRAMBLE
  }
};

/**
 * Configuration of the tournament type; a missing type (tournaments created before the types) means stroke play.
 */
export function tournamentTypeConfig(tournament: Tournament | undefined): TournamentTypeConfig {
  return TOURNAMENT_TYPES[tournament?.type ?? TournamentType.STROKE_PLAY] ?? TOURNAMENT_TYPES[TournamentType.STROKE_PLAY];
}
