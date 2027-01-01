/**
 * Every event comes in three sizes: for a handful of people, for a good crowd, and for a mass of them. Matthew: "1-25 person mode,
 * 25-100 person mode, and 100-1000 person mode, just for balance and camera purposes". The size follows from how many take part when it
 * begins, residents included, and nobody has to choose it. The screen doesn't mention it.
 *
 * Most events follow the number of people smoothly by themselves, such as the size of the ice, and need nothing of this.
 * Where something has to be different for a small or a huge crowd, give one value per size with `bySize`.
 */
export type Size = 'small' | 'medium' | 'large';

/** The most people that each size is for. Anything beyond is large. */
export const SIZES = { small: 25, medium: 100 } as const;

export const sizeOf = (people: number): Size => (people <= SIZES.small ? 'small' : people <= SIZES.medium ? 'medium' : 'large');

export const bySize = <T>(people: number, values: Record<Size, T>): T => values[sizeOf(people)];
