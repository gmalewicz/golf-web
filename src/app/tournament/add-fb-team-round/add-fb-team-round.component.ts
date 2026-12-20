import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatSelectModule } from '@angular/material/select';
import { ScoreCard } from '@/_models/scoreCard';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { RangePipe } from '@/_helpers/range';
import { calculateFbspHoleHcp, calculateFbspPlayingHcp, calculateFbspTeamResults } from '@/_helpers/fbsp.routines';
import { AutoTabDirective } from '../add-round/AutoTab.directive';
import { TeamRound, TournamentRound, TournamentTeam } from '../_models';
import { AddTeamRoundBase, HOLES, PICKED_UP } from '../add-team-round/add-team-round.base';

// the largest team (3 players); the rows of the players that are not in the selected team stay empty
const MAX_PLAYERS = 3;

const emptyScores = (): string[][] => Array.from({ length: MAX_PLAYERS }, () => new Array(HOLES).fill(''));

/**
 * Entry of a Four Ball Stroke Play team round on behalf of a team: the tee and the 18 gross strokes of each of the
 * team players (2 or 3). Putts and penalties are not entered; they are not required for a tournament. The playing
 * handicaps and the team net result (the better net score of the players on each hole) are shown as a preview.
 * In the edit mode (roundId in the navigation state) the team is locked and the round is replaced.
 */
@Component({
  selector: 'app-add-fb-team-round',
  imports: [RouterModule, FormsModule, MatSelectModule, AutoTabDirective, RangePipe, LoadingDirective],
  templateUrl: './add-fb-team-round.component.html',
  styleUrl: '../add-round/add-round.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AddFbTeamRoundComponent extends AddTeamRoundBase {

  // gross strokes per team player [position in the team][hole], x - the ball has been picked up
  readonly scores = signal<string[][]>(emptyScores());

  readonly totals = computed(() => this.scores().map(score => {
    const first9 = this.total(score.slice(0, 9));
    const last9 = this.total(score.slice(9, HOLES));
    return { first9, last9, grand: first9 === -1 || last9 === -1 ? -1 : first9 + last9 };
  }));

  // playing handicap of each team player, undefined until the tee is selected
  readonly playingHcps = computed<(number | undefined)[]>(() => {

    const par = this.course()?.par ?? 0;
    const allowance = this.tournament?.playHcpMultiplayer ?? 1;

    return (this.team()?.players ?? []).map(member => {
      const tee = this.tees().find(t => t.id === this.playerTees()[member.playerId]);
      const whs = this.players().find(p => p.playerId === member.playerId)?.whs;
      return tee === undefined || whs === undefined ? undefined : calculateFbspPlayingHcp(whs, tee.sr!, tee.cr!, par, allowance);
    });
  });

  // number of the players of the selected team
  private readonly teamSize = computed(() => this.team()?.players.length ?? 0);

  // true when the holes and the playing handicaps of all team players are known
  private readonly hcpsAvailable = computed(() => {
    const hcps = this.playingHcps();
    return this.holes().length === HOLES && hcps.length > 0 && !hcps.includes(undefined);
  });

  // handicap strokes of each team player on each hole, none until the tees are selected
  readonly holeHcp = computed<number[][]>(() => {
    const hcps = this.playingHcps();
    if (!this.hcpsAvailable()) {
      return Array.from({ length: Math.max(this.teamSize(), 1) }, () => new Array(HOLES).fill(0));
    }
    return calculateFbspHoleHcp(hcps as number[], this.holes());
  });

  // the team net result per hole; a hole is known only when all players entered the score
  readonly teamResult = computed(() => {
    const strokes = this.scores().slice(0, this.teamSize()).map(score => score.map(s => s === 'x' ? PICKED_UP : +s));
    return calculateFbspTeamResults(strokes, strokes.map(() => 1), this.holeHcp()).teams[0];
  });

  // playing handicaps of the team players of an added round, e.g. 12 / 8
  playingHcpLabel(tournamentRound: TournamentRound): string {
    return [...(tournamentRound.players ?? [])]
      .sort((p1, p2) => p1.position - p2.position)
      .map(player => player.playingHcp).join(' / ');
  }

  // net result of the team on the hole: blank until both playing handicaps are known and both players entered the score,
  // x when both picked up the ball
  holeNet(hole: number): string {
    if (!this.hcpsAvailable()) {
      return '';
    }
    const net = this.teamResult().holes[hole];
    if (net !== undefined) {
      return String(net);
    }
    return this.scores().slice(0, this.teamSize()).every(score => score[hole] !== '') ? 'x' : '';
  }

  // true when at least one hole has the team result
  readonly hasTeamResult = computed(() => this.hcpsAvailable() && this.teamResult().holes.some(net => net !== undefined));

  // each newly selected team starts with empty rows, scores of a previous (larger) team must not reappear
  override onTeamChange(teamId: number) {
    super.onTeamChange(teamId);
    this.clearScores();
  }

  onKey(box: HTMLInputElement, player: number, hole: number) {
    const valid = box.value.search('^(1[0-5]|[1-9]|x)$') !== -1;
    if (!valid) {
      box.value = '';
    }
    this.scores.update(scores => scores.map((score, idx) => {
      if (idx !== player) {
        return score;
      }
      const copy = [...score];
      copy[hole] = valid ? box.value : '';
      return copy;
    }));
  }

  private total(score: string[]): number {
    return score.includes('x') ? -1 : score.map(s => +s).reduce((sum, s) => sum + s, 0);
  }

  protected applyScoreCards(team: TournamentTeam, scoreCards: ScoreCard[]) {
    const scores = emptyScores();
    team.players.forEach((member, idx) => scoreCards.filter(sc => sc.player?.id === member.playerId)
      .forEach(sc => scores[idx][sc.hole - 1] = sc.stroke >= PICKED_UP ? 'x' : String(sc.stroke)));
    this.scores.set(scores);
  }

  protected clearScores() {
    this.scores.set(emptyScores());
  }

  protected scoresComplete(): boolean {
    return this.scores().slice(0, this.teamSize()).every(score => !score.includes(''));
  }

  // the strokes of each player are sent with the tee of the player, the top level strokes are not used
  protected strokesOf(team: TournamentTeam): Partial<TeamRound> {
    return {
      playerTees: team.players.map((member, idx) => ({
        playerId: member.playerId,
        teeId: this.playerTees()[member.playerId],
        strokes: this.scores()[idx].map(s => s === 'x' ? PICKED_UP : +s)
      }))
    };
  }
}
