import { TEXAS_SCRAMBLE_ALLOWANCES } from '@/_helpers/texas-scramble.routines';
import { TournamentPlayer } from '../_models/tournamentPlayer';
import { TournamentResult } from '../_models/tournamentResult';
import { NEW_TEAM, TeamModification, TournamentTeam, UNASSIGNED } from '../_models/tournamentTeam';
import { TeamAssignmentMode, TeamSizeMode } from '../_models/tournamentType';

export interface TeamsValidation {
  // tournament players not assigned to any team
  unassigned: TournamentPlayer[];
  // numbers of the teams with a number of players not allowed by the team size mode
  invalidTeams: number[];
  valid: boolean;
}

export interface TeamIndex {
  // allowances applied to the WHS of the players, indicative only - the team handicap depends on the tees
  index: number;
  // percentage applied to each player [same order as the team players]
  allowances: number[];
}

export function allowedTeamSizes(sizeMode: number | undefined): number[] {
  switch (sizeMode) {
    case TeamSizeMode.TWO:
      return [2];
    case TeamSizeMode.THREE:
      return [3];
    case TeamSizeMode.MIXED:
      return [2, 3];
    default:
      return [];
  }
}

export function maxTeamSize(sizeMode: number | undefined): number {
  return Math.max(0, ...allowedTeamSizes(sizeMode));
}

/**
 * Sizes of the teams generated for the number of players. Mixed: as many 2 player teams as possible and one
 * 3 player team when the number of players is odd. Players that do not fit stay unassigned.
 */
export function teamSizes(noOfPlayers: number, sizeMode: number | undefined): number[] {

  switch (sizeMode) {
    case TeamSizeMode.TWO:
      return new Array(Math.floor(noOfPlayers / 2)).fill(2);
    case TeamSizeMode.THREE:
      return new Array(Math.floor(noOfPlayers / 3)).fill(3);
    case TeamSizeMode.MIXED:
      if (noOfPlayers < 2) {
        return [];
      }
      return noOfPlayers % 2 === 1 ?
        [3, ...new Array((noOfPlayers - 3) / 2).fill(2)] :
        new Array(noOfPlayers / 2).fill(2);
    default:
      return [];
  }
}

/**
 * Generates the teams. Random: shuffled players. By handicap (balanced): players ordered by WHS, a 2 player team
 * takes the lowest and the highest remaining handicap, a 3 player team the lowest, the middle and the highest one.
 */
export function generateTeams(players: TournamentPlayer[],
                              sizeMode: number | undefined,
                              assignment: number,
                              random: () => number = Math.random): TournamentTeam[] {

  const sizes = teamSizes(players.length, sizeMode);

  if (assignment === TeamAssignmentMode.HCP) {
    const remaining = [...players].sort((p1, p2) => p1.whs - p2.whs);
    return sizes.map((size, idx) => {
      const members = [remaining.shift()!];
      if (size === 3) {
        members.push(remaining.splice(Math.floor((remaining.length - 1) / 2), 1)[0]);
      }
      members.push(remaining.pop()!);
      return toTeam(idx + 1, members);
    });
  }

  const shuffled = shuffle([...players], random);
  let start = 0;
  return sizes.map((size, idx) => {
    const team = toTeam(idx + 1, shuffled.slice(start, start + size));
    start += size;
    return team;
  });
}

/**
 * Applies the modification and returns new teams: swap two players (also an assigned with an unassigned one),
 * or move a player to a team, a new team or out of the teams. Empty teams are removed and the teams renumbered.
 */
export function modifyTeams(teams: TournamentTeam[],
                            modification: TeamModification,
                            players: TournamentPlayer[]): TournamentTeam[] {

  let result = teams.map(team => ({ ...team, players: [...team.players] }));
  const player = toTeamPlayer(players.find(p => p.playerId === modification.playerId) ??
    { playerId: modification.playerId, nick: '', whs: 0 });

  if (modification.swapWithPlayerId !== undefined) {

    const other = toTeamPlayer(players.find(p => p.playerId === modification.swapWithPlayerId) ??
      { playerId: modification.swapWithPlayerId, nick: '', whs: 0 });
    result = result.map(team => ({
      ...team,
      players: team.players.map(p => {
        if (p.playerId === player.playerId) {
          return other;
        }
        return p.playerId === other.playerId ? player : p;
      })
    }));

  } else if (modification.targetTeam !== undefined) {

    result = result.map(team => ({ ...team, players: team.players.filter(p => p.playerId !== player.playerId) }));

    if (modification.targetTeam === NEW_TEAM) {
      result.push({ teamNumber: result.length + 1, players: [player] });
    } else if (modification.targetTeam !== UNASSIGNED) {
      result.find(team => team.teamNumber === modification.targetTeam)?.players.push(player);
    }
  }

  return result
    .filter(team => team.players.length > 0)
    .map((team, idx) => ({ ...team, teamNumber: idx + 1 }));
}

