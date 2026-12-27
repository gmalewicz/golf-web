import { routing } from '@/app.routing';
import { alertServiceStub, authenticationServiceStub, MatDialogMock, MyRouterStub, rateLimited } from '@/_helpers/test.helper';
import { AlertService, AuthenticationService, HttpService } from '@/_services';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, waitForAsync } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { TournamentResultsComponent } from './tournament-results.component';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { TournamentStatus } from '../_models/tournament';
import { TeamSizeMode, TournamentType } from '../_models/tournamentType';
import { PreloadAllModules, provideRouter, Router, withPreloading } from '@angular/router';
import { getTournamentResult, getTournamentResult2, getTournamentResult3 } from '../_helpers/test.helper';

describe('TournamentResultsComponent', () => {

  let component: TournamentResultsComponent;
  let fixture: ComponentFixture<TournamentResultsComponent>;
  const navigationService: TournamentNavigationService = new TournamentNavigationService();

  const standardSetup = () => {
    fixture = TestBed.createComponent(TournamentResultsComponent);
    component = fixture.componentInstance;
    component.navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0, player: {id: 1}});
    fixture.detectChanges();
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [
        ReactiveFormsModule,
        MatDialogModule,
        FontAwesomeModule,
        TournamentResultsComponent
      ],
      providers: [HttpService,
                  { provide: AuthenticationService, useValue: authenticationServiceStub },
                  TournamentHttpService,
                  { provide: TournamentNavigationService, useValue: navigationService},
                  { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
                  { provide: MatDialog, useClass: MatDialogMock},
                  { provide: Router, useClass: MyRouterStub },
                  { provide: AlertService, useValue: alertServiceStub },
                  provideHttpClient(withXhr(), withInterceptorsFromDi()),
                  provideRouter(routing, withPreloading(PreloadAllModules)),
        ]
    })
    .compileComponents();
  }));


  it('should create without player ', () => {
    spyOnProperty(authenticationServiceStub , 'currentPlayerValue', 'get').and.returnValue(null as never);
    standardSetup();
    expect(component).toBeTruthy();
  });

  it('should create', () => {
    standardSetup();
    expect(component).toBeTruthy();
  });

  it('should test show Player details with undefined rounds', fakeAsync(() => {
    standardSetup();
    component.showPlayerDetails(getTournamentResult(), 0);
    expect(component.displayRound[0]).toBeTruthy();

  }));

  it('should test hied player details', fakeAsync(() => {
    standardSetup();
    component.displayRound[0] = true;
    component.hidePlayerDetails(0);
    expect(component.displayRound[0]).toBeFalsy();

  }));

  it('should test updateSort with stb net', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    component.updateSort(0);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(2);

  }));


  it('should test updateSort with stb gross', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    component.updateSort(1);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(2);

  }));

  it('should test updateSort with strokes', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    fixture.detectChanges();
    component.updateSort(2);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);

  }));

  it('should test updateSort with strokes net', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    fixture.detectChanges();
    component.updateSort(3);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);

  }));

  it('should test updateSort with strokes net and best round = 1', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 1});
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    fixture.detectChanges();
    component.updateSort(3);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);

  }));

  it('should test delete result', fakeAsync(() => {
    standardSetup();
    component.deleteResult(1);
    expect(component).toBeTruthy();

  }));


  it('should close tournament',  fakeAsync(() => {
    standardSetup();
    component.closeTournament();
    expect(component.navigationService.tournament().status).toBe(TournamentStatus.STATUS_CLOSE);
  }));


  it('should delete tournament',  fakeAsync(() => {
    standardSetup();
    component.deleteTournament();
    expect(component.loadingDelete).toBeTruthy();
  }));

  it('should clear loading when closing or deleting the tournament fails', () => {
    standardSetup();
    const tournamentHttpService = TestBed.inject(TournamentHttpService);
    const closeTournament = spyOn(tournamentHttpService, 'closeTournament').and.returnValue(rateLimited());
    const deleteTournament = spyOn(tournamentHttpService, 'deleteTournament').and.returnValue(rateLimited());

    component.closeTournament();
    component.deleteTournament();

    expect(closeTournament).toHaveBeenCalled();
    expect(deleteTournament).toHaveBeenCalled();
    expect(component.loadingClose).toBeFalse();
    expect(component.loadingDelete).toBeFalse();
  });

  it('should press cancel',  fakeAsync(() => {
    standardSetup();
    component.onCancel();
    expect(navigationService.teeTimeParameters()).toBeUndefined();
  }));

  it('should loadComponent 0',  fakeAsync(() => {
    standardSetup();
    component.loadComponent(0);
    expect(component).toBeTruthy();
  }));

  it('should loadComponent 1',  fakeAsync(() => {
    standardSetup();
    component.loadComponent(1);
    expect(component).toBeTruthy();
  }));

  it('should loadComponent 2',  fakeAsync(() => {
    standardSetup();
    component.loadComponent(2);
    expect(component).toBeTruthy();
  }));

  it('should execute courseInfo with undefined players', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 1});
    fixture.detectChanges();
    component.courseInfo();
     expect(component).toBeTruthy();
  }));

  it('should execute courseInfo with defined players', fakeAsync(() => {
    standardSetup();

    component.navigationService.tournamentPlayers.set([]);
    fixture.detectChanges();
    component.courseInfo();
     expect(component).toBeTruthy();
  }));

  it('should test updateSort with strokes and bestRounds=0: primary ascending by strokesBrutto', fakeAsync(() => {
    standardSetup();
    // result1: strokesBrutto=1, result2: strokesBrutto=2 → result1 should come first
    component.navigationService.tournamentResults.set([getTournamentResult2(), getTournamentResult()]);
    component.updateSort(2);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);
  }));

  it('should test updateSort with strokes and bestRounds=0: tiebreaker playedRounds descending', fakeAsync(() => {
    standardSetup();
    // result1 (id=1): strokesBrutto=1, playedRounds=1
    // result3 (id=3): strokesBrutto=1, playedRounds=3 → result3 should come first (more playedRounds)
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult3()]);
    component.updateSort(2);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(3);
  }));

  it('should test updateSort with net strokes and bestRounds=0: tiebreaker playedRounds descending', fakeAsync(() => {
    standardSetup();
    // result1 (id=1): strokesNetto=1, playedRounds=1
    // result3 (id=3): strokesNetto=1, playedRounds=3 → result3 should come first (more playedRounds)
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult3()]);
    component.updateSort(3);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(3);
  }));

  it('should test updateSort with strokes net and best round = 1', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 1});
    component.navigationService.tournamentResults.set([getTournamentResult(), getTournamentResult2()]);
    fixture.detectChanges();
    component.updateSort(3);
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);

  }));

  it('should keep net stroke ascending order for players who played enough rounds even if some rounds have no strokes (bestRounds set)', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 2});
    // All players played 2 rounds and bestRounds = 2, so all qualify (playedRounds >= bestRounds).
    // id=13 played 2 rounds but only 1 was stroke-applicable (e.g. a Stableford / ball-picked-up round),
    // so strokeRounds = 1. Filtering by strokeRounds (the old bug) would wrongly demote id=13 to the
    // bottom group that is sorted descending. Filtering by playedRounds keeps net strokes ascending.
    component.navigationService.tournamentResults.set([
      { id: 11, playedRounds: 2, player: { id: 11 }, strokesBrutto: 80, strokesNetto: 68, stbNet: 28, stbGross: 18, strokeRounds: 2 },
      { id: 13, playedRounds: 2, player: { id: 13 }, strokesBrutto: 75, strokesNetto: 65, stbNet: 30, stbGross: 20, strokeRounds: 1 },
    ]);
    fixture.detectChanges();
    component.updateSort(3);
    const results = component.navigationService.tournamentResults();
    // Both qualify; ranked ascending by net strokes: id=13 (65) before id=11 (68)
    expect(results[0].id).toEqual(13);
    expect(results[1].id).toEqual(11);
  }));

  it('should sort by strokes net when all players played fewer rounds than bestRounds', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 6});
    // both players played only 2 rounds (< bestRounds = 6)
    // player id 1 has LOWER total net strokes but FEWER strokeRounds
    // player id 2 has HIGHER total net strokes but MORE strokeRounds
    component.navigationService.tournamentResults.set([
      {...getTournamentResult2(), id: 2, playedRounds: 2, strokesNetto: 150, strokeRounds: 3},
      {...getTournamentResult(), id: 1, playedRounds: 2, strokesNetto: 100, strokeRounds: 2}
    ]);
    fixture.detectChanges();
    component.updateSort(3);
    // player with the lower total net strokes must be on top
    expect(component.navigationService.tournamentResults()[0].id).toEqual(1);
    expect(component.navigationService.tournamentResults()[1].id).toEqual(2);

  }));

  it('should rank players with more rounds first when below bestRounds', fakeAsync(() => {
    standardSetup();
    component.navigationService.tournament.set({...component.navigationService.tournament(), bestRounds: 6});
    // both players played fewer than bestRounds = 6
    // player id 1 played FEWER rounds (2), player id 2 played MORE rounds (4)
    component.navigationService.tournamentResults.set([
      {...getTournamentResult(), id: 1, playedRounds: 2, strokesNetto: 100, strokeRounds: 2},
      {...getTournamentResult2(), id: 2, playedRounds: 4, strokesNetto: 200, strokeRounds: 4}
    ]);
    fixture.detectChanges();
    component.updateSort(3);
    // player who played more rounds must be on top
    expect(component.navigationService.tournamentResults()[0].id).toEqual(2);
    expect(component.navigationService.tournamentResults()[1].id).toEqual(1);

  }));

  describe('Texas Scramble tournament', () => {

    const texasSetup = (teamsFinalized: boolean) => {
      fixture = TestBed.createComponent(TournamentResultsComponent);
      component = fixture.componentInstance;
      component.navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0,
        player: {id: 1}, status: TournamentStatus.STATUS_OPEN, type: TournamentType.TEXAS_SCRAMBLE,
        teamSizeMode: TeamSizeMode.TWO, teamsFinalized});
      fixture.detectChanges();
    };

    afterEach(() => {
      navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0, player: {id: 1}});
    });

    it('should show the team tabs instead of the stroke play tabs', () => {
      texasSetup(false);
      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('#teamResults-tab')).toBeTruthy();
      expect(element.querySelector('#teams-tab')).toBeTruthy();
      expect(element.querySelector('#stbNet-tab')).toBeNull();
      expect(element.querySelector('#stb-tab')).toBeNull();
      expect(element.querySelector('#strokes-tab')).toBeNull();
      expect(element.querySelector('#teetime-tab')).toBeNull();
      expect(element.querySelector('#participants-tab')).toBeTruthy();
      expect(element.textContent).toContain('2 players');
    });

    it('should disable adding rounds and closing until the teams are finalized', () => {
      texasSetup(false);
      const element: HTMLElement = fixture.nativeElement;
      expect(component.teamsNotFinalized()).toBeTrue();
      expect((element.querySelector('#addRound_btn') as HTMLButtonElement).disabled).toBeTrue();
      expect((element.querySelector('#addBehalf_btn') as HTMLButtonElement).disabled).toBeTrue();
      expect((element.querySelector('#close_btn') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('should enable adding rounds and closing after the teams are finalized', () => {
      texasSetup(true);
      const element: HTMLElement = fixture.nativeElement;
      expect(component.teamsNotFinalized()).toBeFalse();
      expect((element.querySelector('#addRound_btn') as HTMLButtonElement).disabled).toBeFalse();
      expect((element.querySelector('#close_btn') as HTMLButtonElement).disabled).toBeFalse();
    });
  });

  describe('Four Ball Stroke Play tournament', () => {

    it('should show the team tabs, the team size and the handicap allowance', () => {
      fixture = TestBed.createComponent(TournamentResultsComponent);
      component = fixture.componentInstance;
      component.navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0,
        player: {id: 1}, status: TournamentStatus.STATUS_OPEN, type: TournamentType.FOUR_BALL_STROKE_PLAY,
        teamSizeMode: TeamSizeMode.TWO, teamsFinalized: false, playHcpMultiplayer: 0.85, maxPlayHcp: 54});
      fixture.detectChanges();

      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('#teamResults-tab')).toBeTruthy();
      expect(element.querySelector('#teams-tab')).toBeTruthy();
      expect(element.querySelector('#stbNet-tab')).toBeNull();
      expect(element.querySelector('#teetime-tab')).toBeNull();
      expect(element.textContent).toContain('Four Ball Stroke Play');
      expect(element.textContent).toContain('2 players');
      expect(element.textContent).toContain('85%');
      expect(component.teamsNotFinalized()).toBeTrue();

      navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0, player: {id: 1}});
    });
  });

  it('should keep the stroke play tabs and buttons for stroke play tournaments', () => {
    fixture = TestBed.createComponent(TournamentResultsComponent);
    component = fixture.componentInstance;
    component.navigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0,
      player: {id: 1}, status: TournamentStatus.STATUS_OPEN});
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('#stbNet-tab')).toBeTruthy();
    expect(element.querySelector('#netStroke-tab')).toBeTruthy();
    expect(element.querySelector('#teetime-tab')).toBeTruthy();
    expect(element.querySelector('#teams-tab')).toBeNull();
    expect(element.querySelector('#teamResults-tab')).toBeNull();
    expect(component.teamsNotFinalized()).toBeFalse();
  });

  afterAll(() => {
    TestBed.resetTestingModule();
  });

});
