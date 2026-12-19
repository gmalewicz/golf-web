import { Format } from '@/_models/format';
import { Tournament } from '../_models/tournament';
import { TeamSizeMode, TournamentType } from '../_models/tournamentType';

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
  // handicap allowances selectable in the add tournament form (undefined - the type has no allowance selection)
  allowances?: number[];
  defaultAllowance?: number;
  // the team size is selected by the owner (otherwise fixedTeamSizeMode applies)
  teamSizeSelectable: boolean;
  // TeamSizeMode of a team tournament with the team size fixed by the format
  fixedTeamSizeMode?: number;
  // the owner defines the playing HCP multiplier and the max. playing HCP (stroke play)
  playingHcpFields: boolean;
  // show the indicative team index and the allowance percentages of the team players
  teamIndex: boolean;
  // expanded round of the team results: team HCP columns or the columns of each team player
  roundDetails: 'team' | 'players';
  // hint shown in the add tournament form
  tournamentInfo?: () => string;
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
    isRoundEligible: () => true,
    teamSizeSelectable: false,
    playingHcpFields: true,
    teamIndex: false,
    roundDetails: 'team'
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
    isRoundEligible: (format: number) => format === Format.TEXAS_SCRAMBLE,
    teamSizeSelectable: true,
    playingHcpFields: false,
    teamIndex: true,
    roundDetails: 'team',
    tournamentInfo: () => $localize`:@@tourType-texasInfo:Team handicap: 35% / 15% for 2 players, 30% / 20% / 10% for 3 players (from the lowest to the highest handicap).`
  },
  [TournamentType.FOUR_BALL_STROKE_PLAY]: {
    type: TournamentType.FOUR_BALL_STROKE_PLAY,
    label: $localize`:@@tourType-fourBallStrokePlay:Four Ball Stroke Play`,
    shortLabel: 'FB',
    tabs: ['teamResults', 'players', 'teams', 'notifications', 'info'],
    teams: true,
    notificationSorts: [
      { value: 5, label: 'STR Net.' }
    ],
    defaultNotificationSort: 5,
    addRoundOnBehalfRoute: '/tournaments/addFbTeamRound',
    isRoundEligible: (format: number) => format === Format.FOUR_BALL_STROKE_PLAY,
    allowances: [1, 0.9, 0.85],
    defaultAllowance: 0.85,
    teamSizeSelectable: false,
    fixedTeamSizeMode: TeamSizeMode.TWO,
    playingHcpFields: false,
    teamIndex: false,
    roundDetails: 'players',
    tournamentInfo: () => $localize`:@@tourType-fourBallInfo:Teams of 2 players. The handicap allowance is applied to the course handicap of each player; the team score of a hole is the better net score of the two players.`
  }
};

/**
 * Number of players in a team of the team size mode.
 */
export function teamSizeLabel(teamSizeMode: number | undefined): string {
  switch (teamSizeMode) {
    case TeamSizeMode.TWO:
      return $localize`:@@tourType-teamSize2:2 players`;
    case TeamSizeMode.THREE:
      return $localize`:@@tourType-teamSize3:3 players`;
    default:
      return $localize`:@@tourType-teamSizeMixed:Mixed (2 or 3 players)`;
  }
}

/**
 * Configuration of the tournament type; a missing type (tournaments created before the types) means stroke play.
 */
export function tournamentTypeConfig(tournament: Tournament | undefined): TournamentTypeConfig {
  return TOURNAMENT_TYPES[tournament?.type ?? TournamentType.STROKE_PLAY] ?? TOURNAMENT_TYPES[TournamentType.STROKE_PLAY];
}
