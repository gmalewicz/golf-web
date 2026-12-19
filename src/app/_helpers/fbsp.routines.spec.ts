import { Hole } from '@/_models/hole';
import { calculateFbspHoleHcp, calculateFbspPlayingHcp, calculateFbspTeamResults } from './fbsp.routines';

// the vectors are shared with the backend test of the best ball calculation of the Four Ball tournaments
describe('Four ball stroke play routines', () => {

  const holes: Hole[] = Array.from({ length: 18 }, (_, idx) => ({ number: idx + 1, par: 4, si: idx + 1 }));

  const strokes = (base: number, overrides: Record<number, number> = {}): number[] =>
    Array.from({ length: 18 }, (_, hole) => overrides[hole] ?? base);

  const noHcp = () => [new Array(18).fill(0), new Array(18).fill(0)];

  describe('playing handicap', () => {

    it('should apply the allowance to the unrounded course handicap and round once', () => {
      // unrounded course HCP 21.62: rounding it first would give 22 * 0.85 = 19
      expect(calculateFbspPlayingHcp(20, 125, 71.5, 72, 1)).toBe(22);
      expect(calculateFbspPlayingHcp(20, 125, 71.5, 72, 0.9)).toBe(19);
      expect(calculateFbspPlayingHcp(20, 125, 71.5, 72, 0.85)).toBe(18);
    });

    it('should return a negative playing handicap for a plus handicap player', () => {
      expect(calculateFbspPlayingHcp(-2, 113, 72, 72, 1)).toBe(-2);
    });
  });

  describe('handicap strokes of the holes', () => {

    const hcpOf = (playingHcp: number) => calculateFbspHoleHcp([playingHcp], holes)[0];

    it('should give no stroke for a 0 handicap and one stroke on every hole for 18', () => {
      expect(hcpOf(0)).toEqual(new Array(18).fill(0));
      expect(hcpOf(18)).toEqual(new Array(18).fill(1));
    });

    it('should add the strokes to the holes with the lowest stroke index', () => {
      expect(hcpOf(20)).toEqual(strokes(1, { 0: 2, 1: 2 }));
      expect(hcpOf(36)).toEqual(new Array(18).fill(2));
      expect(hcpOf(40)).toEqual(strokes(2, { 0: 3, 1: 3, 2: 3, 3: 3 }));
    });

    it('should take the strokes back on the holes with the highest stroke index for a negative handicap', () => {
      expect(hcpOf(-2)).toEqual(strokes(0, { 16: -1, 17: -1 }));
    });
  });

  describe('team result', () => {

    const player1 = strokes(5, { 0: 4, 1: 7 });
    const player2 = strokes(6, { 0: 6, 1: 5 });
    const hcp = () => {
      const holeHcp = noHcp();
      holeHcp[1][0] = 1;
      return holeHcp;
    };

    it('should count the better net score of the team players on every hole', () => {
      const team = calculateFbspTeamResults([player1, player2], [1, 1], hcp()).teams[0];

      expect(team.holes.slice(0, 3)).toEqual([4, 5, 5]);
      expect(team.front).toBe(44);
      expect(team.back).toBe(45);
      expect(team.total).toBe(89);
    });

    it('should count the net score of the other player when one player picked up the ball', () => {
      const team = calculateFbspTeamResults([strokes(5, { 0: 4, 1: 7, 2: 16 }), player2], [1, 1], hcp()).teams[0];

      expect(team.holes[2]).toBe(6);
      expect(team.total).toBe(90);
    });

    it('should exclude a hole on which both players picked up the ball', () => {
      const team = calculateFbspTeamResults(
        [strokes(5, { 0: 4, 1: 7, 2: 16 }), strokes(6, { 0: 6, 1: 5, 2: 16 })], [1, 1], hcp()).teams[0];

      expect(team.holes[2]).toBeUndefined();
      expect(team.total).toBe(84);
    });

    it('should not know the hole before both players entered the score', () => {
      const team = calculateFbspTeamResults([player1, strokes(6, { 0: 6, 1: 5, 17: 0 })], [1, 1], hcp()).teams[0];

      expect(team.holes[17]).toBeUndefined();
      expect(team.total).toBe(84);
    });

    it('should use the handicap strokes of each player on a different tee', () => {
      // the player with the higher handicap gets 2 strokes on the first hole and wins it with the net score 3
      const holeHcp = [new Array(18).fill(0), strokes(0, { 0: 2 })];
      const team = calculateFbspTeamResults([player1, strokes(6, { 0: 5 })], [1, 1], holeHcp).teams[0];

      expect(team.holes[0]).toBe(3);
    });
  });
});
