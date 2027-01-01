// How much one person may ask for. Whatever goes beyond it is left out, without closing the line: nobody who just plays ever gets there.
export class Bucket {
  private left: number;
  private at = 0;
  private most: number;
  private perSecond: number;
  constructor(most: number, perSecond: number) {
    this.most = this.left = most;
    this.perSecond = perSecond;
  }
  take(now: number): boolean {
    this.left = Math.min(this.most, this.left + Math.max(0, now - this.at) * this.perSecond);
    this.at = now;
    if (this.left < 1) return false;
    this.left--;
    return true;
  }
}
/** Messages of a match: about 20 a second, and after a break of the line up to 150 at once. */
export const TALK = { most: 300, perSecond: 60 } as const;
/** Whatever changes the lobby for everybody: names, clothes, "Play". */
export const CHANGES = { most: 30, perSecond: 2 } as const;
