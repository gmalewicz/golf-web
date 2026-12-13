import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';
import { AlertService, AuthenticationService } from '@/_services';
import { alertServiceStub, authenticationServiceStub, MatDialogMock } from '@/_helpers/test.helper';
import { MimicBackendTournamentInterceptor } from '../../_helpers/MimicBackendTournamentInterceptor';
import { TournamentHttpService, TournamentNavigationService } from '../../_services';
import { TeamSizeMode, TournamentPlayer, TournamentTeam, TournamentTeams, TournamentType } from '../../_models';
import { TeamsComponent } from './teams.component';

describe('TeamsComponent', () => {
  let component: TeamsComponent;
  let fixture: ComponentFixture<TeamsComponent>;
  let navigationService: TournamentNavigationService;
  let httpService: TournamentHttpService;
  let dialog: MatDialogMock;

  const players: TournamentPlayer[] = [
    { playerId: 1, nick: 'Greg', whs: 10 },
    { playerId: 2, nick: 'Gosia', whs: 20 },
    { playerId: 3, nick: 'Ala', whs: 30 },
    { playerId: 4, nick: 'Ola', whs: 40 }
  ];
  const teams: TournamentTeam[] = [
    { id: 1, teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }, { playerId: 4, nick: 'Ola' }] },
    { id: 2, teamNumber: 2, players: [{ playerId: 2, nick: 'Gosia' }, { playerId: 3, nick: 'Ala' }] }
  ];

  const setup = (ownerId: number, finalized: boolean) => {
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: ownerId }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO, teamsFinalized: false });
    spyOn(httpService, 'getTeams').and.returnValue(of({ finalized, teamSizeMode: TeamSizeMode.TWO, teams: ownerId === 1 || finalized ? teams : [] }));
    spyOn(httpService, 'getTournamentPlayers').and.returnValue(of(players));
    fixture = TestBed.createComponent(TeamsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    dialog = new MatDialogMock();
    await TestBed.configureTestingModule({
      imports: [TeamsComponent, BrowserAnimationsModule],
      providers: [
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: AlertService, useValue: alertServiceStub },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        { provide: MatDialog, useValue: dialog },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
      ]
    }).compileComponents();
    navigationService = TestBed.inject(TournamentNavigationService);
    httpService = TestBed.inject(TournamentHttpService);
  });

  it('should show the information that the teams are not defined to other players before finalization', () => {
    setup(2, false);
    expect(component.mode()).toBe(component.MODE_PLAYER_NOT_FINALIZED);
    expect(fixture.nativeElement.querySelector('#teams-notDefined')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#teams-save')).toBeNull();
  });

  it('should show the finalized teams to other players', () => {
    setup(2, true);
    expect(component.mode()).toBe(component.MODE_PLAYER_FINALIZED);
    expect(navigationService.tournament().teamsFinalized).toBeTrue();
    expect(fixture.nativeElement.querySelector('#teams-preview-tbl')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#teams-finalize')).toBeNull();
  });

  it('should leave the loading state on a failed load and load again on retry', () => {
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: 1 }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO, teamsFinalized: false });
    spyOn(httpService, 'getTeams').and.returnValues(
      throwError(() => new Error('unavailable')),
      of({ finalized: false, teamSizeMode: TeamSizeMode.TWO, teams }));
    spyOn(httpService, 'getTournamentPlayers').and.returnValue(of(players));
    fixture = TestBed.createComponent(TeamsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.loadFailed()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#teams-loadFailed')).toBeTruthy();

    fixture.nativeElement.querySelector('#teams-retry').click();
    fixture.detectChanges();

    expect(component.loadFailed()).toBeFalse();
    expect(component.mode()).toBe(component.MODE_OWNER_DRAFT);
    expect(fixture.nativeElement.querySelector('#teams-tbl')).toBeTruthy();
  });

  it('should not write a late response into the navigation state after the component is destroyed', () => {
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: 1 }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO, teamsFinalized: false });
    const teamsResponse = new Subject<TournamentTeams>();
    spyOn(httpService, 'getTeams').and.returnValue(teamsResponse);
    spyOn(httpService, 'getTournamentPlayers').and.returnValue(of(players));
    fixture = TestBed.createComponent(TeamsComponent);
    fixture.detectChanges();

    fixture.destroy();
    teamsResponse.next({ finalized: false, teamSizeMode: TeamSizeMode.TWO, teams });
    teamsResponse.complete();

    expect(navigationService.teams()).toBeUndefined();
    expect(navigationService.tournamentPlayers()).toBeUndefined();
  });

  it('should show the editor to the owner before finalization', () => {
    setup(1, false);
    expect(component.mode()).toBe(component.MODE_OWNER_DRAFT);
    expect(navigationService.teams()).toEqual(teams);
    expect(fixture.nativeElement.querySelector('#teams-tbl')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#teams-finalize').disabled).toBeFalse();
  });

  it('should show the final teams without editing controls to the owner', () => {
    setup(1, true);
    expect(component.mode()).toBe(component.MODE_OWNER_FINALIZED);
    expect(fixture.nativeElement.querySelector('#teams-preview-tbl')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#teams-save')).toBeNull();
    expect(fixture.nativeElement.querySelector('#teams-delete')).toBeNull();
  });

  it('should block finalization of invalid teams', () => {
    setup(1, false);
    navigationService.teams.set([teams[0], { teamNumber: 2, players: [{ playerId: 2, nick: 'Gosia' }] }]);
    fixture.detectChanges();

    expect(component.validation().valid).toBeFalse();
    expect(component.validation().unassigned.map(p => p.playerId)).toEqual([3]);
    expect(fixture.nativeElement.querySelector('#teams-finalize').disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#teams-problems')).toBeTruthy();

    const finalize = spyOn(httpService, 'finalizeTeams');
    component.finalizeTeams();
    expect(finalize).not.toHaveBeenCalled();
  });

  it('should save the changed draft before finalization', fakeAsync(() => {
    setup(1, false);
    navigationService.teamsChanged.set(true);
    const save = spyOn(httpService, 'saveTeams').and.returnValue(of(undefined));
    const finalize = spyOn(httpService, 'finalizeTeams').and.returnValue(of(undefined));
    dialog.setRetVal(true);

    component.finalizeTeams();
    flushMicrotasks();

    expect(save).toHaveBeenCalledWith(1, teams);
    expect(finalize).toHaveBeenCalledWith(1);
    expect(component.mode()).toBe(component.MODE_OWNER_FINALIZED);
    expect(navigationService.tournament().teamsFinalized).toBeTrue();
    expect(navigationService.teamsChanged()).toBeFalse();
  }));

  it('should not finalize when the owner cancels the confirmation', () => {
    setup(1, false);
    const finalize = spyOn(httpService, 'finalizeTeams').and.returnValue(of(undefined));
    dialog.setRetVal(false);

    component.finalizeTeams();

    expect(finalize).not.toHaveBeenCalled();
    expect(component.mode()).toBe(component.MODE_OWNER_DRAFT);
  });

  it('should stay in the draft mode when the finalization fails', fakeAsync(() => {
    setup(1, false);
    spyOn(httpService, 'finalizeTeams').and.returnValue(throwError(() => new Error('rejected')));
    dialog.setRetVal(true);

    component.finalizeTeams();
    flushMicrotasks();

    expect(component.mode()).toBe(component.MODE_OWNER_DRAFT);
    expect(component.finalizeInProgress()).toBeFalse();
  }));

  it('should keep the draft marked as changed when it was edited while the save was in progress', () => {
    setup(1, false);
    navigationService.teamsChanged.set(true);
    const response = new Subject<void>();
    spyOn(httpService, 'saveTeams').and.returnValue(response);

    component.saveTeams();
    navigationService.teams.set([{ teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }] }]);
    navigationService.teamsChanged.set(true);
    response.next();
    response.complete();

    expect(navigationService.teamsChanged()).toBeTrue();
  });

  it('should freeze the draft while the teams are being finalized', fakeAsync(() => {
    setup(1, false);
    const response = new Subject<void>();
    spyOn(httpService, 'finalizeTeams').and.returnValue(response);
    dialog.setRetVal(true);

    component.finalizeTeams();
    flushMicrotasks();
    expect(navigationService.teamsLocked()).toBeTrue();

    response.next();
    response.complete();
    flushMicrotasks();
    expect(navigationService.teamsLocked()).toBeFalse();
    expect(component.mode()).toBe(component.MODE_OWNER_FINALIZED);
  }));

  it('should not mark another tournament as finalized when it was selected during the finalization', fakeAsync(() => {
    setup(1, false);
    const response = new Subject<void>();
    spyOn(httpService, 'finalizeTeams').and.returnValue(response);
    dialog.setRetVal(true);

    component.finalizeTeams();
    flushMicrotasks();
    navigationService.tournament.update(tournament => ({ ...tournament, id: 2 }));
    response.next();
    response.complete();
    flushMicrotasks();

    expect(navigationService.tournament().id).toBe(2);
    expect(navigationService.tournament().teamsFinalized).toBeFalsy();
  }));

  it('should disable Save, Finalize and Delete while any of them is in progress', () => {
    setup(1, false);
    const buttons = () => ['#teams-save', '#teams-finalize', '#teams-delete']
      .map(id => fixture.nativeElement.querySelector(id).disabled);
    expect(buttons()).toEqual([false, false, false]);

    component.saveInProgress.set(true);
    fixture.detectChanges();
    expect(buttons()).toEqual([true, true, true]);

    component.saveInProgress.set(false);
    component.deleteInProgress.set(true);
    fixture.detectChanges();
    expect(buttons()).toEqual([true, true, true]);
  });

  it('should save and delete the teams', fakeAsync(() => {
    setup(1, false);
    navigationService.teamsChanged.set(true);
    spyOn(httpService, 'saveTeams').and.returnValue(of(undefined));
    spyOn(httpService, 'deleteTeams').and.returnValue(of(undefined));

    component.saveTeams();
    expect(navigationService.teamsChanged()).toBeFalse();

    dialog.setRetVal(true);
    component.deleteTeams();
    flushMicrotasks();
    expect(navigationService.teams()).toEqual([]);
  }));

  it('should keep an unsaved draft without the removed players', () => {
    navigationService.init();
    navigationService.teams.set([{ teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }, { playerId: 9, nick: 'Removed' }] }]);
    navigationService.teamsChanged.set(true);
    setupKeepingDraft();

    expect(navigationService.teams()).toEqual([{ teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }] }]);
  });

  function setupKeepingDraft() {
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: 1 }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO });
    spyOn(httpService, 'getTeams').and.returnValue(of({ finalized: false, teamSizeMode: TeamSizeMode.TWO, teams }));
    spyOn(httpService, 'getTournamentPlayers').and.returnValue(of(players));
    fixture = TestBed.createComponent(TeamsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }
});
