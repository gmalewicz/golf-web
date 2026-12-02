import { ballPickedUpStrokes } from "@/_helpers/common";
import { Round } from "@/_models/round";
import { Format } from "@/_models/format";
import { buildTexasTeams, calculateTexasPlayerHcp } from "@/_helpers/texas-scramble.routines";
import { Component, OnInit, input, ChangeDetectionStrategy } from "@angular/core";
import { DecimalPipe } from "@angular/common";
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { TeeColourPipe, TeeNamePipe } from '@/tournament/_helpers/tee.pipe';

@Component({
  selector: "app-round-summary",
  templateUrl: "./round-summary.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [DecimalPipe, LoadingDirective, TeeColourPipe, TeeNamePipe],
})
export class RoundSummaryComponent implements OnInit {
  round = input.required<Round>();

  score: number[];
  netScore: number[];
  corScore: number[];
  stbNet: number[];
  stbGross: number[];
  putts: number[];
  penalties: number[];

  ballPickedUp: boolean[];

  display: boolean;

  // a scramble has no individual results, only the player handicap data is shown
  get isTexasScramble(): boolean {
    return this.round().format === Format.TEXAS_SCRAMBLE;
  }

  // player share of the team handicap [player], e.g. 35 for the lowest handicap in a team of two
  texasAllowance: number[] = [];
  // player unrounded course handicap multiplied by the allowance [player]
  texasWeightedHcp: number[] = [];
  // team playing handicap, the same for each team member [player]
  texasPlayingHcp: number[] = [];

  ngOnInit(): void {
    this.display = false;

    if (this.isTexasScramble) {
      this.calculateTexasHandicaps();
    }

    this.score = new Array(this.round().player.length).fill(0);
    this.netScore = new Array(this.round().player.length).fill(0);
    this.corScore = new Array(this.round().player.length).fill(0);
    this.stbNet = new Array(this.round().player.length).fill(0);
    this.stbGross = new Array(this.round().player.length).fill(0);
    this.putts = new Array(this.round().player.length).fill(0);
    this.penalties = new Array(this.round().player.length).fill(0);
    this.ballPickedUp = new Array(this.round().player.length).fill(false);

    this.calculateSummary();
  }

  protected teeName(teeId: number): string | undefined {
    return this.round().course.tees?.find((t) => t.id === teeId)?.tee;
  }

  private calculateTexasHandicaps() {
    const players = this.round().player;
    const course = this.round().course;

    const hcps = players.map(pl => calculateTexasPlayerHcp(pl.roundDetails.teeType,
                                                           pl.roundDetails.whs,
                                                           pl.roundDetails.sr,
                                                           pl.roundDetails.cr,
                                                           course.holes,
                                                           course.par));

    const teams = buildTexasTeams(players.map((pl, idx) => ({
      team: pl.roundDetails.team ?? (players.length === 3 || idx < 2 ? 1 : 2),
      teeType: pl.roundDetails.teeType,
      hcp: hcps[idx]
    })));

    teams.forEach(team => team.players.forEach((plIdx, i) => {
      this.texasAllowance[plIdx] = team.allowances[i];
      this.texasWeightedHcp[plIdx] = hcps[plIdx] * team.allowances[i] / 100;
      this.texasPlayingHcp[plIdx] = team.hcp;
    }));
  }


  private calculateSummary() {
    this.round().player.forEach((pl, idx) => {
      // check if at least for one hole the ball was picked up
      this.ballPickedUp[idx] =
        this.round()
          ?.scoreCard?.slice(idx * 18, idx * 18 + 18)
          ?.some((v) => v?.stroke === ballPickedUpStrokes) ?? false;

      // both full
      if (pl.roundDetails.ninesFull === 0) {
        // create player score
        this.score[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.stroke)
          .reduce((p, n) => p + n, 0);
        // create player net score
        this.netScore[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.scoreNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB netto
        this.stbNet[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.stbNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB brutto
        this.stbGross[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.stbBrutto)
          .reduce((p, n) => p + n, 0);
        // create player corrected score brutto
        this.corScore[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.corScoreBrutto)
          .reduce((p, n) => p + n, 0);
        // only first full
      } else if (pl.roundDetails.ninesFull === 1) {
        this.score[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 9)
          .map((s) => s.stroke)
          .reduce((p, n) => p + n, 0);
        // create player net score
        this.netScore[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 9)
          .map((s) => s.scoreNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB netto
        this.stbNet[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 9)
          .map((s) => s.stbNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB brutto
        this.stbGross[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 9)
          .map((s) => s.stbBrutto)
          .reduce((p, n) => p + n, 0);
        // create player corrected score brutto
        this.corScore[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 9)
          .map((s) => s.corScoreBrutto)
          .reduce((p, n) => p + n, 0);
        // only second full
      } else if (pl.roundDetails.ninesFull === 2) {
        this.score[idx] = this.round()
          .scoreCard.slice(idx * 18 + 9, idx * 18 + 18)
          .map((s) => s.stroke)
          .reduce((p, n) => p + n, 0);
        // create player net score
        this.netScore[idx] = this.round()
          .scoreCard.slice(idx * 18 + 9, idx * 18 + 18)
          .map((s) => s.scoreNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB netto
        this.stbNet[idx] = this.round()
          .scoreCard.slice(idx * 18 + 9, idx * 18 + 18)
          .map((s) => s.stbNetto)
          .reduce((p, n) => p + n, 0);
        // create player STB brutto
        this.stbGross[idx] = this.round()
          .scoreCard.slice(idx * 18 + 9, idx * 18 + 18)
          .map((s) => s.stbBrutto)
          .reduce((p, n) => p + n, 0);
        // create player corrected score brutto
        this.corScore[idx] = this.round()
          .scoreCard.slice(idx * 18 + 9, idx * 18 + 18)
          .map((s) => s.corScoreBrutto)
          .reduce((p, n) => p + n, 0);
      } else {
        // create player score
        this.score[idx] = this.round()
          .scoreCard.slice(idx * 18, idx * 18 + 18)
          .map((s) => s.stroke)
          .reduce((p, n) => p + n, 0);
      }

      // create player putts
      this.putts[idx] = this.round()
        .scoreCard.slice(idx * 18, idx * 18 + 18)
        .map((s) => s.pats)
        .reduce((p, n) => p + n, 0);
      // create player penalties
      this.penalties[idx] = this.round()
        .scoreCard.slice(idx * 18, idx * 18 + 18)
        .map((s) => s.penalty)
        .reduce((p, n) => p + n, 0);
    });

    this.display = true;
  }
}
