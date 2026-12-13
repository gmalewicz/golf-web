import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Observable, firstValueFrom, forkJoin, map, mergeMap, of, switchMap, tap } from 'rxjs';
import { AlertService, AuthenticationService } from '@/_services';
import { ConfirmationDialogComponent } from '@/confirmation-dialog/confirmation-dialog.component';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { TournamentHttpService, TournamentNavigationService } from '../../_services';
import { TournamentPlayer, TournamentTeam, TournamentTeams } from '../../_models';
import { validateTeams } from '../../_helpers/teams';
import { TeamParametersComponent } from '../team-parameters/team-parameters.component';
import { TeamModificationComponent } from '../team-modification/team-modification.component';
import { TeamPreviewComponent } from '../team-preview/team-preview.component';

@Component({
  selector: 'app-teams',
  imports: [TeamParametersComponent, TeamModificationComponent, TeamPreviewComponent, LoadingDirective],
  templateUrl: './teams.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamsComponent implements OnInit {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly alertService = inject(AlertService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly navigationService = inject(TournamentNavigationService);

  readonly MODE_PLAYER_NOT_FINALIZED = 0;
  readonly MODE_PLAYER_FINALIZED = 1;
  readonly MODE_OWNER_DRAFT = 2;
  readonly MODE_OWNER_FINALIZED = 3;

  readonly mode = signal<number | undefined>(undefined);
  readonly loadFailed = signal(false);
  readonly saveInProgress = signal(false);
  readonly finalizeInProgress = signal(false);
  readonly deleteInProgress = signal(false);
  // any of the mutations of the teams is running
  readonly mutationInProgress = computed(() => this.saveInProgress() || this.finalizeInProgress() || this.deleteInProgress());

  readonly validation = computed(() => validateTeams(this.navigationService.teams() ?? [],
                                                     this.navigationService.tournamentPlayers() ?? [],
                                                     this.navigationService.tournament().teamSizeMode));

  ngOnInit(): void {
    this.load();
  }

  // also the retry action of a failed load
  load() {

    const tournamentId = this.navigationService.tournament().id!;

    this.loadFailed.set(false);
    forkJoin([this.tournamentHttpService.getTeams(tournamentId),
              this.tournamentHttpService.getTournamentPlayers(tournamentId)]).pipe(
      tap(([teams, players]) => {
        this.navigationService.tournamentPlayers.set(players);
        this.navigationService.teams.set(this.mergeDraft(teams, players));
        this.navigationService.teamsChecked.set(true);
        if (teams.finalized && !this.navigationService.tournament().teamsFinalized) {
          this.navigationService.setTeamsFinalized(tournamentId);
        }
        this.setUpMode(teams.finalized);
      }),
      // a response arriving after the component is gone must not write into the shared state
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({ error: () => this.loadFailed.set(true) });
  }

  // a draft not saved yet is kept, players removed from the tournament are removed from it
  private mergeDraft(teams: TournamentTeams, players: TournamentPlayer[]): TournamentTeam[] {

    if (!this.navigationService.teamsChanged() || teams.finalized) {
      this.navigationService.teamsChanged.set(false);
      return teams.teams;
    }

    const playerIds = new Set(players.map(p => p.playerId));
    return (this.navigationService.teams() ?? [])
      .map(team => ({ ...team, players: team.players.filter(p => playerIds.has(p.playerId)) }))
      .filter(team => team.players.length > 0)
      .map((team, idx) => ({ ...team, teamNumber: idx + 1 }));
  }

  private isOwner(): boolean {
    return this.navigationService.tournament().player?.id === this.authenticationService.currentPlayerValue?.id;
  }

  setUpMode(finalized: boolean) {
    if (this.isOwner()) {
      this.mode.set(finalized ? this.MODE_OWNER_FINALIZED : this.MODE_OWNER_DRAFT);
    } else {
      this.mode.set(finalized ? this.MODE_PLAYER_FINALIZED : this.MODE_PLAYER_NOT_FINALIZED);
    }
  }

  // the draft is marked as saved only when it has not been edited since the request was sent
  private save$(): Observable<void> {
    const draft = this.navigationService.teams() ?? [];
    return this.tournamentHttpService.saveTeams(this.navigationService.tournament().id!, draft)
      .pipe(tap(() => {
        if ((this.navigationService.teams() ?? []) === draft) {
          this.navigationService.teamsChanged.set(false);
        }
      }));
  }

  saveTeams() {
    this.saveInProgress.set(true);
    this.save$().subscribe({
      next: () => {
        this.saveInProgress.set(false);
        this.alertService.success($localize`:@@teams-saveMsg:Teams successfully saved`, false);
      },
      error: () => this.saveInProgress.set(false)
    });
  }

  finalizeTeams() {

    if (!this.validation().valid) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage =
      $localize`:@@teams-finalizeConf:Are you sure you want to finalize the teams? The teams and the players cannot be changed afterwards.`;
    dialogRef.afterClosed()
      .pipe(
        mergeMap((result: boolean) => {
          // the draft may have been edited while the dialog was open
          if (!result || !this.validation().valid) {
            return Promise.resolve(undefined);
          }
          // freeze the draft until the finalization ends
          const tournamentId = this.navigationService.tournament().id!;
          this.navigationService.teamsLocked.set(true);
          this.finalizeInProgress.set(true);
          const save$ = this.navigationService.teamsChanged() ? this.save$() : of(undefined);
          return firstValueFrom(save$.pipe(
            switchMap(() => this.tournamentHttpService.finalizeTeams(tournamentId)),
            map(() => tournamentId)
          )).catch(() => {
            this.navigationService.teamsLocked.set(false);
            this.finalizeInProgress.set(false);
            return undefined;
          });
        })
      ).subscribe((finalizedId: number | undefined) => {
        if (finalizedId !== undefined) {
          this.navigationService.setTeamsFinalized(finalizedId);
          this.mode.set(this.MODE_OWNER_FINALIZED);
          this.navigationService.teamsLocked.set(false);
          this.finalizeInProgress.set(false);
          this.alertService.success($localize`:@@teams-finalizeMsg:Teams successfully finalized`, false);
        }
      });
  }

  deleteTeams() {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage = $localize`:@@teams-deleteConf:Are you sure you want to delete the teams?`;
    dialogRef.afterClosed()
      .pipe(
        mergeMap((result: boolean) => {
          if (!result) {
            return Promise.resolve(false);
          }
          this.deleteInProgress.set(true);
          return firstValueFrom(this.tournamentHttpService.deleteTeams(this.navigationService.tournament().id!).pipe(map(() => true)))
            .catch(() => {
              this.deleteInProgress.set(false);
              return false;
            });
        })
      ).subscribe((status: boolean) => {
        if (status) {
          this.navigationService.teams.set([]);
          this.navigationService.teamsChanged.set(false);
          this.deleteInProgress.set(false);
          this.alertService.success($localize`:@@teams-deleteMsg:Teams successfully deleted`, false);
        }
      });
  }
}
