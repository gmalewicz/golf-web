import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AlertService, HttpService } from '@/_services';
import { alertServiceStub } from '@/_helpers/test.helper';
import { teeTypes } from '@/_models/tee';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { TournamentHttpService } from '../_services';
import { TournamentTeam, TournamentType } from '../_models';
import { AddFbTeamRoundComponent } from './add-fb-team-round.component';

describe('AddFbTeamRoundComponent', () => {
  let component: AddFbTeamRoundComponent;
  let fixture: ComponentFixture<AddFbTeamRoundComponent>;
  let tournamentHttpService: TournamentHttpService;
  let httpService: HttpService;

  const tournament = { id: 1, name: 'Four Ball Cup', startDate: '2026/06/01', endDate: '2026/06/30',
    type: TournamentType.FOUR_BALL_STROKE_PLAY, teamsFinalized: true, playHcpMultiplayer: 0.85 };
  const course = { id: 3, name: 'Test course', par: 72 };
  const team: TournamentTeam = { id: 7, teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }, { playerId: 2, nick: 'Gosia' }] };
  // the stroke index of a hole is its number
  const holes = Array.from({ length: 18 }, (_, idx) => ({ number: idx + 1, par: 4, si: idx + 1 }));

  const setup = (data: unknown) => {
    history.pushState({ data }, '');
    spyOn(httpService, 'getHoles').and.returnValue(of(holes));
    spyOn(httpService, 'getTees').and.returnValue(of([
      { id: 10, tee: 'yellow', teeType: teeTypes.TEE_TYPE_18, sex: false, cr: 72, sr: 113 },
      { id: 11, tee: 'red', teeType: teeTypes.TEE_TYPE_18, sex: true, cr: 70, sr: 120 },
      { id: 12, tee: 'yellow 9', teeType: teeTypes.TEE_TYPE_FIRST_9, sex: false, cr: 36, sr: 113 }
    ]));
    spyOn(tournamentHttpService, 'getTeams').and.returnValue(of({ finalized: true, teamSizeMode: 1, teams: [team] }));
    spyOn(tournamentHttpService, 'getTournamentPlayers').and.returnValue(of([
      { playerId: 1, nick: 'Greg', whs: 12, sex: false }, { playerId: 2, nick: 'Gosia', whs: 20, sex: true }
    ]));
    fixture = TestBed.createComponent(AddFbTeamRoundComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const selectTeam = () => {
    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
  };

  const fill = (player: number, value: string, overrides: Record<number, string> = {}) =>
    component.scores.update(scores => scores.map((score, idx) =>
      idx === player ? score.map((_, hole) => overrides[hole] ?? value) : score));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddFbTeamRoundComponent, BrowserAnimationsModule],
      providers: [
        { provide: AlertService, useValue: alertServiceStub },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter([])
      ]
    }).compileComponents();
    tournamentHttpService = TestBed.inject(TournamentHttpService);
    httpService = TestBed.inject(HttpService);
  });

  it('should offer the 18 holes tees matching the player sex', () => {
    setup({ tournament, course });
    expect(component.teeOptions(1).map(t => t.id)).toEqual([10]);
    expect(component.teeOptions(2).map(t => t.id)).toEqual([11]);
  });

  it('should require the team, the tee of each player and all holes of both players', () => {
    setup({ tournament, course });
    const error = spyOn(alertServiceStub, 'error');

    expect(component.buildTeamRound()).toBeUndefined();

    selectTeam();
    expect(component.buildTeamRound()).toBeUndefined();

    fill(0, '5');
    expect(component.buildTeamRound()).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(3);

    fill(1, '6');
    expect(component.buildTeamRound()).toBeDefined();
  });

  it('should show the playing handicaps and the team net result of the round', () => {
    setup({ tournament, course });
    selectTeam();
    fill(0, '5');
    fill(1, '6');
    fixture.detectChanges();

    // 12 * 0.85 = 10.2 and 20 * 120 / 113 - 2 = 19.24 * 0.85 = 16.35
    expect(component.playingHcps()).toEqual([10, 16]);
    expect(component.holeHcp()[0].filter(hcp => hcp === 1)).toHaveSize(10);
    expect(component.holeHcp()[1].filter(hcp => hcp === 1)).toHaveSize(16);
    expect(component.teamResult().total).toBe(80);

    const netCells = [...fixture.nativeElement.querySelectorAll('#fbTeamNet th.center')].map((cell: HTMLElement) => cell.textContent?.trim());
    expect(netCells).toEqual(['36', '44', '80']);
    expect(fixture.nativeElement.querySelector('#fbPlayingHcp0').textContent.trim()).toBe('(10)');
    expect(fixture.nativeElement.querySelector('#fbPlayingHcp1').textContent.trim()).toBe('(16)');
    expect(fixture.nativeElement.querySelector('.golf-red')).toBeNull();
    expect(fixture.nativeElement.querySelector('#fbPlayer0 .highlightHcp')).toBeNull();
  });

  it('should keep the team net blank until both playing handicaps are known', () => {
    setup({ tournament, course });
    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    fill(0, '5');
    fill(1, '6');
    fixture.detectChanges();

    expect(component.holeNet(0)).toBe('');
    expect(component.hasTeamResult()).toBeFalse();

    component.onTeeChange(2, 11);
    fixture.detectChanges();

    expect(component.holeNet(0)).not.toBe('');
    expect(component.hasTeamResult()).toBeTrue();
  });

  it('should show x for a hole on which both players picked up the ball and not count it', () => {
    setup({ tournament, course });
    selectTeam();
    fill(0, '5', { 0: 'x' });
    fill(1, '6', { 0: 'x' });
    fixture.detectChanges();

    expect(component.holeNet(0)).toBe('x');
    expect(component.holeNet(1)).toBe('4');
    expect(component.teamResult().total).toBe(76);
    expect(component.totals()[0].first9).toBe(-1);
  });

  it('should post the strokes of each player with the tee of the player', () => {
    setup({ tournament, course });
    const add = spyOn(tournamentHttpService, 'addTeamRoundOnBehalf').and.callThrough();

    selectTeam();
    fill(0, '5', { 17: 'x' });
    fill(1, '6');
    component.submit();

    expect(add).toHaveBeenCalledWith(1, 7, {
      courseId: 3,
      playerTees: [
        { playerId: 1, teeId: 10, strokes: [...new Array(17).fill(5), 16] },
        { playerId: 2, teeId: 11, strokes: new Array(18).fill(6) }
      ]
    });
    expect(component.addedRounds()).toHaveSize(1);
    expect(component.addedRounds()[0].team).toBe('Greg/Gosia');
    expect(component.playingHcpLabel(component.addedRounds()[0].tournamentRound)).toBe('9 / 19');
    // the form is cleared for the next team
    expect(component.teamId()).toBeUndefined();
    expect(component.scores()[0][0]).toBe('');
  });

  it('should enter the strokes of each player of a team of 3 players', () => {
    setup({ tournament, course });
    const team3: TournamentTeam = { id: 8, teamNumber: 2, players: [...team.players, { playerId: 3, nick: 'Ola' }] };
    component.teams.set([team3]);
    component.players.update(players => [...players, { playerId: 3, nick: 'Ola', whs: 30, sex: false } as typeof players[0]]);
    const add = spyOn(tournamentHttpService, 'addTeamRoundOnBehalf').and.callThrough();

    component.onTeamChange(8);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
    component.onTeeChange(3, 10);
    fill(0, '5');
    fill(1, '6');
    expect(component.buildTeamRound()).toBeUndefined();
    // player 3 (playing hcp 26 = 2 strokes on hole 1) has the strictly lowest net on hole 1: 3 - 2 = 1 < 5 - 1 = 4 and 6 - 1 = 5
    fill(2, '7', { 0: '3' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#fbPlayer2')).toBeTruthy();
    expect(component.playingHcps()).toEqual([10, 16, 26]);
    expect(component.holeHcp()).toHaveSize(3);
    expect(component.holeHcp()[2][0]).toBe(2);
    expect(component.holeNet(0)).toBe('1');
    // 80 of the team of 2 players minus the 3 strokes gained on hole 1
    expect(component.teamResult().total).toBe(77);

    component.submit();
    expect(add.calls.mostRecent().args[2].playerTees).toHaveSize(3);
    expect(add.calls.mostRecent().args[2].playerTees![2]).toEqual({ playerId: 3, teeId: 10, strokes: [3, ...new Array(17).fill(7)] });
  });

  it('should clear the scores when another team is selected', () => {
    setup({ tournament, course });
    const team3: TournamentTeam = { id: 8, teamNumber: 2, players: [...team.players, { playerId: 3, nick: 'Ola' }] };
    const other3: TournamentTeam = { id: 9, teamNumber: 3, players: [...team.players, { playerId: 4, nick: 'Ela' }] };
    component.teams.set([team, team3, other3]);

    component.onTeamChange(8);
    fill(0, '5');
    fill(1, '6');
    fill(2, '7');
    component.onTeamChange(7);
    component.onTeamChange(9);

    expect(component.scores().flat().every(s => s === '')).toBeTrue();
    expect(component.playerTees()).toEqual({});
  });

  it('should keep the entry when the round is rejected', () => {
    setup({ tournament, course });
    spyOn(tournamentHttpService, 'addTeamRoundOnBehalf').and.returnValue(throwError(() => new Error('rejected')));

    selectTeam();
    fill(0, '5');
    fill(1, '6');
    component.submit();

    expect(component.submitted()).toBeFalse();
    expect(component.teamId()).toBe(7);
    expect(component.scores()[1][0]).toBe('6');
  });

  it('should total the holes typed in the score inputs of each player', () => {
    setup({ tournament, course });
    selectTeam();
    fixture.detectChanges();
    const type = (player: number, idx: number, value: string) => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('#hl' + player + '_' + idx);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    for (let idx = 0; idx < 18; idx++) {
      type(0, idx, idx < 9 ? '4' : '5');
      type(1, idx, '6');
    }
    fixture.detectChanges();

    const totals = (row: string) => [...fixture.nativeElement.querySelectorAll(row + ' th.center')]
      .map((cell: HTMLElement) => cell.textContent?.trim());
    expect(totals('#fbPlayer0')).toEqual(['36', '45', '81']);
    expect(totals('#fbPlayer1')).toEqual(['54', '54', '108']);
  });

  it('should reject an invalid hole score', () => {
    setup({ tournament, course });
    const box = document.createElement('input');
    box.value = '17';
    component.onKey(box, 1, 0);
    expect(box.value).toBe('');
    expect(component.scores()[1][0]).toBe('');

    box.value = '4';
    component.onKey(box, 1, 0);
    expect(component.scores()[1][0]).toBe('4');
    expect(component.scores()[0][0]).toBe('');
  });

  it('should load the team round for editing and save it', () => {
    spyOn(tournamentHttpService, 'getRound').and.returnValue(of({ id: 5, course, roundDate: '2026/06/10', format: 2 }));
    spyOn(httpService, 'getScoreCards').and.returnValue(of(
      [1, 2].flatMap(playerId => Array.from({ length: 18 }, (_, idx) =>
        ({ hole: idx + 1, stroke: playerId === 1 && idx === 0 ? 16 : 3 + playerId, pats: 0, player: { id: playerId } })))));
    spyOn(httpService, 'getPlayersRoundDetails').and.returnValue(of([
      { playerId: 1, teeId: 10, whs: 12, cr: 72, sr: 113, teeType: 0 },
      { playerId: 2, teeId: 11, whs: 20, cr: 70, sr: 120, teeType: 0 }
    ]));
    setup({ tournament, team, roundId: 5 });

    expect(component.teamId()).toBe(7);
    expect(component.scores()[0][0]).toBe('x');
    expect(component.scores()[0][1]).toBe('4');
    expect(component.scores()[1][0]).toBe('5');
    expect(component.playerTees()).toEqual({ 1: 10, 2: 11 });
    expect(component.playingHcps()).toEqual([10, 16]);

    const update = spyOn(tournamentHttpService, 'updateTeamRoundOnBehalf').and.callThrough();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component.submit();

    expect(update).toHaveBeenCalledWith(1, 7, 5, jasmine.objectContaining({ courseId: 3 }));
    expect(update.calls.mostRecent().args[3].playerTees![0].strokes![0]).toBe(16);
    expect(navigate).toHaveBeenCalledWith(['/tournaments/tournamentResults']);
  });

  it('should show an error instead of the form when the data cannot be loaded and load again on retry', () => {
    history.pushState({ data: { tournament, course } }, '');
    spyOn(httpService, 'getHoles').and.returnValue(of(holes));
    spyOn(httpService, 'getTees').and.returnValues(
      throwError(() => new Error('unavailable')),
      of([{ id: 10, tee: 'yellow', teeType: teeTypes.TEE_TYPE_18, sex: false, cr: 72, sr: 113 }]));
    spyOn(tournamentHttpService, 'getTeams').and.returnValue(of({ finalized: true, teamSizeMode: 1, teams: [team] }));
    spyOn(tournamentHttpService, 'getTournamentPlayers').and.returnValue(of([]));
    fixture = TestBed.createComponent(AddFbTeamRoundComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.loadFailed()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#fbTeamRound-loadFailed')).toBeTruthy();

    fixture.nativeElement.querySelector('#fbTeamRound-retry').click();
    fixture.detectChanges();

    expect(component.display()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#fbTeamRound-tbl')).toBeTruthy();
  });

  it('should go home without the navigation data', () => {
    history.pushState({}, '');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(AddFbTeamRoundComponent);
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });
});
