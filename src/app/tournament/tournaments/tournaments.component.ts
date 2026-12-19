import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { faSearchPlus, IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { AuthenticationService} from '@/_services';
import { Router, RouterModule, Routes } from '@angular/router';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { tap } from 'rxjs/operators';
import { Tournament, TournamentStatus } from '../_models';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { CommonModule } from '@angular/common';
import { AuthGuard } from '@/_helpers/auth.guard';
import { TournamentResultsComponent } from '../tournament-results/tournament-results.component';
import { TournamentRoundsComponent } from '../tournament-rounds/tournament-rounds.component';
import { AddTournamentComponent } from '../add-tournament/add-tournament.component';
import { AddRoundComponent } from '../add-round/add-round.component';
import { AddTeamRoundComponent } from '../add-team-round/add-team-round.component';
import { AddFbTeamRoundComponent } from '../add-fb-team-round/add-fb-team-round.component';
import { CourseInfoComponent } from '../course-info/course-info.component';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { tournamentTypeConfig } from '../_helpers/tournament-type.registry';

@Component({
    selector: 'app-tournaments',
    imports: [RouterModule,
        FontAwesomeModule,
        CommonModule,
        LoadingDirective],
    changeDetection: ChangeDetectionStrategy.Eager,
    templateUrl: './tournaments.component.html'
})
export class TournamentsComponent implements OnInit {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly navigationService = inject(TournamentNavigationService);


  readonly PAGE_SIZE = 10;

  page: number;
  faSearchPlus: IconDefinition;
  tournaments: Tournament[];
  display: boolean;
  statusOpen: boolean = TournamentStatus.STATUS_OPEN;
  statusClose: boolean = TournamentStatus.STATUS_CLOSE;

  ngOnInit(): void {

    this.display = false;
    this.page = 0;

    if (this.authenticationService.currentPlayerValue === null) {
      this.authenticationService.logout();
      this.router.navigate(['/login']).catch(error => console.log(error));
    } else {
      this.faSearchPlus = faSearchPlus;
      this.getTournaments();
    }
  }

  getTournaments(): void {
    this.tournamentHttpService.getTournaments(this.page).pipe(
      tap(
        (retTournaments: Tournament[]) => {
          this.tournaments = retTournaments;
          this.display = true;
      })
    ).subscribe();
  }


  showTournament(tournament: Tournament) {
    this.navigationService.init();
    this.navigationService.tournament.set(tournament);
    this.router.navigate(['tournaments/tournamentResults']).catch(error => console.log(error));
  }

  typeLabel(tournament: Tournament): string {
    return tournamentTypeConfig(tournament).shortLabel;
  }

  onNext() {
    if (this.tournaments.length === this.PAGE_SIZE) {
      this.page++;
      this.getTournaments();
    }
  }

  onPrevious() {
    if (this.page > 0) {
      this.page--;
      this.getTournaments();
    }
  }
}

export const tournamentRoutes: Routes = [

  { path: '', component: TournamentsComponent, canActivate: [AuthGuard] },
  { path: 'tournaments', component: TournamentsComponent, canActivate: [AuthGuard] },
  { path: 'tournamentResults', component: TournamentResultsComponent, canActivate: [AuthGuard] },
  { path: 'tournamentRounds', component: TournamentRoundsComponent, canActivate: [AuthGuard] },
  { path: 'addTournament', component: AddTournamentComponent, canActivate: [AuthGuard] },
  { path: 'addRound', component: AddRoundComponent, canActivate: [AuthGuard] },
  { path: 'addTeamRound', component: AddTeamRoundComponent, canActivate: [AuthGuard] },
  { path: 'addFbTeamRound', component: AddFbTeamRoundComponent, canActivate: [AuthGuard] },
  { path: 'courseInfo', component: CourseInfoComponent, canActivate: [AuthGuard] },

];
