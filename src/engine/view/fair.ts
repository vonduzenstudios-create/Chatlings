import type { Field } from '../../shared';
import { CARS } from '../fair/coaster';
import { cabinAt, cabinAngle, carFrame, CAROUSEL, carouselAngle, horseAt, RIDES, serpentAt, turned, WHEEL } from '../fair/rides';

/** Everything that moves at Whirligig Pier. It goes by the time alone, exactly like the people who sit in it. */
export class FairView {
  private cars: number[][] = [];
  private wheel: number;
  private cabins: number[];
  private carousel: number;
  private horses: number[];

  constructor(private field: Field) {
    const add = (model: string, seed = 0) => field.add(model, { x: WHEEL.x, y: -60, z: WHEEL.z, yaw: 0, seed });
    for (let t = 0; t < RIDES.coaster.units; t++) this.cars.push(Array.from({ length: CARS }, (_, i) => add(i ? 'coaster_car' : 'coaster_front')));
    this.wheel = add('ferris_wheel');
    this.cabins = Array.from({ length: WHEEL.cabins }, (_, i) => add('ferris_cabin', i + 1));
    this.carousel = add('carousel_top');
    this.horses = Array.from({ length: RIDES.carousel.seats }, (_, i) => add('carousel_horse', i + 1));
    this.update(0);
  }

  update(time: number) {
    const { field } = this;
    this.cars.forEach((train, t) => {
      const { s } = serpentAt(time, t);
      train.forEach((handle, i) => { const f = carFrame(s, i); field.move(handle, { ...f.at, ...turned(f) }); });
    });
    const a = cabinAngle(time, 0);
    field.move(this.wheel, { x: WHEEL.x, y: WHEEL.y, z: WHEEL.z, ...turned({ ahead: { x: 0, y: 0, z: 1 }, up: { x: -Math.sin(a), y: Math.cos(a), z: 0 } }) });
    this.cabins.forEach((handle, i) => {
      const { swing, ...at } = cabinAt(time, i);
      field.move(handle, { ...at, ...turned({ ahead: { x: 0, y: 0, z: 1 }, up: { x: -Math.sin(swing), y: Math.cos(swing), z: 0 } }) });
    });
    field.move(this.carousel, { x: CAROUSEL.x, y: CAROUSEL.y, z: CAROUSEL.z, yaw: carouselAngle(time) });
    this.horses.forEach((handle, i) => field.move(handle, horseAt(time, i)));
  }
}
