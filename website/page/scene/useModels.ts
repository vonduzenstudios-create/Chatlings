import { useEffect, useState } from 'preact/hooks';
import { onArrival } from '../../../src/models/fine/shelf';

/** Draws a component again whenever more 3D models have been fetched, for those that show pictures of them. */
export function useModels(): void {
  const [, again] = useState(0);
  useEffect(() => {
    const draw = () => again((n) => n + 1);
    // Some may have arrived before this ran.
    draw();
    return onArrival(draw);
  }, []);
}
