import type { Rng, Sound } from './dsp';
import { makeLoop, makeOneShot, type LoopName, type OneShot } from './library';
import { babble, grunt, number, shout, sneeze, sob, timber, voiceOf, type Mood } from './voices';

/** What somebody lets out. */
export type Words = 'effort' | 'ouch' | 'down' | 'hey' | 'number' | 'shout' | 'sneeze' | 'sob' | 'timber' | Mood;

/** A sound that is wanted, in plain words, so that it can be sent to the worker that makes it. */
export type Order =
  | { kind: 'shot'; name: OneShot; version: number }
  | { kind: 'loop'; name: LoopName }
  | { kind: 'voice'; of: number; words: Words };

export function fulfil(order: Order, r: Rng): Sound {
  if (order.kind === 'shot') return makeOneShot(order.name, r, order.version);
  if (order.kind === 'loop') return makeLoop(order.name, r);
  const v = voiceOf(order.of), { words } = order;
  switch (words) {
    case 'number': return number(v, r);
    case 'shout': return shout(v, r);
    case 'sneeze': return sneeze(v, r);
    case 'sob': return sob(v, r);
    case 'timber': return timber(v, r);
    case 'calm': return babble(v, words, r, 5 + Math.floor(r() * 7));
    case 'cross': case 'happy': return babble(v, words, r);
    default: return grunt(v, words, r);
  }
}
