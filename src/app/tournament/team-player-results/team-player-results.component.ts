import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faMinusCircle, faPencil, faSearchPlus } from '@fortawesome/free-solid-svg-icons';
import { tap } from 'rxjs';
import { Round } from '@/_models/round';
import { AuthenticationService } from '@/_services';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { TournamentResult, TournamentRound, TournamentRoundPlayer, TournamentStatus } from '../_models';

/**
 * Rounds of a team result: the HCP, the playing handicap of the team and the team strokes of each round (Texas
 * Scramble) or the playing handicaps of the team players (Four Ball Stroke Play).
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

  // Four Ball: the playing handicaps of the team players instead of the team HCP
  readonly playersVariant = computed(() => this.navigationService.typeConfig().roundDetails === 'players');

  // players of the round in the team order
  sortedPlayers(tournamentRound: TournamentRound): TournamentRoundPlayer[] {
    return [...(tournamentRound.players ?? [])].sort((p1, p2) => p1.position - p2.position);
  }

  // playing handicaps of the team players in the team order, e.g. 12 / 8
  playingHcpLabel(tournamentRound: TournamentRound): string {
    return this.sortedPlayers(tournamentRound).map(player => player.playingHcp).join(' / ');
  }

  // tees of the team players in the team order, e.g. yellow / red
  teeLabel(tournamentRound: TournamentRound): string {
    return this.sortedPlayers(tournamentRound).map(player => player.tee).join(' / ');
  }

  // nicks of the team players resolved from the team of the result, the tournament players are the fallback
  playersTitle(tournamentRound: TournamentRound): string {
    return this.sortedPlayers(tournamentRound).map(player =>
      this.tournamentResult().team?.players.find(p => p.playerId === player.playerId)?.nick ??
      this.navigationService.tournamentPlayers()?.find(p => p.playerId === player.playerId)?.nick ??
      '').join(' / ');
  }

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

    void this.router.navigate([this.navigationService.typeConfig().addRoundOnBehalfRoute], {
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
