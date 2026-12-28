/** "04:00", "1:05:00". Rounds up, so 00:00 only shows once time is up. */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(total % 60)}` : `${two(m)}:${two(total % 60)}`;
}

/** Rough wait for the list of later events: "45 sec", "19 min", "1 hr 4 min", "now". */
export function wait(seconds: number): string {
  if (seconds <= 0) return 'now';
  if (seconds <= 59) return `${Math.ceil(seconds)} sec`;
  const min = Math.ceil(seconds / 60);
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return rest === 0 ? `${min / 60} hr` : `${Math.floor(min / 60)} hr ${rest} min`;
}

/** "1,204". */
export function count(n: number): string {
  return n.toLocaleString('en-US');
}

/** "a", "a or b", "a, b or c". */
export function either(words: readonly string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}
