import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { TournamentNavigationService } from '../../_services';
import { TeamAssignmentMode, TeamSizeMode, TournamentType } from '../../_models';
import { TeamParametersComponent } from './team-parameters.component';

describe('TeamParametersComponent', () => {
  let component: TeamParametersComponent;
  let fixture: ComponentFixture<TeamParametersComponent>;
  let navigationService: TournamentNavigationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamParametersComponent, BrowserAnimationsModule]
    }).compileComponents();

    navigationService = TestBed.inject(TournamentNavigationService);
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30',
      player: { id: 1 }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO });
    navigationService.tournamentPlayers.set([
      { playerId: 1, nick: 'p1', whs: 40 }, { playerId: 2, nick: 'p2', whs: 10 }, { playerId: 3, nick: 'p3', whs: 20 }
    ]);

    fixture = TestBed.createComponent(TeamParametersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should generate balanced teams and mark the draft as changed', () => {
    component.assignment.set(TeamAssignmentMode.HCP);
    component.generate();

    expect(navigationService.teams()!.map(t => t.players.map(p => p.playerId))).toEqual([[2, 1]]);
    expect(navigationService.teamsChanged()).toBeTrue();
  });

  it('should report the players not fitting the team size', () => {
    expect(component.notFitting()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Players not fitting the team size: 1');
  });
});
