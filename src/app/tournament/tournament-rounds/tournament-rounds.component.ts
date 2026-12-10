import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { Round } from '@/_models';
import { AlertService, AuthenticationService } from '@/_services';
import { IconDefinition, faPlusCircle } from '@fortawesome/free-solid-svg-icons';
import { Router, RouterModule } from '@angular/router';
import { TournamentHttpService } from '../_services';
import { map, mergeMap } from 'rxjs/operators';
import { forkJoin, of } from 'rxjs';
import { Tournament, TournamentTeam } from '../_models';
import { tournamentTypeConfig } from '../_helpers/tournament-type.registry';
import { teamLabel } from '../_helpers/teams';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { CommonModule } from '@angular/common';
import { ConfirmationDialogComponent } from '@/confirmation-dialog/confirmation-dialog.component';
import { MatDialog } from '@angular/material/dialog';

@Component({
    selector: 'app-tournament-rounds',
    imports: [RouterModule,
        FontAwesomeModule,
        CommonModule],
    providers: [TournamentHttpService],
    templateUrl: './tournament-rounds.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./tournament-rounds.component.css']
})
export class TournamentRoundsComponent implements OnInit {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly alertService = inject(AlertService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);


  faPlusCircle: IconDefinition;
  
  tournament: Tournament;
  rounds: Round[];
  // Texas Scramble: tournament teams that played each round, by round id
  roundTeams = new Map<number, TournamentTeam[]>();
  teamTournament = false;
  readonly teamLabel = teamLabel;

  ngOnInit(): void {

    if (history.state.data === undefined || this.authenticationService.currentPlayerValue === null) {
      this.authenticationService.logout();
      this.router.navigate(['/login']).catch(error => console.log(error));
    } else {
      this.faPlusCircle = faPlusCircle;
      this.tournament = history.state.data.tournament;
      this.teamTournament = tournamentTypeConfig(this.tournament).teams;

      const teams$ = this.teamTournament ? this.tournamentHttpService.getTeams(this.tournament.id).pipe(map(t => t.teams)) : of([]);

      forkJoin([this.tournamentHttpService.getTournamentRounds(this.tournament.id), teams$])
        .subscribe(([retRounds, teams]: [Round[], TournamentTeam[]]) => {
          this.rounds = retRounds;
          retRounds.forEach(round => this.roundTeams.set(round.id, this.teamsOfRound(round, teams)));
        });
    }
  }

  // the teams whose all members played the round
  private teamsOfRound(round: Round, teams: TournamentTeam[]): TournamentTeam[] {
    const playerIds = new Set(round.player.map(player => player.id));
    return teams.filter(team => team.players.every(member => playerIds.has(member.playerId)));
  }

  addTeamRound(round: Round, team: TournamentTeam) {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });

    dialogRef.componentInstance.confirmMessage = $localize`:@@tourRunds-addTeamConf:Are you sure you want add round played at ${round.roundDate} for team ${teamLabel(team)}?`;
    dialogRef.afterClosed()
      .pipe(
          mergeMap((result) => {
            if (result) {
              // any team player identifies the team on the backend
              return this.tournamentHttpService.addRoundToTournament(round, this.tournament.id, team.players[0].playerId);
            }
            return Promise.resolve(undefined);
          }),
        )
      .subscribe((status: unknown) => {
        if (status === undefined) {
          return;
        }

        this.alertService.success($localize`:@@tourRunds-succ:Round successfully added to tournamnet`, false);
        const remaining = this.roundTeams.get(round.id).filter(t => t.teamNumber !== team.teamNumber);
        this.roundTeams.set(round.id, remaining);
        if (remaining.length === 0) {
          this.rounds = this.rounds.filter(r => r.id !== round.id);
        }
    });
  }

  addRound(round: Round, playerId: number) {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });

    dialogRef.componentInstance.confirmMessage = $localize`:@@tourRunds-addConf:Are you sure you want add round played at ${round.roundDate} for player ${round.player.find(p => p.id === playerId)?.nick}?`;
    dialogRef.afterClosed()
      .pipe(
          // process dialog result
          mergeMap((result) => {
            if (result) {
              return this.tournamentHttpService.addRoundToTournament(round, this.tournament.id, playerId);
            } 
            return Promise.resolve(undefined);
          }),
        )
      .subscribe((status: unknown) => {
        if (status === undefined) {
          return;
        }

        this.alertService.success($localize`:@@tourRunds-succ:Round successfully added to tournamnet`, false);
        // remove that round from the list
        if (round.player.length === 1) {
          this.rounds = this.rounds.filter(r => r.id !== round.id);
        }  else {
          round.player = round.player.filter(player => player.id !== playerId);
        }
    });







   
  }
}
