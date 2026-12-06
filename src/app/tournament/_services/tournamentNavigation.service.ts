import { TeeTimeParameters } from '../_models/teeTimeParameters';
import { Tournament } from '@/tournament/_models/tournament';
import { TournamentPlayer } from '@/tournament/_models/tournamentPlayer';
import { Injectable, computed, signal } from '@angular/core';
import { TeeTime, TeeTimeModification, TournamentResult, TournamentTeam } from '../_models';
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

  init() {
    this.tournamentPlayers.set(undefined);
    this.teeTimeParameters.set(undefined);
    this.teeTimesChecked.set(false);
    this.tournamentResults.set(undefined);
    this.teams.set(undefined);
    this.teamsChecked.set(false);
    this.teamsChanged.set(false);
    this.modification = false;
    this.loadTeeTimesFlag = false;
  }

  // marks the teams of the current tournament as finalized
  setTeamsFinalized() {
    this.tournament.update(tournament => ({ ...tournament, teamsFinalized: true }));
  }

}


