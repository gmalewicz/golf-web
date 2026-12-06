import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { MatSelectModule } from '@angular/material/select';
import { forkJoin, map, of, switchMap, tap } from 'rxjs';
import { Course } from '@/_models/course';
import { Hole } from '@/_models/hole';
import { Tee, teeTypes } from '@/_models/tee';
import { AlertService } from '@/_services/alert.service';
import { HttpService } from '@/_services/http.service';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { RangePipe } from '@/_helpers/range';
import { AutoTabDirective } from '../add-round/AutoTab.directive';
import { TournamentHttpService } from '../_services/tournamentHttp.service';
import { TeamRound, Tournament, TournamentPlayer, TournamentRound, TournamentTeam } from '../_models';
import { teamLabel } from '../_helpers/teams';

const HOLES = 18;
const PICKED_UP = 16;

interface AddedTeamRound {
  team: string;
  tournamentRound: TournamentRound;
}

/**
 * Entry of a Texas Scramble team round on behalf of a team (one ball - the team strokes are entered once).
 * Putts and penalties are not entered; they are not required for a tournament.
 * In the edit mode (roundId in the navigation state) the team is locked and the round is replaced.
 */
@Component({
  selector: 'app-add-team-round',
  imports: [RouterModule, FormsModule, MatSelectModule, AutoTabDirective, RangePipe, LoadingDirective],
  templateUrl: './add-team-round.component.html',
  styleUrl: '../add-round/add-round.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AddTeamRoundComponent implements OnInit {
  private readonly httpService = inject(HttpService);
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly alertService = inject(AlertService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly display = signal(false);
  readonly loadFailed = signal(false);
  readonly submitted = signal(false);

  tournament!: Tournament;
  readonly course = signal<Course | undefined>(undefined);
  readonly holes = signal<Hole[]>([]);
  readonly tees = signal<Tee[]>([]);
  readonly teams = signal<TournamentTeam[]>([]);
  readonly players = signal<TournamentPlayer[]>([]);

  // edit mode
  roundId: number | undefined;

  readonly teamId = signal<number | undefined>(undefined);
  readonly team = computed(() => this.teams().find(t => t.id === this.teamId()));
  // selected tee per player id
  readonly playerTees = signal<Record<number, number>>({});
  readonly score = signal<string[]>(new Array(HOLES).fill(''));
  readonly addedRounds = signal<AddedTeamRound[]>([]);

  readonly first9Total = computed(() => this.total(this.score().slice(0, 9)));
  readonly last9Total = computed(() => this.total(this.score().slice(9, HOLES)));
  readonly grandTotal = computed(() => this.first9Total() === -1 || this.last9Total() === -1 ? -1 : this.first9Total() + this.last9Total());

  readonly teamLabel = teamLabel;

  // navigation data of the screen: tournament, course (add) or round id and team (edit)
  private data: { tournament: Tournament; course?: Course; roundId?: number; team?: TournamentTeam } | undefined;

  ngOnInit(): void {

    const data = history.state?.data;
    if (data?.tournament === undefined || (data.course === undefined && data.roundId === undefined)) {
      void this.router.navigate(['/home']);
      return;
    }

    this.data = data;
    this.tournament = data.tournament;
    this.roundId = data.roundId;
    this.load();
  }

  // loads the data of the form; also the retry action of a failed load
  load() {

    const data = this.data!;
    this.loadFailed.set(false);

    const course$ = this.roundId === undefined ?
      of(data.course as Course) :
      this.tournamentHttpService.getRound(this.roundId).pipe(map(round => round.course));

    course$.pipe(
      switchMap(course => {
        this.course.set(course);
        return forkJoin([
          this.httpService.getHoles(course.id!),
          this.httpService.getTees(course.id!),
          this.tournamentHttpService.getTeams(this.tournament.id!),
          this.tournamentHttpService.getTournamentPlayers(this.tournament.id!),
          this.roundId === undefined ? of([]) : this.httpService.getScoreCards(this.roundId),
          this.roundId === undefined ? of([]) : this.httpService.getPlayersRoundDetails(this.roundId)
        ]);
      }),
      tap(([holes, tees, teams, players, scoreCards, playerRounds]) => {
        this.holes.set(holes);
        this.tees.set(tees);
        this.teams.set(teams.teams);
        this.players.set(players);

        if (this.roundId !== undefined) {
          const team = data.team!;
          this.teamId.set(team.id);
          const scorer = team.players[0].playerId;
          const score = new Array(HOLES).fill('');
          scoreCards.filter(sc => sc.player?.id === scorer)
            .forEach(sc => score[sc.hole - 1] = sc.stroke >= PICKED_UP ? 'x' : String(sc.stroke));
          this.score.set(score);
          const playerTees: Record<number, number> = {};
          playerRounds.filter(pr => team.players.some(p => p.playerId === pr.playerId))
            .forEach(pr => playerTees[pr.playerId!] = pr.teeId);
          this.playerTees.set(playerTees);
        }
        this.display.set(true);
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({ error: () => this.loadFailed.set(true) });
  }

  // 18 holes tees matching the player sex
  teeOptions(playerId: number): Tee[] {
    const sex = this.players().find(p => p.playerId === playerId)?.sex ?? false;
    return this.tees().filter(t => t.teeType === teeTypes.TEE_TYPE_18 && !!t.sex === !!sex);
  }

  onTeamChange(teamId: number) {
    this.teamId.set(teamId);
    this.playerTees.set({});
  }

  onTeeChange(playerId: number, teeId: number) {
    this.playerTees.update(tees => ({ ...tees, [playerId]: teeId }));
  }

  onKey(box: HTMLInputElement, idx: number) {
    const valid = box.value.search('^(1[0-5]|[1-9]|x)$') !== -1;
    if (!valid) {
      box.value = '';
    }
    this.score.update(score => {
      const copy = [...score];
      copy[idx] = valid ? box.value : '';
      return copy;
    });
  }

  private total(score: string[]): number {
    return score.includes('x') ? -1 : score.map(s => +s).reduce((sum, s) => sum + s, 0);
  }

  clear() {
    this.score.set(new Array(HOLES).fill(''));
    if (this.roundId === undefined) {
      this.teamId.set(undefined);
      this.playerTees.set({});
    }
  }

  // validates the entry and returns the team round, undefined when it is not complete
  buildTeamRound(): TeamRound | undefined {

    const team = this.team();
    if (team === undefined || team.players.some(p => this.playerTees()[p.playerId] === undefined)) {
      this.alertService.error($localize`:@@addTeamRnd-noTeam:The team and the tee of each team player must be selected`, false);
      return undefined;
    }

    if (this.score().includes('')) {
      this.alertService.error($localize`:@@addRound-allHls:All holes must be filled`, false);
      return undefined;
    }

    return {
      courseId: this.course()!.id!,
      strokes: this.score().map(s => s === 'x' ? PICKED_UP : +s),
      playerTees: team.players.map(p => ({ playerId: p.playerId, teeId: this.playerTees()[p.playerId] }))
    };
  }

  submit() {

    const teamRound = this.buildTeamRound();
    if (teamRound === undefined) {
      return;
    }
    const team = this.team()!;

    this.submitted.set(true);

    if (this.roundId === undefined) {
      this.tournamentHttpService.addTeamRoundOnBehalf(this.tournament.id!, team.id!, teamRound).pipe(
        takeUntilDestroyed(this.destroyRef)
      ).subscribe({
        next: tournamentRound => {
          this.addedRounds.update(rounds => [...rounds, { team: teamLabel(team), tournamentRound }]);
          this.clear();
          this.submitted.set(false);
        },
        error: () => this.submitted.set(false)
      });
    } else {
      this.tournamentHttpService.updateTeamRoundOnBehalf(this.tournament.id!, team.id!, this.roundId, teamRound).pipe(
        takeUntilDestroyed(this.destroyRef)
      ).subscribe({
        next: () => {
          this.alertService.success($localize`:@@addTeamRnd-updated:The team round has been updated`, true);
          void this.router.navigate(['/tournaments/tournamentResults']);
        },
        error: () => this.submitted.set(false)
      });
    }
  }
}
