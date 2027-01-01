import type { Skill } from './people';

/**
 * The skills that each event and each fight in the street rewards, and how much of a player's knack for it each of them makes up. They add up to 1. Matthew: "Every
 * event does need to reward players if they spent time specializing in that events main skills." So an event without any is a mistake.
 * Luck is in none of them, because nobody can go and practise it: where a game reads it, it only adds a little.
 */
export const EVENT_SKILLS = {
  arena: { 'Self-defense': 0.4, Weapons: 0.3, Toughness: 0.3 },
  melee: { 'Self-defense': 0.4, Weapons: 0.3, Toughness: 0.3 },
  duels: { 'Self-defense': 0.65, Toughness: 0.35 },
  beast: { 'Self-defense': 0.35, Weapons: 0.35, Toughness: 0.3 },
  derby: { Fishing: 1 },
  dojo: { 'Self-defense': 1 },
  market: { Hauling: 1 },
  'gold-rush': { Mining: 1 },
  timber: { Woodcutting: 1 },
  hide: { Stealth: 1 },
  statues: { Stealth: 1 },
  ice: { Stealth: 0.6, Toughness: 0.4 },
  race: { Running: 0.8, Toughness: 0.2 },
  bulls: { Running: 0.8, Toughness: 0.2 },
  triathlon: { Running: 0.5, Toughness: 0.5 },
  cheese: { Running: 0.5, Toughness: 0.5 },
  gauntlet: { Running: 0.5, Toughness: 0.5 },
  skate: { Running: 0.5, Toughness: 0.5 },
  chairs: { Running: 0.6, Toughness: 0.4 },
  tomato: { Running: 0.5, Weapons: 0.5 },
  paintball: { Weapons: 0.5, Stealth: 0.5 },
  cookoff: { Cooking: 0.6, Stealth: 0.4 },
  pull: { Hauling: 0.5, Toughness: 0.5 },
  // Rows in the street: with their fists, or with their mobs.
  brawl: { 'Self-defense': 0.65, Toughness: 0.35 },
  mobs: { Taming: 1 },
} as const satisfies Record<string, Partial<Record<Skill, number>>>;

export type SkilledEvent = keyof typeof EVENT_SKILLS;
