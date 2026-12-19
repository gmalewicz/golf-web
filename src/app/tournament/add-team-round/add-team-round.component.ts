import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatSelectModule } from '@angular/material/select';
import { ScoreCard } from '@/_models/scoreCard';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { RangePipe } from '@/_helpers/range';
import { AutoTabDirective } from '../add-round/AutoTab.directive';
import { TeamRound, TournamentTeam } from '../_models';
import { AddTeamRoundBase, HOLES, PICKED_UP } from './add-team-round.base';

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
export class AddTeamRoundComponent extends AddTeamRoundBase {

  readonly score = signal<string[]>(new Array(HOLES).fill(''));

  readonly first9Total = computed(() => this.total(this.score().slice(0, 9)));
  readonly last9Total = computed(() => this.total(this.score().slice(9, HOLES)));
  readonly grandTotal = computed(() => this.first9Total() === -1 || this.last9Total() === -1 ? -1 : this.first9Total() + this.last9Total());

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

  protected applyScoreCards(team: TournamentTeam, scoreCards: ScoreCard[]) {
    const scorer = team.players[0].playerId;
    const score = new Array(HOLES).fill('');
    scoreCards.filter(sc => sc.player?.id === scorer)
      .forEach(sc => score[sc.hole - 1] = sc.stroke >= PICKED_UP ? 'x' : String(sc.stroke));
    this.score.set(score);
  }

  protected clearScores() {
    this.score.set(new Array(HOLES).fill(''));
  }

  protected scoresComplete(): boolean {
    return !this.score().includes('');
  }

  protected strokesOf(): Partial<TeamRound> {
    return { strokes: this.score().map(s => s === 'x' ? PICKED_UP : +s) };
  }
}
