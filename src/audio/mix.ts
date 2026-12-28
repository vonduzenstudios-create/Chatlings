/** How loud everything is, from 0 to 100. Press V on the stream page to change it there. */
export interface Mix {
  all: number;
  music: number;
  /** The sea, footsteps, voices: whatever the main camera can hear. */
  town: number;
  /** Fanfares, countdowns and fireworks. */
  moments: number;
}

/** What everybody starts with. "Copy volumes" in the panel gives the text to paste here. */
export const DEFAULT_MIX: Mix = { all: 80, music: 60, town: 70, moments: 70 };

export const MIX_NAMES: Record<keyof Mix, string> = { all: 'Everything', music: 'Music', town: 'Town sounds', moments: 'Fanfares and countdowns' };

/** Fills in and tidies up whatever was saved. */
export function parseMix(text: string | null): Mix {
  let saved: Partial<Record<keyof Mix, unknown>> = {};
  try {
    saved = JSON.parse(text ?? '{}') ?? {};
  } catch {
    // Something else was stored there. Start again.
  }
  const mix = { ...DEFAULT_MIX };
  for (const key of Object.keys(mix) as (keyof Mix)[]) {
    const n = saved[key];
    if (typeof n === 'number' && Number.isFinite(n)) mix[key] = Math.round(Math.min(100, Math.max(0, n)));
  }
  return mix;
}

/** Ears hear loudness by multiplication, so the middle of a slider should sound like half. */
export const gainOf = (level: number) => (level / 100) ** 1.7;
