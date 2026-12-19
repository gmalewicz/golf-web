import { Format } from '@/_models/format';
import { TeamSizeMode, TournamentType } from '../_models/tournamentType';
import { tournamentTypeConfig } from './tournament-type.registry';

describe('tournament type registry', () => {

  const tournament = { name: 'test', startDate: '2026/06/01', endDate: '2026/06/30' };

  it('should resolve stroke play for tournaments without a type', () => {
    const config = tournamentTypeConfig(tournament);
    expect(config.type).toBe(TournamentType.STROKE_PLAY);
    expect(config.tabs).toContain('strokePlayResults');
    expect(config.tabs).toContain('teeTime');
    expect(config.teams).toBeFalse();
    expect(config.addRoundOnBehalfRoute).toBe('/tournaments/addRound');
  });

  it('should resolve the Texas Scramble configuration', () => {
    const config = tournamentTypeConfig({ ...tournament, type: TournamentType.TEXAS_SCRAMBLE });
    expect(config.tabs).toEqual(['teamResults', 'players', 'teams', 'notifications', 'info']);
    expect(config.teams).toBeTrue();
    expect(config.notificationSorts.map(s => s.value)).toEqual([5]);
    expect(config.addRoundOnBehalfRoute).toBe('/tournaments/addTeamRound');
    expect(config.isRoundEligible(Format.TEXAS_SCRAMBLE)).toBeTrue();
    expect(config.isRoundEligible(Format.STROKE_PLAY)).toBeFalse();
  });

  it('should resolve the Four Ball Stroke Play configuration', () => {
    const config = tournamentTypeConfig({ ...tournament, type: TournamentType.FOUR_BALL_STROKE_PLAY });
    expect(config.shortLabel).toBe('FB');
    expect(config.tabs).toEqual(['teamResults', 'players', 'teams', 'notifications', 'info']);
    expect(config.teams).toBeTrue();
    expect(config.notificationSorts.map(s => s.value)).toEqual([5]);
    expect(config.addRoundOnBehalfRoute).toBe('/tournaments/addFbTeamRound');
    expect(config.isRoundEligible(Format.FOUR_BALL_STROKE_PLAY)).toBeTrue();
    expect(config.isRoundEligible(Format.TEXAS_SCRAMBLE)).toBeFalse();
    expect(config.isRoundEligible(Format.STROKE_PLAY)).toBeFalse();
    expect(config.allowances).toEqual([1, 0.9, 0.85]);
    expect(config.defaultAllowance).toBe(0.85);
    expect(config.teamSizeSelectable).toBeFalse();
    expect(config.fixedTeamSizeMode).toBe(TeamSizeMode.TWO);
    expect(config.playingHcpFields).toBeFalse();
    expect(config.teamIndex).toBeFalse();
    expect(config.roundDetails).toBe('players');
  });

  it('should keep the Texas Scramble and stroke play flags', () => {
    const texas = tournamentTypeConfig({ ...tournament, type: TournamentType.TEXAS_SCRAMBLE });
    expect([texas.teamSizeSelectable, texas.playingHcpFields, texas.teamIndex, texas.roundDetails])
      .toEqual([true, false, true, 'team']);
    expect(texas.allowances).toBeUndefined();

    const strokePlay = tournamentTypeConfig(tournament);
    expect([strokePlay.teamSizeSelectable, strokePlay.playingHcpFields, strokePlay.teamIndex])
      .toEqual([false, true, false]);
  });

  it('should fall back to stroke play for an unknown type', () => {
    expect(tournamentTypeConfig({ ...tournament, type: 99 }).type).toBe(TournamentType.STROKE_PLAY);
    expect(tournamentTypeConfig(undefined).type).toBe(TournamentType.STROKE_PLAY);
  });
});
