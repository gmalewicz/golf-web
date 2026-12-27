import { EagleResultSet } from './../_models/eagleResult';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { from, Observable } from 'rxjs';
import { map, mergeMap, toArray } from 'rxjs/operators';
import { Cycle } from '../_models/cycle';
import { CycleTournament } from '../_models/cycleTournament';
import { CycleResult } from '../_models/cycleResult';

// a tournament can have 1000 players, all requests at once would use up the rate limit
const MAX_PARALLEL_SCORE_CARDS = 6;

@Injectable()
export class CycleHttpService {
  private readonly http = inject(HttpClient);


  // gets cycles
  getCycles(): Observable<Array<Cycle>> {
    return this.http.get<Array<Cycle>>('rest/Cycle');
  }

  // add cycle
  addCycle(cycle: Cycle): Observable<void> {
    return this.http.post<void>('rest/Cycle', cycle);
  }

  // gets cycle tournaments
  getCycleTournaments(cycleId: number): Observable<Array<CycleTournament>> {
    return this.http.get<Array<CycleTournament>>('rest/CycleTournament/' + cycleId);
  }

  // gets eagle results
  getEagleStbResults(tournamentNo: number, classification: number): Observable<unknown> {

    return this.http.get('rest/PzgLivescore/' + tournamentNo + '?format=stb_netto&classification=' + classification);
  }

  // push eagle results for calculation
  addCycleTournament(eagleResultSet: EagleResultSet): Observable<void> {

    return this.http.post<void>('rest/CycleTournament', eagleResultSet);
  }

  // gets eagle results
  getCycleResults(cycleId: number): Observable<Array<CycleResult>> {

    return this.http.get<Array<CycleResult>>('rest/CycleResult/' + cycleId);
  }

  // gets eagle results
  closeCycle(cycleId: number): Observable<void> {

    return this.http.patch<void>('rest/CycleClose/' + cycleId, null);
  }

  // delete the last tournament
  deleteLastTournament(cycle: Cycle): Observable<void> {

    return this.http.post<void>('rest/DeleteCycleTournament', cycle);
  }

  // delete the last tournament
  deleteCycle(cycleId: number): Observable<void> {

    return this.http.delete<void>('rest/Cycle/' + cycleId);
  }

  // gets eagle tournament
  getEagleTournament(tournamentNo: number): Observable<unknown> {

    return this.http.get('rest/PzgTournament/' + tournamentNo);
  }

  // gets eagle scorecard
  getScoreCard(playerNo: number): Observable<unknown> {

    return this.http.get('rest/PzgScorecard/' + playerNo);
  }

  // gets eagle scorecards in the order of the given players
  getScoreCards(playerNos: number[]): Observable<unknown[]> {

    return from(playerNos).pipe(
      mergeMap((playerNo, index) => this.getScoreCard(playerNo).pipe(map((scoreCard) => ({ index, scoreCard }))),
        MAX_PARALLEL_SCORE_CARDS),
      toArray(),
      map((results) => results.toSorted((a, b) => a.index - b.index).map((result) => result.scoreCard)),
    );
  }

  // gets eagle main category (stroke play)
  getStrokePlay(tournamentNo: number): Observable<unknown> {

    return this.http.get('rest/PzgLivescore/' + tournamentNo + '?format=sp_brutto&classification=0');
  }
}


