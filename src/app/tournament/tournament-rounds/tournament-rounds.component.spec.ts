import { routing } from '@/app.routing';
import { authenticationServiceStub, MatDialogMock } from '@/_helpers/test.helper';
import { teeTypes } from '@/_models/tee';
import { AuthenticationService, HttpService } from '@/_services';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faPlusCircle } from '@fortawesome/free-solid-svg-icons/faPlusCircle';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';

import { TournamentHttpService } from '../_services';

import { TournamentRoundsComponent } from './tournament-rounds.component';
import { PreloadAllModules, provideRouter, withPreloading } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Format } from '@/_models';
import { of } from 'rxjs';
import { TournamentTeam, TournamentType } from '../_models';

describe('TournamentRoundsComponent', () => {
  let component: TournamentRoundsComponent;
  let fixture: ComponentFixture<TournamentRoundsComponent>;
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [
        FontAwesomeModule,
        TournamentRoundsComponent
      ],
      providers: [HttpService,
        { provide: AuthenticationService, useValue: authenticationServiceStub },
         { provide: MatDialog, useClass: MatDialogMock },
        TournamentHttpService,
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter(routing, withPreloading(PreloadAllModules)),
        ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(TournamentRoundsComponent);
    history.pushState({data: {tournament: {id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', player: {id: 1}}}}, '');
    component = fixture.componentInstance;
    component.faPlusCircle = faPlusCircle;
    component.tournament = {id: 1, name: 'test', startDate: '2020/10/10', endDate: '2020/10/10'};
    component.rounds = [{course: {name: 'Lisia Polana', par: 72}, roundDate: '10/10/2020',
    format: Format.STROKE_PLAY, player: [{nick: 'test', roundDetails: {whs: 10, cr: 68, sr: 133, teeId: 0, teeType: teeTypes.TEE_TYPE_18}}],
    scoreCard: [{hole: 1, stroke: 1, pats: 0}], id: 1}];
  });


  it('should create', () => {
    history.pushState({test: {}}, '');
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should create and display data', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should add round', () => {
    component.addRound(component.rounds[0], 1);
    expect(component.rounds).toHaveSize(0);
  });

  it('should list the rounds by tournament team for a Texas Scramble tournament and add a team round', () => {
    const tournamentHttpService = fixture.debugElement.injector.get(TournamentHttpService);
    const teams: TournamentTeam[] = [
      { id: 1, teamNumber: 1, players: [{ playerId: 1, nick: 'a' }, { playerId: 2, nick: 'b' }] },
      { id: 2, teamNumber: 2, players: [{ playerId: 3, nick: 'c' }, { playerId: 4, nick: 'd' }] }
    ];
    const texasRound = {id: 5, course: {name: 'Lisia Polana', par: 72}, roundDate: '2020/10/10', format: Format.TEXAS_SCRAMBLE,
      player: [{id: 1, nick: 'a'}, {id: 2, nick: 'b'}, {id: 3, nick: 'c'}, {id: 4, nick: 'd'}]};
    spyOn(tournamentHttpService, 'getTournamentRounds').and.returnValue(of([texasRound]));
    spyOn(tournamentHttpService, 'getTeams').and.returnValue(of({ finalized: true, teamSizeMode: 1, teams }));
    const add = spyOn(tournamentHttpService, 'addRoundToTournament').and.callThrough();
    history.pushState({data: {tournament: {id: 1, name: 'test', startDate: '2020/10/10', endDate: '2020/10/10',
      type: TournamentType.TEXAS_SCRAMBLE, teamsFinalized: true}}}, '');

    fixture.detectChanges();

    expect(component.teamTournament).toBeTrue();
    expect(component.roundTeams.get(5)!.map(t => t.teamNumber)).toEqual([1, 2]);
    expect(fixture.nativeElement.textContent).toContain('a/b');
    expect(fixture.nativeElement.textContent).toContain('c/d');

    component.addTeamRound(component.rounds[0], teams[1]);
    expect(add).toHaveBeenCalledWith(texasRound, 1, 3);
    expect(component.roundTeams.get(5)!.map(t => t.teamNumber)).toEqual([1]);
    expect(component.rounds).toHaveSize(1);

    component.addTeamRound(component.rounds[0], teams[0]);
    expect(component.rounds).toHaveSize(0);
  });


  afterAll(() => {
    TestBed.resetTestingModule();
  });
});

