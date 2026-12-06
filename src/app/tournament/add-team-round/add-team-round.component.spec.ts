import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AlertService, HttpService } from '@/_services';
import { alertServiceStub } from '@/_helpers/test.helper';
import { teeTypes } from '@/_models/tee';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { TournamentHttpService } from '../_services';
import { TournamentRound, TournamentTeam, TournamentType } from '../_models';
import { AddTeamRoundComponent } from './add-team-round.component';

describe('AddTeamRoundComponent', () => {
  let component: AddTeamRoundComponent;
  let fixture: ComponentFixture<AddTeamRoundComponent>;
  let tournamentHttpService: TournamentHttpService;
  let httpService: HttpService;

  const tournament = { id: 1, name: 'Texas Cup', startDate: '2026/06/01', endDate: '2026/06/30',
    type: TournamentType.TEXAS_SCRAMBLE, teamsFinalized: true };
  const course = { id: 3, name: 'Test course', par: 72 };
  const team: TournamentTeam = { id: 7, teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }, { playerId: 2, nick: 'Gosia' }] };

  const setup = (data: unknown) => {
    history.pushState({ data }, '');
    spyOn(httpService, 'getHoles').and.returnValue(of([]));
    spyOn(httpService, 'getTees').and.returnValue(of([
      { id: 10, tee: 'yellow', teeType: teeTypes.TEE_TYPE_18, sex: false, cr: 72, sr: 113 },
      { id: 11, tee: 'red', teeType: teeTypes.TEE_TYPE_18, sex: true, cr: 70, sr: 120 },
      { id: 12, tee: 'yellow 9', teeType: teeTypes.TEE_TYPE_FIRST_9, sex: false, cr: 36, sr: 113 }
    ]));
    spyOn(tournamentHttpService, 'getTeams').and.returnValue(of({ finalized: true, teamSizeMode: 1, teams: [team] }));
    spyOn(tournamentHttpService, 'getTournamentPlayers').and.returnValue(of([
      { playerId: 1, nick: 'Greg', whs: 10, sex: false }, { playerId: 2, nick: 'Gosia', whs: 20, sex: true }
    ]));
    fixture = TestBed.createComponent(AddTeamRoundComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddTeamRoundComponent, BrowserAnimationsModule],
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

  it('should require the team, the tees and all holes', () => {
    setup({ tournament, course });
    const error = spyOn(alertServiceStub, 'error');

    expect(component.buildTeamRound()).toBeUndefined();

    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
    expect(component.buildTeamRound()).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('should post the team strokes with the tee of each player', () => {
    setup({ tournament, course });
    const add = spyOn(tournamentHttpService, 'addTeamRoundOnBehalf').and.callThrough();

    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
    component.score.set([...new Array(17).fill('5'), 'x']);
    expect(component.grandTotal()).toBe(-1);
    component.submit();

    expect(add).toHaveBeenCalledWith(1, 7, {
      courseId: 3,
      strokes: [...new Array(17).fill(5), 16],
      playerTees: [{ playerId: 1, teeId: 10 }, { playerId: 2, teeId: 11 }]
    });
    expect(component.addedRounds()).toHaveSize(1);
    expect(component.addedRounds()[0].team).toBe('Greg/Gosia');
    // the form is cleared for the next team
    expect(component.teamId()).toBeUndefined();
  });

  it('should total the holes typed in the score inputs', () => {
    setup({ tournament, course });
    const type = (idx: number, value: string) => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('#hl' + idx);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    for (let idx = 0; idx < 9; idx++) {
      type(idx, '4');
    }
    for (let idx = 9; idx < 18; idx++) {
      type(idx, '5');
    }
    fixture.detectChanges();

    const totals = [...fixture.nativeElement.querySelectorAll('#teamRound-tbl tbody tr:nth-child(2) th.center')]
      .map((cell: HTMLElement) => cell.textContent?.trim());
    expect(totals).toEqual(['36', '45', '81']);
  });

  it('should reject an invalid hole score', () => {
    setup({ tournament, course });
    const box = document.createElement('input');
    box.value = '17';
    component.onKey(box, 0);
    expect(box.value).toBe('');
    expect(component.score()[0]).toBe('');

    box.value = '4';
    component.onKey(box, 0);
    expect(component.score()[0]).toBe('4');
  });

  it('should not cover the putts and penalties of the team round', () => {
    setup({ tournament, course });
    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
    component.score.set(new Array(18).fill('4'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('#teamRound-tbl tbody tr').length).toBe(2);
    expect(component.buildTeamRound()).toEqual({
      courseId: 3,
      strokes: new Array(18).fill(4),
      playerTees: [{ playerId: 1, teeId: 10 }, { playerId: 2, teeId: 11 }]
    });
  });

  it('should load the team round for editing and save it', () => {
    spyOn(tournamentHttpService, 'getRound').and.returnValue(of({ id: 5, course, roundDate: '2026/06/10', format: 4 }));
    spyOn(httpService, 'getScoreCards').and.returnValue(of(
      Array.from({ length: 18 }, (_, idx) => ({ hole: idx + 1, stroke: idx === 0 ? 16 : 4, pats: 0, player: { id: 1 } }))));
    spyOn(httpService, 'getPlayersRoundDetails').and.returnValue(of([
      { playerId: 1, teeId: 10, whs: 10, cr: 72, sr: 113, teeType: 0 },
      { playerId: 2, teeId: 11, whs: 20, cr: 70, sr: 120, teeType: 0 }
    ]));
    setup({ tournament, team, roundId: 5 });

    expect(component.teamId()).toBe(7);
    expect(component.score()[0]).toBe('x');
    expect(component.score()[1]).toBe('4');
    expect(component.playerTees()).toEqual({ 1: 10, 2: 11 });

    const update = spyOn(tournamentHttpService, 'updateTeamRoundOnBehalf').and.callThrough();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component.submit();

    expect(update).toHaveBeenCalledWith(1, 7, 5, jasmine.objectContaining({ courseId: 3 }));
    expect(navigate).toHaveBeenCalledWith(['/tournaments/tournamentResults']);
  });

  it('should disable the entry controls while the round is being submitted and restore them afterwards', () => {
    setup({ tournament, course });
    const failing = new Subject<TournamentRound>();
    const succeeding = new Subject<TournamentRound>();
    spyOn(tournamentHttpService, 'addTeamRoundOnBehalf').and.returnValues(failing, succeeding);
    component.onTeamChange(7);
    component.onTeeChange(1, 10);
    component.onTeeChange(2, 11);
    component.score.set(new Array(18).fill('4'));
    const disabled = () => ['#hl0', '#hl17', '.btn-clear', '#teamRound-submit']
      .map(selector => fixture.nativeElement.querySelector(selector).disabled);

    fixture.detectChanges();
    expect(disabled()).toEqual([false, false, false, false]);

    component.submit();
    fixture.detectChanges();
    expect(disabled()).toEqual([true, true, true, true]);

    failing.error(new Error('rejected'));
    fixture.detectChanges();
    expect(disabled()).toEqual([false, false, false, false]);

    component.submit();
    succeeding.next({ id: 1 } as TournamentRound);
    succeeding.complete();
    fixture.detectChanges();
    expect(disabled()).toEqual([false, false, false, false]);
    expect(component.score()[0]).toBe('');
  });

  it('should show an error instead of the form when the data cannot be loaded and load again on retry', () => {
    history.pushState({ data: { tournament, course } }, '');
    spyOn(httpService, 'getHoles').and.returnValue(of([]));
    spyOn(httpService, 'getTees').and.returnValues(
      throwError(() => new Error('unavailable')),
      of([{ id: 10, tee: 'yellow', teeType: teeTypes.TEE_TYPE_18, sex: false, cr: 72, sr: 113 }]));
    spyOn(tournamentHttpService, 'getTeams').and.returnValue(of({ finalized: true, teamSizeMode: 1, teams: [team] }));
    spyOn(tournamentHttpService, 'getTournamentPlayers').and.returnValue(of([]));
    fixture = TestBed.createComponent(AddTeamRoundComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.display()).toBeFalse();
    expect(component.loadFailed()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#teamRound-loadFailed')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#teamRound-tbl')).toBeNull();

    fixture.nativeElement.querySelector('#teamRound-retry').click();
    fixture.detectChanges();

    expect(component.loadFailed()).toBeFalse();
    expect(component.display()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#teamRound-tbl')).toBeTruthy();
  });

  it('should go home without the navigation data', () => {
    history.pushState({}, '');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(AddTeamRoundComponent);
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });
});
