import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, map, of, switchMap, tap } from 'rxjs';
import { Course } from '@/_models/course';
import { Hole } from '@/_models/hole';
import { ScoreCard } from '@/_models/scoreCard';
import { Tee, teeTypes } from '@/_models/tee';
import { AlertService } from '@/_services/alert.service';
import { HttpService } from '@/_services/http.service';
import { TournamentHttpService } from '../_services/tournamentHttp.service';
import { TeamRound, Tournament, TournamentPlayer, TournamentRound, TournamentTeam } from '../_models';
import { teamLabel } from '../_helpers/teams';

export const HOLES = 18;
export const PICKED_UP = 16;

export interface AddedTeamRound {
  team: string;
  tournamentRound: TournamentRound;
}

/**
 * Common part of the screens that enter a team round on behalf of a team: loading of the data, selection of the
 * team and of the tee of each team player, the edit mode and the list of the added rounds. The strokes (one ball
 * of the team or the balls of each player) are handled by the format specific screens.
 * In the edit mode (roundId in the navigation state) the team is locked and the round is replaced.
 */
@Directive()
export abstract class AddTeamRoundBase implements OnInit {
  protected readonly httpService = inject(HttpService);
  protected readonly tournamentHttpService = inject(TournamentHttpService);
  protected readonly alertService = inject(AlertService);
  protected readonly router = inject(Router);
  protected readonly destroyRef = inject(DestroyRef);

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
  readonly addedRounds = signal<AddedTeamRound[]>([]);

  readonly teamLabel = teamLabel;

  // navigation data of the screen: tournament, course (add) or round id and team (edit)
  protected data: { tournament: Tournament; course?: Course; roundId?: number; team?: TournamentTeam } | undefined;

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
          this.applyScoreCards(team, scoreCards);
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

  clear() {
    this.clearScores();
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

    if (!this.scoresComplete()) {
      this.alertService.error($localize`:@@addRound-allHls:All holes must be filled`, false);
      return undefined;
    }

    return {
      courseId: this.course()!.id!,
      playerTees: team.players.map(p => ({ playerId: p.playerId, teeId: this.playerTees()[p.playerId] })),
      ...this.strokesOf(team)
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

  // prefills the strokes of the edited round
  protected abstract applyScoreCards(team: TournamentTeam, scoreCards: ScoreCard[]): void;

  protected abstract clearScores(): void;

  protected abstract scoresComplete(): boolean;

  // the strokes part of the team round (the format specific fields)
  protected abstract strokesOf(team: TournamentTeam): Partial<TeamRound>;
}
