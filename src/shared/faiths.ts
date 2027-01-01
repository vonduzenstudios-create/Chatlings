import type { PlaceId } from './layout';

/** What people can believe in. Each has a shrine somewhere in the world, where they go to pray. So far it gives them nothing but a ring round their level. */
export const FAITH_IDS = ['helix', 'duck', 'cheese'] as const;
/** Saved with every character, so never change one. Names, words and shrines may change. */
export type FaithId = (typeof FAITH_IDS)[number];

export interface Faith {
  /** In the middle of a sentence. */
  name: string;
  /** At the start of a line, and where there is little room. */
  title: string;
  shrine: PlaceId;
  /** As in "!pray duck", and as commands of their own. */
  words: readonly string[];
  /** What a prayer is like. Reads on from their name. */
  prayers: readonly string[];
  /** The main colour of the ring round the level of everybody who follows it. The pattern is in ui/styles.css. */
  color: string;
}

export const FAITHS: Record<FaithId, Faith> = {
  helix: {
    name: 'the Helix Fossil', title: 'Helix Fossil', shrine: 'helixshrine', color: '#4f78c9',
    words: ['helix', 'fossil', 'helixfossil', 'spiral', 'shell'],
    prayers: ['consulted the Helix Fossil, which said nothing, very wisely', 'asked the Helix Fossil for the way, and got a spiral', 'prayed to the Helix Fossil until they were dizzy'],
  },
  duck: {
    name: 'the Rubber Duck', title: 'Rubber Duck', shrine: 'duckshrine', color: '#ffd21f',
    words: ['duck', 'ducky', 'rubberduck', 'rubberducky', 'duckie', 'quack'],
    prayers: ['told the Rubber Duck all their problems, and solved one', 'knelt before the Rubber Duck and heard a squeak', 'got a little foam on them, which brings luck'],
  },
  cheese: {
    name: 'the Stinky Cheese', title: 'Stinky Cheese', shrine: 'cheeseshrine', color: '#86b52f',
    words: ['cheese', 'stinky', 'stinkycheese', 'stinkcheese', 'cheesy'],
    prayers: ['prayed to the Stinky Cheese without holding their nose', 'breathed in deeply at the Stinky Cheese, and saw the light', 'knelt before the Stinky Cheese until their eyes watered'],
  },
};

export const isFaith = (id: unknown): id is FaithId => FAITH_IDS.includes(id as FaithId);

const BY_WORD = new Map(FAITH_IDS.flatMap((id) => FAITHS[id].words.map((w) => [w, id] as const)));
/** The faith that somebody means by these words, in any spelling: "Rubber Duck", "the cheese!". */
export function faithCalled(text: string): FaithId | null {
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const [i, w] of words.entries()) {
    const found = BY_WORD.get(w) ?? BY_WORD.get(w + (words[i + 1] ?? ''));
    if (found) return found;
  }
  return null;
}
