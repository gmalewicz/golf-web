import { Round } from '@/_models/round';
import { NgClass } from '@angular/common';
import { Component, input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { RangePipe } from "../../_helpers/range";
import { calculateFbspPlayerSum, FbspPlayerSum } from '@/_helpers/fbsp.routines';
import { hcpStrokesClass } from '@/_helpers/texas-scramble.routines';

@Component({
    selector: 'app-round-view-skins',
    imports: [NgClass, RangePipe],
    changeDetection: ChangeDetectionStrategy.Eager,
    templateUrl: './round-view-skins.component.html'
})
export class RoundViewSkinsComponent implements OnInit {

  round = input.required<Round>();
  first9par: number;
  last9par: number;

  skin: string[][];
  skinCount: string[][];
  first9Skin: number[];
  totalSkin: number[];
  // gross strokes sums per player
  playerSums: FbspPlayerSum[] = [];
  hcpClass: string[][] = [];

  ngOnInit(): void {

    this.first9par = this.round().course.holes.map(h => h.par).
            reduce((p, n, i) => { if (i < 9) { return p + n; } else { return p; } }, 0);
    this.last9par = this.round().course.par - this.first9par;

    this.playerSums = this.round().player.map((_, idx) => calculateFbspPlayerSum(
      Array.from({ length: 18 }, (_, hole) => this.round().scoreCard[hole + idx * 18]?.stroke)));

    this.skin = new Array(this.round().player.length).fill("").map(() => new Array(18).fill(""));
    this.skinCount = new Array(this.round().player.length).fill("").map(() => new Array(18).fill(""));

    Array.from({ length: 18 }, (_, idx) => this.calculateSkins(idx));
    this.calculateTotalSkins();

    // handicap strokes of a player on a hole, the same colours as on the other round views
    this.hcpClass = this.round().player.map((_, plr) =>
      Array.from({ length: 18 }, (_, hole) => hcpStrokesClass(this.round().scoreCard[plr * 18 + hole]?.hcp ?? 0)));
  }

  
  private calculateSkins(hole: number) : void {

    let plr: number = 0;
    let minResult = 17;
    let plrIdx = 0;
    let tie: boolean = false;


    while (plr < this.round().player.length) {

      if (this.round().scoreCard[plr * 18 + hole].scoreNetto < minResult) {
        minResult = this.round().scoreCard[plr * 18 + hole].scoreNetto;
        tie = false;
        plrIdx = plr;
      } else if (this.round().scoreCard[plr * 18 + hole].scoreNetto == minResult) {
        tie = true;
      }
      this.skin[plr][hole] = "";
      plr++;
    }
    if (minResult < 17 && !tie) {
      this.skin[plrIdx][hole] = "highlight"
    }
  }

  private calculateTotalSkins() : void {

    // clear totals before recalculation
    this.totalSkin = new Array(this.round().player.length).fill(0);
    this.first9Skin = new Array(this.round().player.length).fill(0);

    let cumulation: number = 0;

    Array.from({ length: 18 }, (_, idx) => {

      let increaseCumulation: boolean = false;

      for (let plr = 0; plr < this.round().player.length; plr++) {

        if (this.skin[plr][idx] === 'highlight') {
          // update first 9 skin
          if (idx < 9) {
            this.first9Skin[plr] += (cumulation + 1);
          }

          this.totalSkin[plr] += (cumulation + 1);
          this.skinCount[plr][idx] = "" + (cumulation + 1);
          cumulation = 0;
          increaseCumulation = false;
          break;
        }
        increaseCumulation = true;
      }

      if (increaseCumulation) {
        cumulation++;
      }

    })
  }
}
