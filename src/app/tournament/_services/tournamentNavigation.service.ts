import { TeeTimeParameters } from '../_models/teeTimeParameters';
import { Tournament } from '@/tournament/_models/tournament';
import { TournamentPlayer } from '@/tournament/_models/tournamentPlayer';
import { Injectable, computed, signal } from '@angular/core';
import { TeeTime, TeeTimeModification, TournamentResult, TournamentStatus, TournamentTeam } from '../_models';
import { updateTeeTimes } from '../_helpers/common';
import { tournamentTypeConfig } from '../_helpers/tournament-type.registry';

@Injectable({ providedIn: 'root' })
export class TournamentNavigationService {

  public modification = false;
  public loadTeeTimesFlag = false;

  public teeTimesChecked = signal<boolean>(false);
  public teeTimeModification = signal<TeeTimeModification>({});
  public tournamentPlayers = signal<TournamentPlayer[]>(null);
  public tournament = signal<Tournament>(undefined);
  public typeConfig = computed(() => tournamentTypeConfig(this.tournament()));
  public teeTimeParameters = signal<TeeTimeParameters>(undefined);
  public teeTimes = computed(() => {

    const teeTimes: TeeTime[] = updateTeeTimes(this.teeTimeParameters(),
                                               this.tournamentPlayers(),
                                               this.tournamentResults(),
                                               this.teeTimeModification(),
                                               this.modification,
                                               this.loadTeeTimesFlag);
    this.modification = false;
    return teeTimes;

  });

  public tournamentResults = signal<TournamentResult[]>(undefined);

  // teams of a team tournament (Texas Scramble); teamsChanged marks a draft not saved yet
  public teams = signal<TournamentTeam[] | undefined>(undefined);
  public teamsChecked = signal<boolean>(false);
  public teamsChanged = signal<boolean>(false);
  // the draft cannot be edited while it is being finalized
  public teamsLocked = signal<boolean>(false);

  init() {
    this.tournamentPlayers.set(undefined);
    this.teeTimeParameters.set(undefined);
    this.teeTimesChecked.set(false);
    this.tournamentResults.set(undefined);
    this.teams.set(undefined);
    this.teamsChecked.set(false);
    this.teamsChanged.set(false);
    this.teamsLocked.set(false);
    this.modification = false;
    this.loadTeeTimesFlag = false;
  }

  // marks the teams of the tournament as finalized unless another tournament is selected in the meantime
  setTeamsFinalized(tournamentId: number | undefined) {
    this.tournament.update(tournament =>
      tournament?.id === tournamentId ? { ...tournament, teamsFinalized: true } : tournament);
  }

  // publishes a new tournament object (instead of mutating it) so the computed values depending on the status are recomputed
  setTournamentClosed(tournamentId: number | undefined) {
    this.tournament.update(tournament =>
      tournament?.id === tournamentId ? { ...tournament, status: TournamentStatus.STATUS_CLOSE } : tournament);
  }

}


