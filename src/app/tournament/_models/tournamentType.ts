export const TournamentType = {
  STROKE_PLAY: 0,
  TEXAS_SCRAMBLE: 1,
  FOUR_BALL_STROKE_PLAY: 2
} as const;

export type TournamentType = (typeof TournamentType)[keyof typeof TournamentType];

// number of players in a team of a team tournament
export const TeamSizeMode = {
  TWO: 1,
  THREE: 2,
  MIXED: 3
} as const;

export type TeamSizeMode = (typeof TeamSizeMode)[keyof typeof TeamSizeMode];

// automatic team generation
export const TeamAssignmentMode = {
  RANDOM: 1,
  HCP: 2
} as const;
