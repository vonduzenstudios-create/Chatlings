/**
 * Where every panel sits on the 1920 × 1080 stream. This file is the one place
 * to move or resize things. Press L on the stream page to do it by dragging,
 * then paste the copied result here.
 */

export const STAGE = { w: 1920, h: 1080 } as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PanelId = 'main' | 'status' | 'alt' | 'caption' | 'events' | 'join' | 'ticker';

export type Layout = Record<PanelId, Rect>;

export const DEFAULT_LAYOUT: Layout = {
  main: { x: 0, y: 0, w: 1456, h: 1020 },
  status: { x: 24, y: 24, w: 1408, h: 48 },
  caption: { x: 24, y: 856, w: 1100, h: 140 },
  alt: { x: 1456, y: 0, w: 464, h: 261 },
  events: { x: 1456, y: 261, w: 464, h: 725 },
  join: { x: 1456, y: 986, w: 464, h: 34 },
  ticker: { x: 0, y: 1020, w: 1920, h: 60 },
};

export const PANEL_NAMES: Record<PanelId, string> = {
  main: 'Main camera',
  status: 'Season, players and what the town is building',
  caption: 'Caption',
  alt: 'Second camera',
  events: 'Events',
  join: 'How to join',
  ticker: 'Ticker',
};

export const PANEL_IDS = Object.keys(DEFAULT_LAYOUT) as PanelId[];

/** Less than the strip for newcomers is tall. */
const MIN_SIZE = 30;

/** Keeps a panel on the stage, whatever was typed, saved or dragged. */
export function clampRect(r: Rect): Rect {
  const w = Math.min(STAGE.w, Math.max(MIN_SIZE, Math.round(r.w)));
  const h = Math.min(STAGE.h, Math.max(MIN_SIZE, Math.round(r.h)));
  return {
    w,
    h,
    x: Math.min(STAGE.w - w, Math.max(0, Math.round(r.x))),
    y: Math.min(STAGE.h - h, Math.max(0, Math.round(r.y))),
  };
}

/** Reads a saved layout. Anything missing or broken falls back to the default. */
export function parseLayout(json: string | null): Layout {
  const layout = structuredClone(DEFAULT_LAYOUT);
  if (!json) return layout;
  let saved: unknown;
  try {
    saved = JSON.parse(json);
  } catch {
    return layout;
  }
  if (typeof saved !== 'object' || saved === null) return layout;
  for (const id of PANEL_IDS) {
    const r = (saved as Record<string, unknown>)[id] as Partial<Rect> | undefined;
    if (r && [r.x, r.y, r.w, r.h].every((n) => Number.isFinite(n))) layout[id] = clampRect(r as Rect);
  }
  return layout;
}
