import { Structure } from '../world/structure';

/** The kit that ships are built with: planks run from bow to stern, and so does their grain. */
export class Shipwright extends Structure {
  /** Whatever is made in `fn` has its grain along the ship instead of up. Not for boxes, which know by themselves. */
  along(fn: () => void) {
    this.lengthwise = true;
    fn();
    this.lengthwise = false;
    return this;
  }
  private lengthwise = false;

  protected override vert(...a: Parameters<Structure['vert']>) {
    if (!this.lengthwise) return super.vert(...a);
    const was = this.turn;
    this.turn = 2;
    const i = super.vert(...a);
    this.turn = was;
    return i;
  }
}
