const FIRST = ['Mossy', 'Turbo', 'Sir', 'Soggy', 'Pixel', 'Captain', 'Odd', 'Lucky', 'Crispy', 'Quiet', 'Neon', 'Grumpy', 'Tiny', 'Salty', 'Midnight', 'Cosmic'];
const LAST = ['Dan', 'Otter', 'Waffle', 'Goblin', 'Socks', 'Pigeon', 'Noodle', 'Badger', 'Kiki', 'Toast', 'Walrus', 'Pickle', 'Ghost', 'Bean', 'Moth', 'Trout'];

/** A believable chat name for simulated viewer number n. The first 256 are all different. */
export function viewerName(n: number): string {
  const i = (n * 37) % 256;
  const base = `${FIRST[i % 16]}${LAST[Math.floor(i / 16)]}`;
  return n < 256 ? base : `${base}${Math.floor(n / 256)}`;
}