/**
 * Problems blocking the finalization: unassigned players, teams with a not allowed number of players, no teams.
 */
export function validateTeams(teams: TournamentTeam[],
                              players: TournamentPlayer[],
                              sizeMode: number | undefined): TeamsValidation {

  const assigned = new Set(teams.flatMap(team => team.players.map(p => p.playerId)));
  const unassigned = players.filter(p => !assigned.has(p.playerId));
  const sizes = allowedTeamSizes(sizeMode);
  const invalidTeams = teams.filter(team => !sizes.includes(team.players.length)).map(team => team.teamNumber);

  return {
    unassigned,
    invalidTeams,
    valid: teams.length > 0 && unassigned.length === 0 && invalidTeams.length === 0
  };
}

/**
 * Indicative team index: the Texas Scramble allowances applied to the WHS from the lowest to the highest one,
 * players with the same WHS are ordered by their position in the team.
 */
export function teamIndex(team: TournamentTeam, players: TournamentPlayer[]): TeamIndex | undefined {

  const weights = TEXAS_SCRAMBLE_ALLOWANCES[team.players.length];
  if (weights === undefined) {
    return undefined;
  }

  const whs = team.players.map(member => players.find(p => p.playerId === member.playerId)?.whs ?? 0);
  const ordered = whs.map((_, idx) => idx).sort((i1, i2) => whs[i1] - whs[i2] || i1 - i2);
  const allowances = whs.map((_, idx) => weights[ordered.indexOf(idx)]);
  const index = Math.round(whs.reduce((sum, value, idx) => sum + value * allowances[idx] / 100, 0) * 10) / 10;

  return { index, allowances };
}

/**
 * Team label used in the results: player nicks separated with a slash.
 */
export function teamLabel(team: TournamentTeam | undefined): string {
  return team?.players.map(p => p.nick).join('/') ?? '';
}

/**
 * Ranking order of the team results, the same as on the backend: teams with a counting round first; for
 * bestRounds > 0 the teams that played at least bestRounds rounds first; then Strokes Net ascending and more played
 * rounds. Teams below bestRounds are ordered by played rounds first. The input list is not modified.
 */
export function sortTeamResults(results: TournamentResult[], bestRounds: number | undefined): TournamentResult[] {

  const limit = bestRounds ?? 0;
  const incomplete = (result: TournamentResult) => limit > 0 && result.playedRounds < limit;

  return [...results].sort((r1, r2) => {
    const noStroke = Number(r1.strokeRounds === 0) - Number(r2.strokeRounds === 0);
    if (noStroke !== 0) {
      return noStroke;
    }
    const belowLimit = Number(incomplete(r1)) - Number(incomplete(r2));
    if (belowLimit !== 0) {
      return belowLimit;
    }
    if (incomplete(r1)) {
      return r2.playedRounds - r1.playedRounds || r1.strokesNetto - r2.strokesNetto;
    }
    return r1.strokesNetto - r2.strokesNetto || r2.playedRounds - r1.playedRounds;
  });
}

/**
 * Places of the results in the ranking order (see sortTeamResults); results with the same Strokes Net in the same
 * group (with or without a counting round, below the number of best rounds) share the place.
 */
export function resultPlaces(results: TournamentResult[], bestRounds: number | undefined): number[] {

  const key = (result: TournamentResult) => {
    const incomplete = (bestRounds ?? 0) > 0 && result.playedRounds < bestRounds!;
    return [result.strokeRounds === 0, incomplete, incomplete ? result.playedRounds : 0, result.strokesNetto].join('|');
  };

  const places: number[] = [];
  results.forEach((result, idx) => {
    places.push(idx > 0 && key(result) === key(results[idx - 1]) ? places[idx - 1] : idx + 1);
  });
  return places;
}

function toTeam(teamNumber: number, players: TournamentPlayer[]): TournamentTeam {
  return { teamNumber, players: players.map(toTeamPlayer) };
}

function toTeamPlayer(player: TournamentPlayer): { playerId: number; nick: string } {
  return { playerId: player.playerId, nick: player.nick };
}

function shuffle<T>(array: T[], random: () => number): T[] {

  for (let idx = array.length - 1; idx > 0; idx--) {
    const swapIdx = Math.floor(random() * (idx + 1));
    [array[idx], array[swapIdx]] = [array[swapIdx], array[idx]];
  }
  return array;
}
