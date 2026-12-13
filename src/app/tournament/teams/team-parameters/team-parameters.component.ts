import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { TournamentNavigationService } from '../../_services';
import { TeamAssignmentMode } from '../../_models';
import { generateTeams, teamSizes } from '../../_helpers/teams';

@Component({
  selector: 'app-team-parameters',
  imports: [FormsModule, MatSelectModule],
  templateUrl: './team-parameters.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamParametersComponent {
  readonly navigationService = inject(TournamentNavigationService);

  readonly TeamAssignmentMode = TeamAssignmentMode;
  readonly assignment = signal<number>(TeamAssignmentMode.HCP);

  generate() {

    if (this.navigationService.teamsLocked()) {
      return;
    }
    const players = this.navigationService.tournamentPlayers() ?? [];
    this.navigationService.teams.set(generateTeams(players, this.navigationService.tournament().teamSizeMode, this.assignment()));
    this.navigationService.teamsChanged.set(true);
  }

  // number of players that do not fit the team size mode and stay unassigned after the generation
  notFitting(): number {
    const players = this.navigationService.tournamentPlayers()?.length ?? 0;
    return players - teamSizes(players, this.navigationService.tournament().teamSizeMode).reduce((sum, size) => sum + size, 0);
  }
}
