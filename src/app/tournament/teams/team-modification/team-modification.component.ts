import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { AlertService } from '@/_services/alert.service';
import { TournamentNavigationService } from '../../_services';
import { NEW_TEAM, TeamModification, TournamentTeam, UNASSIGNED } from '../../_models';
import { allowedTeamSizes, maxTeamSize, modifyTeams, teamIndex, TeamIndex, validateTeams } from '../../_helpers/teams';

/**
 * Editor of the draft teams, the same interaction as the tee time modifications: click a player and then
 * another player to swap them, or a team header to move the player into the team (or a new team, or out of
 * the teams). Clicking the selected player again cancels the selection.
 */
@Component({
  selector: 'app-team-modification',
  imports: [NgClass],
  templateUrl: './team-modification.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamModificationComponent {
  readonly navigationService = inject(TournamentNavigationService);
  private readonly alertService = inject(AlertService);

  readonly NEW_TEAM = NEW_TEAM;
  readonly UNASSIGNED = UNASSIGNED;

  readonly selected = signal<number | undefined>(undefined);

  readonly teams = computed(() => this.navigationService.teams() ?? []);
  readonly validation = computed(() => validateTeams(this.teams(),
                                                     this.navigationService.tournamentPlayers() ?? [],
                                                     this.navigationService.tournament().teamSizeMode));
  readonly indexes = computed<(TeamIndex | undefined)[]>(() =>
    this.navigationService.typeConfig().teamIndex ?
      this.teams().map(team => teamIndex(team, this.navigationService.tournamentPlayers() ?? [])) : []);

  whs(playerId: number): number | undefined {
    return this.navigationService.tournamentPlayers()?.find(p => p.playerId === playerId)?.whs;
  }

  isInvalid(team: TournamentTeam): boolean {
    return !allowedTeamSizes(this.navigationService.tournament().teamSizeMode).includes(team.players.length);
  }

  selectPlayer(playerId: number) {

    if (this.navigationService.teamsLocked()) {
      return;
    }
    const selected = this.selected();

    if (selected === undefined) {
      this.selected.set(playerId);
      return;
    }

    this.selected.set(undefined);
    if (selected === playerId || (this.teamOf(selected) === UNASSIGNED && this.teamOf(playerId) === UNASSIGNED)) {
      return;
    }

    this.apply({ playerId: selected, swapWithPlayerId: playerId });
  }

  selectTeam(teamNumber: number) {

    if (this.navigationService.teamsLocked()) {
      return;
    }
    const selected = this.selected();
    if (selected === undefined) {
      return;
    }
    this.selected.set(undefined);

    if (this.teamOf(selected) === teamNumber) {
      return;
    }

    const target = this.teams().find(team => team.teamNumber === teamNumber);
    if (target && target.players.length >= maxTeamSize(this.navigationService.tournament().teamSizeMode)) {
      this.alertService.error($localize`:@@teams-teamFull:The team already has the maximum number of players`, false);
      return;
    }

    this.apply({ playerId: selected, targetTeam: teamNumber });
  }

  private apply(modification: TeamModification) {
    this.navigationService.teams.set(modifyTeams(this.teams(), modification, this.navigationService.tournamentPlayers() ?? []));
    this.navigationService.teamsChanged.set(true);
  }

  private teamOf(playerId: number): number {
    return this.teams().find(team => team.players.some(p => p.playerId === playerId))?.teamNumber ?? UNASSIGNED;
  }
}
