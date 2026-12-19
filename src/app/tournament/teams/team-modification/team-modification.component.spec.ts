import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertService } from '@/_services';
import { alertServiceStub } from '@/_helpers/test.helper';
import { TournamentNavigationService } from '../../_services';
import { NEW_TEAM, TeamSizeMode, TournamentType, UNASSIGNED } from '../../_models';
import { TeamModificationComponent } from './team-modification.component';

describe('TeamModificationComponent', () => {
  let component: TeamModificationComponent;
  let fixture: ComponentFixture<TeamModificationComponent>;
  let navigationService: TournamentNavigationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamModificationComponent],
      providers: [{ provide: AlertService, useValue: alertServiceStub }]
    }).compileComponents();

    navigationService = TestBed.inject(TournamentNavigationService);
    navigationService.init();
    navigationService.tournament.set({ id: 1, name: 'test', startDate: '2026/06/01', endDate: '2026/06/30',
      player: { id: 1 }, type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.TWO });
    navigationService.tournamentPlayers.set([
      { playerId: 1, nick: 'p1', whs: 10 }, { playerId: 2, nick: 'p2', whs: 20 },
      { playerId: 3, nick: 'p3', whs: 30 }, { playerId: 4, nick: 'p4', whs: 40 }, { playerId: 5, nick: 'p5', whs: 50 }
    ]);
    navigationService.teams.set([
      { teamNumber: 1, players: [{ playerId: 1, nick: 'p1' }, { playerId: 2, nick: 'p2' }] },
      { teamNumber: 2, players: [{ playerId: 3, nick: 'p3' }] }
    ]);

    fixture = TestBed.createComponent(TeamModificationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const teamIds = () => navigationService.teams()!.map(t => t.players.map(p => p.playerId));

  it('should mark the invalid team and list the unassigned players', () => {
    expect(fixture.nativeElement.querySelector('#teams-tbl').textContent).toContain('(invalid)');
    expect(component.validation().unassigned.map(p => p.playerId)).toEqual([4, 5]);
    expect(component.indexes()[0]).toEqual({ index: 6.5, allowances: [35, 15] });
  });

  it('should swap two selected players', () => {
    component.selectPlayer(1);
    expect(component.selected()).toBe(1);
    component.selectPlayer(3);

    expect(teamIds()).toEqual([[3, 2], [1]]);
    expect(component.selected()).toBeUndefined();
    expect(navigationService.teamsChanged()).toBeTrue();
  });

  it('should cancel the selection when the same player is clicked', () => {
    component.selectPlayer(1);
    component.selectPlayer(1);
    expect(component.selected()).toBeUndefined();
    expect(navigationService.teamsChanged()).toBeFalse();
  });

  it('should move the selected player to a team', () => {
    component.selectPlayer(4);
    component.selectTeam(2);
    expect(teamIds()).toEqual([[1, 2], [3, 4]]);
  });

  it('should not move a player to a full team', () => {
    const error = spyOn(alertServiceStub, 'error');
    component.selectPlayer(3);
    component.selectTeam(1);
    expect(error).toHaveBeenCalled();
    expect(teamIds()).toEqual([[1, 2], [3]]);
  });

  it('should move the selected player to a new team and out of the teams', () => {
    component.selectPlayer(2);
    component.selectTeam(NEW_TEAM);
    expect(teamIds()).toEqual([[1], [3], [2]]);

    component.selectPlayer(3);
    component.selectTeam(UNASSIGNED);
    expect(teamIds()).toEqual([[1], [2]]);
  });

  it('should ignore a team click without a selected player', () => {
    component.selectTeam(2);
    expect(navigationService.teamsChanged()).toBeFalse();
  });

  it('should show the players with their HCP and no team index for Four Ball Stroke Play', () => {
    navigationService.tournament.update(tournament => ({ ...tournament, type: TournamentType.FOUR_BALL_STROKE_PLAY }));
    fixture.detectChanges();

    expect(component.indexes()).toEqual([]);
    const headers = [...fixture.nativeElement.querySelectorAll('#teams-tbl th')].map((th: HTMLElement) => th.id);
    expect(headers).toEqual(['team', 'player', 'whs']);
    expect(fixture.nativeElement.querySelector('#teams-tbl').textContent).not.toContain('%');
    // the teams of 2 players are validated as for Texas Scramble
    expect(component.validation().invalidTeams).toEqual([2]);
  });
});
