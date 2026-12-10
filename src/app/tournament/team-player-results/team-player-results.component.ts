import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faMinusCircle, faPencil, faSearchPlus } from '@fortawesome/free-solid-svg-icons';
import { tap } from 'rxjs';
import { Round } from '@/_models/round';
import { AuthenticationService } from '@/_services';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { TournamentResult, TournamentRound, TournamentStatus } from '../_models';

/**
 * Rounds of a team result: the HCP, the playing handicap of the team and the team strokes of each round.
 */
@Component({
  selector: 'app-team-player-results',
  imports: [FontAwesomeModule],
  templateUrl: './team-player-results.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamPlayerResultsComponent {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly navigationService = inject(TournamentNavigationService);

  readonly tournamentResult = input.required<TournamentResult>();
  readonly tournamentRounds = input.required<TournamentRound[]>();
  readonly notify = output<void>();

  readonly faSearchPlus = faSearchPlus;
  readonly faMinusCircle = faMinusCircle;
  readonly faPencil = faPencil;

  readonly ownerOfOpenTournament = computed(() =>
    this.navigationService.tournament().player?.id === this.authenticationService.currentPlayerValue?.id &&
    this.navigationService.tournament().status === TournamentStatus.STATUS_OPEN);

  showRoundLabel(no: number): string {
    return $localize`:@@teamRes-showRound:Show round ${no}:no:`;
  }

  editRoundLabel(no: number): string {
    return $localize`:@@teamRes-editRound:Edit round ${no}:no:`;
  }

  deleteRoundLabel(no: number): string {
    return $localize`:@@teamRes-deleteRound:Delete round ${no}:no:`;
  }

  showRound(roundId: number) {

    this.tournamentHttpService.getRound(roundId).pipe(
      tap((round: Round) => {
        void this.router.navigate(['/round/'], { state: { data: { round, tournamentRound: true } } });
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe();
  }

  editRound(tournamentRound: TournamentRound) {

    void this.router.navigate(['/tournaments/addTeamRound'], {
      state: {
        data: {
          tournament: this.navigationService.tournament(),
          team: this.tournamentResult().team,
          roundId: tournamentRound.roundId
        }
      }
    });
  }

  deleteRound(roundId: number) {

    this.tournamentHttpService.deleteRound(this.tournamentResult().id!, roundId).pipe(
      tap(() => this.notify.emit()),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe();
  }
}
