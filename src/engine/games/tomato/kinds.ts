import type { Season } from '../../sim/climate';

/**
 * The tomato fight has a version for the time of year: water balloons in summer, and snowballs in winter. The rules, the places
 * and the timing are the same in all of them. What differs is what flies, and so the words here, the looks in
 * view/games/tomatoLooks.ts and the sounds in audio/tomato.ts.
 */
export type FightKind = 'tomato' | 'balloon' | 'snowball';
export const FIGHT_IN: Record<Season, FightKind> = { spring: 'tomato', summer: 'balloon', fall: 'tomato', winter: 'snowball' };
/** The number that the shaders know each of them by. */
export const KIND_NUMBER: Record<FightKind, number> = { tomato: 0, balloon: 1, snowball: 2 };

/** Everything that is said about a fight. Lines about a person read on from "is" or from their name. */
export interface FightWords {
  /** For the screen, and for the middle of a sentence. */
  title: string;
  fight: string;
  /** What is thrown, and a single huge one. */
  things: string;
  giant: string;
  /** How hits are counted. */
  hit: [one: string, many: string];
  /** "looking for" */
  lastOne: string;
  /** What somebody is after a hit, and once they are out. */
  hitLook: string;
  outLook: string;
  /** Where they sit or lie, and what they slip on. */
  onGround: string;
  slipped: string;
  leaves: string;
  /** Whoever wins, and whoever has not been hit at all. */
  best: string;
  spotless: string;
  /** What a jump into the fountain is good for, which takes one hit off. */
  bath: { dash: string; doing: string; caption: string; news: string; newsOfMany: string };
  /** How it ends. */
  wash: string;
}

export const WORDS: Record<FightKind, FightWords> = {
  tomato: {
    title: 'Tomato fight', fight: 'tomato fight', things: 'tomatoes', giant: 'giant tomato', hit: ['splat', 'splats'], lastOne: 'one last tomato',
    hitLook: 'covered in tomato', outLook: 'red from head to toe', onGround: 'in the pulp', slipped: 'slipped on the pulp', leaves: 'out, and dripping', best: 'the cleanest', spotless: 'clean',
    bath: {
      dash: 'making a dash for the fountain', doing: 'having a bath in the fountain', caption: 'is washing the tomato off',
      news: 'jumped into the fountain and is cleaner than before', newsOfMany: 'jumped into the fountain to get clean',
    },
    wash: 'The fountain washes the whole square',
  },
  balloon: {
    title: 'Water balloon fight', fight: 'water balloon fight', things: 'water balloons', giant: 'giant water balloon', hit: ['splash', 'splashes'], lastOne: 'one last water balloon',
    hitLook: 'dripping wet', outLook: 'soaked from head to toe', onGround: 'in a puddle', slipped: 'slipped in a puddle', leaves: 'out, and dripping', best: 'the driest', spotless: 'dry',
    bath: {
      dash: 'making a dash for the fountain', doing: 'hiding in the fountain', caption: 'is in the fountain, where nobody can tell who has been hit',
      news: 'jumped into the fountain, so one of those hits can’t be proven any more', newsOfMany: 'jumped into the fountain to hide how wet they were',
    },
    wash: 'Now the fountain joins in, and nobody stays dry',
  },
  snowball: {
    title: 'Snowball fight', fight: 'snowball fight', things: 'snowballs', giant: 'giant snowball', hit: ['hit', 'hits'], lastOne: 'one last handful of snow',
    hitLook: 'covered in snow', outLook: 'white from head to toe', onGround: 'in the snow', slipped: 'slipped on the snow', leaves: 'out, and shivering', best: 'the warmest', spotless: 'warm and dry',
    bath: {
      dash: 'making a dash for the hot fountain', doing: 'thawing out in the hot fountain', caption: 'is thawing out in the hot fountain',
      news: 'jumped into the hot fountain and thawed out a little', newsOfMany: 'jumped into the hot fountain to thaw out',
    },
    wash: 'The hot fountain thaws everybody out',
  },
};
