import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { AlertService, AuthenticationService } from '@/_services';
import { alertServiceStub, authenticationServiceStub, MatDialogMock } from '@/_helpers/test.helper';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { TeamSizeMode, TournamentResult, TournamentRound, TournamentStatus, TournamentType } from '../_models';
import { TeamResultsComponent } from './team-results.component';

describe('TeamResultsComponent', () => {
  let component: TeamResultsComponent;
  let fixture: ComponentFixture<TeamResultsComponent>;
  let navigationService: TournamentNavigationService;
  let dialog: MatDialogMock;

  const result = (id: number, nicks: string[], strokesNetto: number, playedRounds = 1, strokeRounds = playedRounds): TournamentResult => ({
    id, playedRounds, strokeRounds, strokesNetto, strokesBrutto: 0, stbNet: 0, stbGross: 0,
    team: { id, teamNumber: id, players: nicks.map((nick, idx) => ({ playerId: id * 10 + idx, nick })) }
  });

  beforeEach(async () => {
    dialog = new MatDialogMock();
    await TestBed.configureTestingModule({
      imports: [TeamResultsComponent],
      providers: [
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: AlertService, useValue: alertServiceStub },
        { provide: MatDialog, useValue: dialog },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter([])
      ]
    }).compileComponents();

    navigationService = TestBed.inject(TournamentNavigationService);
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: 1 }, status: TournamentStatus.STATUS_OPEN, type: TournamentType.TEXAS_SCRAMBLE,
      teamSizeMode: TeamSizeMode.MIXED, teamsFinalized: true });
    navigationService.tournamentResults.set([
      result(1, ['Greg', 'Gosia'], 60),
      result(2, ['Ala', 'Ola', 'Ela'], 60),
      result(3, ['Adam', 'Ewa'], 65),
      result(4, ['Jan', 'Iza'], 0, 1, 0)
    ]);

    fixture = TestBed.createComponent(TeamResultsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should display the team, Strokes Net and played rounds with shared places', () => {
    const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('#team-results-tbl tbody tr'));
    const cells = rows.map(row => Array.from(row.cells).map(cell => cell.textContent!.trim()));

    expect(cells[0].slice(0, 3)).toEqual(['1', 'Greg/Gosia', '60']);
    expect(cells[1].slice(0, 3)).toEqual(['1', 'Ala/Ola/Ela', '60']);
    expect(cells[2].slice(0, 3)).toEqual(['3', 'Adam/Ewa', '65']);
    // a team without a counting round
    expect(cells[3].slice(0, 3)).toEqual(['4', 'Jan/Iza', 'x']);
  });

  it('should mark the first three places', () => {
    expect(component.placeClass(0)['golf-red']).toBeTrue();
    expect(component.placeClass(1)['golf-red']).toBeTrue();
    expect(component.placeClass(2)['golf-gold']).toBeTrue();
    expect(component.placeClass(3)['golf-gold']).toBeFalse();
  });

  it('should show and hide the team rounds', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'getTournamentResultRounds').and.returnValue(of([
      { id: 1, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 90, strokesNetto: 83,
        strokes: true, roundId: 5, playingHcp: 7, hcp: 6.5, courseHcp: 7, tee: 'yellow' }
    ]));

    const firstResult = navigationService.tournamentResults()[0];
    component.showRounds(firstResult);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-team-player-results').textContent).toContain('83');

    component.hideRounds(firstResult);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-team-player-results')).toBeNull();
  });

  it('should track the loading of the rounds of each result independently', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    const first = new Subject<TournamentRound[]>();
    const second = new Subject<TournamentRound[]>();
    const spy = spyOn(httpService, 'getTournamentResultRounds').and.returnValues(first, second);
    const [firstResult, secondResult] = navigationService.tournamentResults();

    component.showRounds(firstResult);
    component.showRounds(secondResult);
    // a second click on a result that is loading does not send another request
    component.showRounds(firstResult);
    expect(spy).toHaveBeenCalledTimes(2);
    expect([...component.loadingRounds()]).toEqual([1, 2]);

    first.next([]);
    first.complete();
    expect([...component.loadingRounds()]).toEqual([2]);

    second.error(new Error('unavailable'));
    expect(component.loadingRounds().size).toBe(0);
  });

  it('should name the icon-only actions of the team rounds', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'getTournamentResultRounds').and.returnValue(of([
      { id: 1, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 90, strokesNetto: 83,
        strokes: true, roundId: 5, playingHcp: 7, hcp: 6.5, courseHcp: 7 }
    ]));

    component.showRounds(navigationService.tournamentResults()[0]);
    fixture.detectChanges();

    const labels = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('app-team-player-results fa-icon[role="button"], app-team-player-results button[aria-label]'))
      .map(icon => icon.getAttribute('aria-label'));
    expect(labels).toEqual(['Show round 1', 'Edit round 1', 'Delete round 1']);
  });

  it('should hide the round actions of a team round without a round id', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'getTournamentResultRounds').and.returnValue(of([
      { id: 1, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 90, strokesNetto: 83,
        strokes: true, playingHcp: 7, hcp: 6.5, courseHcp: 7 }
    ]));

    component.showRounds(navigationService.tournamentResults()[0]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-team-player-results').textContent).toContain('Test course');
    expect(fixture.nativeElement.querySelectorAll('app-team-player-results fa-icon[role="button"]')).toHaveSize(0);
  });

  it('should hide the owner actions of the results and rounds when the tournament is closed', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'getTournamentResultRounds').and.returnValue(of([
      { id: 1, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 90, strokesNetto: 83,
        strokes: true, roundId: 5, playingHcp: 7, hcp: 6.5, courseHcp: 7 }
    ]));
    component.showRounds(navigationService.tournamentResults()[0]);
    fixture.detectChanges();
    const ownerActions = () => fixture.nativeElement.querySelectorAll('#team-results-tbl button[aria-label^="Delete"], app-team-player-results fa-icon[aria-label^="Edit"]').length;
    expect(ownerActions()).toBe(6);

    navigationService.setTournamentClosed(1);
    fixture.detectChanges();

    expect(component.ownerOfOpenTournament()).toBeFalse();
    expect(ownerActions()).toBe(0);
    expect(navigationService.tournament().status).toBe(TournamentStatus.STATUS_CLOSE);
  });

  it('should expose the row actions as buttons named after the team', () => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'getTournamentResultRounds').and.returnValue(of([]));
    const labels = () => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('#team-results-tbl tbody tr:first-child button'))
      .map(button => button.getAttribute('aria-label'));

    expect(fixture.nativeElement.querySelectorAll('#team-results-tbl [role="button"]')).toHaveSize(0);
    expect(labels()).toEqual(['Show the rounds of the team Greg/Gosia', 'Delete the result of the team Greg/Gosia']);

    fixture.nativeElement.querySelector('#team-results-tbl tbody tr:first-child button').click();
    fixture.detectChanges();
    expect(labels()).toEqual(['Hide the rounds of the team Greg/Gosia', 'Delete the result of the team Greg/Gosia']);
  });

  it('should delete a team result after confirmation', fakeAsync(() => {
    const httpService = TestBed.inject(TournamentHttpService);
    spyOn(httpService, 'deleteResult').and.returnValue(of(undefined));
    dialog.setRetVal(true);

    component.deleteResult(3);
    flushMicrotasks();

    expect(navigationService.tournamentResults().map(r => r.id)).toEqual([1, 2, 4]);
  }));
});
