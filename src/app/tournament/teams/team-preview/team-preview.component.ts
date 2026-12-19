import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TournamentNavigationService } from '../../_services';
import { teamIndex, TeamIndex } from '../../_helpers/teams';

/**
 * Read-only list of the teams: players with WHS, the allowance applied to each player and the indicative team index.
 */
@Component({
  selector: 'app-team-preview',
  templateUrl: './team-preview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamPreviewComponent {
  readonly navigationService = inject(TournamentNavigationService);

  readonly teams = computed(() => this.navigationService.teams() ?? []);
  readonly indexes = computed<(TeamIndex | undefined)[]>(() =>
    this.navigationService.typeConfig().teamIndex ?
      this.teams().map(team => teamIndex(team, this.navigationService.tournamentPlayers() ?? [])) : []);

  whs(playerId: number): number | undefined {
    return this.navigationService.tournamentPlayers()?.find(p => p.playerId === playerId)?.whs;
  }
}
