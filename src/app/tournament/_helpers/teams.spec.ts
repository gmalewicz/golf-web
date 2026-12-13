import { TournamentPlayer } from '../_models/tournamentPlayer';
import { TournamentResult } from '../_models/tournamentResult';
import { NEW_TEAM, TournamentTeam, UNASSIGNED } from '../_models/tournamentTeam';
import { TeamAssignmentMode, TeamSizeMode } from '../_models/tournamentType';
import { generateTeams, modifyTeams, resultPlaces, sortTeamResults, teamIndex, teamLabel, teamSizes, validateTeams } from './teams';

function players(...whs: number[]): TournamentPlayer[] {
  return whs.map((value, idx) => ({ playerId: idx + 1, nick: 'p' + (idx + 1), whs: value }));
}

function team(teamNumber: number, ...playerIds: number[]): TournamentTeam {
  return { teamNumber, players: playerIds.map(playerId => ({ playerId, nick: 'p' + playerId })) };
}

function ids(teams: TournamentTeam[]): number[][] {
  return teams.map(t => t.players.map(p => p.playerId));
}

describe('teams helpers', () => {

  it('should calculate the team sizes for each team size mode', () => {
    expect(teamSizes(5, TeamSizeMode.TWO)).toEqual([2, 2]);
    expect(teamSizes(7, TeamSizeMode.THREE)).toEqual([3, 3]);
    expect(teamSizes(6, TeamSizeMode.MIXED)).toEqual([2, 2, 2]);
    expect(teamSizes(7, TeamSizeMode.MIXED)).toEqual([3, 2, 2]);
    expect(teamSizes(1, TeamSizeMode.MIXED)).toEqual([]);
  });

  it('should keep all players in random teams', () => {
    const teams = generateTeams(players(10, 20, 30, 40, 50, 60), TeamSizeMode.TWO, TeamAssignmentMode.RANDOM);
    expect(teams.map(t => t.teamNumber)).toEqual([1, 2, 3]);
    expect(ids(teams).flat().sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('should pair the lowest with the highest handicap', () => {
    const teams = generateTeams(players(40, 10, 30, 20), TeamSizeMode.TWO, TeamAssignmentMode.HCP);
    // WHS 10 (2) + 40 (1), 20 (4) + 30 (3)
    expect(ids(teams)).toEqual([[2, 1], [4, 3]]);
  });

  it('should build balanced 3 player teams', () => {
    const teams = generateTeams(players(1, 2, 3, 4, 5, 6), TeamSizeMode.THREE, TeamAssignmentMode.HCP);
    // lowest, middle and highest of the remaining players: 1 + 4 + 6 and 2 + 3 + 5
    expect(ids(teams)).toEqual([[1, 4, 6], [2, 3, 5]]);
  });

  it('should create one 3 player team for an odd number of players in the mixed mode', () => {
    const teams = generateTeams(players(1, 2, 3, 4, 5), TeamSizeMode.MIXED, TeamAssignmentMode.HCP);
    expect(teams.map(t => t.players.length)).toEqual([3, 2]);
    expect(ids(teams).flat()).toHaveSize(5);
  });

  it('should leave the players not fitting the team size unassigned', () => {
    const teams = generateTeams(players(1, 2, 3), TeamSizeMode.TWO, TeamAssignmentMode.HCP);
    expect(ids(teams)).toEqual([[1, 3]]);
  });

  it('should swap two players between teams', () => {
    const result = modifyTeams([team(1, 1, 2), team(2, 3, 4)], { playerId: 1, swapWithPlayerId: 4 }, players(1, 2, 3, 4));
    expect(ids(result)).toEqual([[4, 2], [3, 1]]);
  });

  it('should swap an assigned with an unassigned player', () => {
    const result = modifyTeams([team(1, 1, 2)], { playerId: 5, swapWithPlayerId: 2 }, players(1, 2, 3, 4, 5));
    expect(ids(result)).toEqual([[1, 5]]);
  });

  it('should move a player to another team, a new team and out of the teams', () => {
    const all = players(1, 2, 3, 4, 5);
    let result = modifyTeams([team(1, 1, 2), team(2, 3)], { playerId: 2, targetTeam: 2 }, all);
    expect(ids(result)).toEqual([[1], [3, 2]]);

    result = modifyTeams(result, { playerId: 1, targetTeam: NEW_TEAM }, all);
    // the emptied team is removed and the teams renumbered
    expect(ids(result)).toEqual([[3, 2], [1]]);
    expect(result.map(t => t.teamNumber)).toEqual([1, 2]);

    result = modifyTeams(result, { playerId: 3, targetTeam: UNASSIGNED }, all);
    expect(ids(result)).toEqual([[2], [1]]);
  });

  it('should report unassigned players and invalid teams', () => {
    const all = players(1, 2, 3, 4, 5);

    const validation = validateTeams([team(1, 1, 2), team(2, 3)], all, TeamSizeMode.TWO);
    expect(validation.valid).toBeFalse();
    expect(validation.unassigned.map(p => p.playerId)).toEqual([4, 5]);
    expect(validation.invalidTeams).toEqual([2]);

    expect(validateTeams([], [], TeamSizeMode.TWO).valid).toBeFalse();
    expect(validateTeams([team(1, 1, 2, 3), team(2, 4, 5)], all, TeamSizeMode.MIXED).valid).toBeTrue();
    expect(validateTeams([team(1, 1, 2, 3), team(2, 4, 5)], all, TeamSizeMode.THREE).invalidTeams).toEqual([2]);
  });

  it('should calculate the indicative team index', () => {
    const all = players(20, 10, 5);

    // 10 * 35% + 20 * 15%
    expect(teamIndex(team(1, 1, 2), all)).toEqual({ index: 6.5, allowances: [15, 35] });
    // 5 * 30% + 10 * 20% + 20 * 10%
    expect(teamIndex(team(1, 1, 2, 3), all)).toEqual({ index: 5.5, allowances: [10, 20, 30] });
    expect(teamIndex(team(1, 1), all)).toBeUndefined();
  });

  it('should build the team label', () => {
    expect(teamLabel(team(1, 1, 2))).toBe('p1/p2');
    expect(teamLabel(undefined)).toBe('');
  });

  it('should share the place for equal results', () => {
    const result = (strokesNetto: number, playedRounds: number, strokeRounds = playedRounds): TournamentResult =>
      ({ playedRounds, strokeRounds, strokesNetto, strokesBrutto: 0, stbNet: 0, stbGross: 0 });

    expect(resultPlaces([result(60, 1), result(60, 1), result(65, 1), result(0, 1, 0), result(0, 1, 0)], 0))
      .toEqual([1, 1, 3, 4, 4]);
    // the team below the best rounds does not share the place with the complete one
    expect(resultPlaces([result(130, 2), result(130, 1)], 2)).toEqual([1, 2]);
  });

  it('should rank the team results like the backend and keep the input order', () => {
    const result = (id: number, strokesNetto: number, playedRounds: number, strokeRounds = playedRounds): TournamentResult =>
      ({ id, playedRounds, strokeRounds, strokesNetto, strokesBrutto: 0, stbNet: 0, stbGross: 0 });
    const results = [result(1, 0, 1, 0), result(2, 70, 1), result(3, 60, 1), result(4, 100, 2), result(5, 65, 2), result(6, 130, 3)];

    expect(sortTeamResults(results, 0).map(r => r.id)).toEqual([3, 5, 2, 4, 6, 1]);
    // the teams with less than 2 rounds are ranked after the complete ones, the team without a stroke round is last
    expect(sortTeamResults(results, 2).map(r => r.id)).toEqual([5, 4, 6, 3, 2, 1]);
    expect(results.map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
