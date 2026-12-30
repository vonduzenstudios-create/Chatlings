import { pick, type Rng } from '../../sim/rng';

/** What people cook, and what Gorgon Ramsay has to say about it. */

const HOW = ['Slow-roasted', 'Flambéed', 'Upside-down', 'Double-dipped', 'Deep-fried', 'Slightly burnt', 'Triple-cooked', 'Smoked', 'Twice-dropped', 'Wobbly', 'Suspicious', 'Royal', 'Panic-fried', 'Whole', 'Pickled', 'Glowing', 'Hand-slapped', 'Midnight'];
const WHAT = ['turnip', 'trout', 'pumpkin', 'goat cheese', 'mushroom', 'seaweed', 'potato', 'sausage', 'beetroot', 'kraken', 'cabbage', 'banana', 'crab', 'onion', 'pigeon egg', 'noodle', 'lemon', 'walnut'];
const AS = ['surprise', 'pie', 'soufflé', 'stew', 'tower', 'on toast', 'soup', 'lasagne', 'pancakes', 'à la panic', 'volcano', 'jelly', 'casserole', 'sorbet', 'in a boot', 'Wellington'];
export const dishName = (random: Rng) => `${pick(random, HOW)} ${pick(random, WHAT)} ${pick(random, AS)}`;

/** Reads on from "Name": what they did instead of looking up. */
export const MISTAKES = [
  'went back for the salt', 'stopped to stir the soup', 'wanted to taste it first', 'looked up from the onions', 'said "Yes, chef" to his face', 'checked the oven one more time', 'dropped a spoon and picked it up',
  'would not leave the sauce', 'wondered what was hissing', 'waved at the chef', 'was still plating up', 'hid behind a carrot',
] as const;

/** What he shouts. Not one of them is a nice thing to say. */
export const SHOUTS = [
  'My snakes could cook better, and they have no hands!', 'This soup has a pulse!', 'I have seen statues with more flavour. I made them!', 'Who taught you to chop, a seagull?', 'That steak is asking for its mother!',
  'Look at me when I am shouting at you!', 'This cake is so dense that ships steer round it!', 'Is that a pie or a doorstop?', 'Even the bin sent it back!', 'You burnt the salad. The salad!',
  'I would not feed this to my tail!', 'There is a rock in my soup. I like the rock!',
] as const;

/** What he does after a taste. Praise, as far as he knows any. */
export const VERDICTS = [
  'He is licking the plate', 'All his snakes are smiling', 'One snake asks for seconds', 'He is crying, and it is not the onions', 'He wants to marry this dish', 'He has nothing to shout about',
  'Two snakes fight over the last bite', 'He only frowns a little', 'He puts the rest in his hat for later',
] as const;
