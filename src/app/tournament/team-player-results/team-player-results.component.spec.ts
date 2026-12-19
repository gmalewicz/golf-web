import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AuthenticationService } from '@/_services';
import { authenticationServiceStub } from '@/_helpers/test.helper';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { TournamentNavigationService } from '../_services';
import { TeamSizeMode, TournamentResult, TournamentRound, TournamentStatus, TournamentType } from '../_models';
import { TeamPlayerResultsComponent } from './team-player-results.component';

describe('TeamPlayerResultsComponent', () => {
  let fixture: ComponentFixture<TeamPlayerResultsComponent>;
  let navigationService: TournamentNavigationService;

  const result: TournamentResult = {
    id: 1, playedRounds: 2, strokeRounds: 1, strokesNetto: 70, strokesBrutto: 0, stbNet: 0, stbGross: 0,
    team: { id: 7, teamNumber: 1, players: [{ playerId: 1, nick: 'Greg' }, { playerId: 2, nick: 'Gosia' }] }
  };

  const round = (id: number, overrides: Partial<TournamentRound> = {}): TournamentRound => ({
    id, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 80, strokesNetto: 70, strokes: true,
    roundId: 5, playingHcp: 0, hcp: 0, courseHcp: 0, tee: 'yellow',
    // the order of the players in the response does not matter, the position does
    players: [
      { playerId: 2, position: 2, tee: 'red', whs: 20, courseHcp: 22, playingHcp: 19 },
      { playerId: 1, position: 1, tee: 'yellow', whs: 10, courseHcp: 11, playingHcp: 9 }
    ],
    ...overrides
  });

  const setup = (type: number, rounds: TournamentRound[]) => {
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30', bestRounds: 0,
      player: { id: 1 }, status: TournamentStatus.STATUS_OPEN, type, teamSizeMode: TeamSizeMode.TWO, teamsFinalized: true });
    fixture = TestBed.createComponent(TeamPlayerResultsComponent);
    fixture.componentRef.setInput('tournamentResult', result);
    fixture.componentRef.setInput('tournamentRounds', rounds);
    fixture.detectChanges();
  };

  const cells = (): string[][] =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row: HTMLTableRowElement) =>
      [...row.cells].map(cell => cell.textContent!.trim().replace(/\s+/g, ' ')));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamPlayerResultsComponent],
      providers: [
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter([])
      ]
    }).compileComponents();
    navigationService = TestBed.inject(TournamentNavigationService);
    navigationService.init();
  });

  it('should show the playing handicaps of the team players for Four Ball Stroke Play', () => {
    setup(TournamentType.FOUR_BALL_STROKE_PLAY, [round(1)]);

    const headers = [...fixture.nativeElement.querySelectorAll('thead th')].map((th: HTMLElement) => th.id);
    expect(headers).toEqual(['teamRndNo', 'teamRndCourse', 'teamRndTee', 'teamRndHcp', 'teamRndStr', 'teamRndStrNet', 'teamRndActions']);
    expect(cells()[0].slice(0, 6)).toEqual(['1', 'Test course', 'yellow / red', '9 / 19', '80', '70']);
    expect(fixture.nativeElement.querySelector('tbody td[title="Greg / Gosia"]')).toBeTruthy();
  });

  it('should show x for a round that is not counted in Strokes Net', () => {
    setup(TournamentType.FOUR_BALL_STROKE_PLAY, [round(1, { strokes: false })]);
    expect(cells()[0].slice(4, 6)).toEqual(['x', 'x']);
  });

  it('should keep the team HCP columns for Texas Scramble', () => {
    setup(TournamentType.TEXAS_SCRAMBLE, [round(1, { players: [], hcp: 6.5, playingHcp: 7 })]);

    const headers = [...fixture.nativeElement.querySelectorAll('thead th')].map((th: HTMLElement) => th.id);
    expect(headers).toEqual(['teamRndNo', 'teamRndCourse', 'teamRndIndex', 'teamRndHcp', 'teamRndStr', 'teamRndStrNet', 'teamRndActions']);
    expect(cells()[0].slice(0, 6)).toEqual(['1', 'Test course', '6.5', '7', '80', '70']);
  });

  it('should open the on behalf screen of the tournament type to edit a round', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    setup(TournamentType.FOUR_BALL_STROKE_PLAY, [round(1)]);
    fixture.componentInstance.editRound(round(1));
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/tournaments/addFbTeamRound']);

    setup(TournamentType.TEXAS_SCRAMBLE, [round(1)]);
    fixture.componentInstance.editRound(round(1));
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/tournaments/addTeamRound']);
  });
});
