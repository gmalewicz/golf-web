import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgClass } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faMinusCircle, faSearchMinus, faSearchPlus } from '@fortawesome/free-solid-svg-icons';
import { finalize, firstValueFrom, map, mergeMap, tap } from 'rxjs';
import { AlertService, AuthenticationService } from '@/_services';
import { ConfirmationDialogComponent } from '@/confirmation-dialog/confirmation-dialog.component';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { TournamentResult, TournamentRound, TournamentStatus } from '../_models';
import { resultPlaces, sortTeamResults, teamLabel } from '../_helpers/teams';
import { TeamPlayerResultsComponent } from '../team-player-results/team-player-results.component';

/**
 * Results of a team tournament (Texas Scramble): place, team, Strokes Net and played rounds. The results are shown
 * in the ranking order, teams without a stroke round last, whatever the order of the shared results list is.
 */
@Component({
  selector: 'app-team-results',
  imports: [NgClass, FontAwesomeModule, TeamPlayerResultsComponent],
  templateUrl: './team-results.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamResultsComponent {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly alertService = inject(AlertService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly navigationService = inject(TournamentNavigationService);

  readonly refresh = output<void>();

  readonly faSearchPlus = faSearchPlus;
  readonly faSearchMinus = faSearchMinus;
  readonly faMinusCircle = faMinusCircle;

  readonly results = computed(() =>
    sortTeamResults(this.navigationService.tournamentResults() ?? [], this.navigationService.tournament().bestRounds));
  readonly places = computed(() => resultPlaces(this.results(), this.navigationService.tournament().bestRounds));
  readonly ownerOfOpenTournament = computed(() =>
    this.navigationService.tournament().player?.id === this.authenticationService.currentPlayerValue?.id &&
    this.navigationService.tournament().status === TournamentStatus.STATUS_OPEN);

  // displayed rounds per result id
  readonly rounds = signal<Record<number, TournamentRound[]>>({});
  // ids of the results whose rounds are being loaded, each request clears only its own result
  readonly loadingRounds = signal<ReadonlySet<number>>(new Set());

  readonly teamLabel = teamLabel;

  showRoundsLabel(result: TournamentResult): string {
    const team = teamLabel(result.team);
    return $localize`:@@teamRes-showRounds:Show the rounds of the team ${team}:team:`;
  }

  hideRoundsLabel(result: TournamentResult): string {
    const team = teamLabel(result.team);
    return $localize`:@@teamRes-hideRounds:Hide the rounds of the team ${team}:team:`;
  }

  deleteResultLabel(result: TournamentResult): string {
    const team = teamLabel(result.team);
    return $localize`:@@teamRes-deleteResult:Delete the result of the team ${team}:team:`;
  }

  placeClass(idx: number): Record<string, boolean> {
    const place = this.places()[idx];
    return { 'golf-red': place === 1, 'golf-orange': place === 2, 'golf-gold': place === 3 };
  }

  showRounds(result: TournamentResult) {

    const resultId = result.id!;
    if (this.loadingRounds().has(resultId)) {
      return;
    }

    this.loadingRounds.update(ids => new Set(ids).add(resultId));
    this.tournamentHttpService.getTournamentResultRounds(resultId).pipe(
      tap(rounds => this.rounds.update(current => ({ ...current, [resultId]: rounds }))),
      finalize(() => this.loadingRounds.update(ids => {
        const remaining = new Set(ids);
        remaining.delete(resultId);
        return remaining;
      })),
      takeUntilDestroyed(this.destroyRef)
    // the failure is reported by the HTTP layer, finalize clears the spinner
    ).subscribe({ error: () => undefined });
  }

  hideRounds(result: TournamentResult) {
    this.rounds.update(current => {
      const copy = { ...current };
      delete copy[result.id!];
      return copy;
    });
  }

  onRoundsChanged() {
    this.rounds.set({});
    this.refresh.emit();
  }

  deleteResult(resultId: number) {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage = $localize`:@@tourRes-delConf:Are you sure you want to delete result?`;
    dialogRef.afterClosed()
      .pipe(
        mergeMap((result: boolean) => {
          if (result) {
            return firstValueFrom(this.tournamentHttpService.deleteResult(resultId).pipe(map(() => true)));
          }
          return Promise.resolve(false);
        }),
        takeUntilDestroyed(this.destroyRef)
      ).subscribe((status: boolean) => {
        if (status) {
          this.alertService.success($localize`:@@tourRes-delSucc:Result successfuly deleted`, false);
          this.navigationService.tournamentResults.update(results => [...results].filter(rs => rs.id !== resultId));
        }
      });
  }
}
