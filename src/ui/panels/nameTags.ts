import type { NameTag } from '../../shared';
import { el } from '../dom';
import { LevelBadge } from './levelBadge';

const MAX_TAGS = 10;
const GAP = 4;
/** Furthest a tag may move from its owner, in tag heights, before it is left out. */
const MAX_LIFT = 3.2;
/** Time for a lifted tag to settle, so tags slide apart instead of jumping. */
const SETTLE_MS = 120;

interface Tag {
  node: HTMLElement;
  badge: LevelBadge;
  w: number;
  h: number;
  lift: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Names over heads on the main camera. */
export class NameTags {
  private readonly tags = new Map<number, Tag>();
  private shot = NaN;

  constructor(private readonly root: HTMLElement) {}

  frame(shot: number, views: readonly NameTag[], obstacles: readonly Box[], dtMs: number): void {
    if (shot !== this.shot) {
      // After a cut, nothing should slide over from the previous picture.
      this.shot = shot;
      this.clear();
    }
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    const ranked = views
      .filter((v) => v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1)
      .sort((a, b) => Number(b.player) - Number(a.player) || a.id - b.id)
      .slice(0, MAX_TAGS);

    const placed: Box[] = [...obstacles];
    const used = new Set<number>();
    for (const v of ranked) {
      const isNew = !this.tags.has(v.id);
      const tag = this.tags.get(v.id) ?? this.create(v);
      if (tag.badge.show(v.level)) tag.w = tag.node.offsetWidth;
      const x = Math.min(W - tag.w - GAP, Math.max(GAP, v.x * W - tag.w / 2));
      const base = v.y * H - tag.h;
      const lift = findLift({ x, y: base, w: tag.w, h: tag.h }, placed);
      if (lift === null || base - lift < 0) continue;
      placed.push({ x, y: base - lift, w: tag.w, h: tag.h });
      used.add(v.id);
      tag.lift = isNew ? lift : tag.lift + (lift - tag.lift) * Math.min(1, dtMs / SETTLE_MS);
      tag.node.style.transform = `translate3d(${x.toFixed(1)}px, ${(base - tag.lift).toFixed(1)}px, 0)`;
    }

    for (const [id, tag] of this.tags) {
      if (used.has(id)) continue;
      tag.node.remove();
      this.tags.delete(id);
    }
  }

  private clear(): void {
    for (const tag of this.tags.values()) tag.node.remove();
    this.tags.clear();
  }

  private create(v: NameTag): Tag {
    const node = el('div', v.player ? 'tag is-player' : 'tag');
    const badge = new LevelBadge(v.level);
    node.append(badge.node);
    if (v.player && v.color) {
      const dot = el('span', 'tag-dot');
      dot.style.backgroundColor = v.color;
      node.append(dot);
    }
    node.append(el('span', 'tag-name', v.name));
    this.root.append(node);
    const tag = { node, badge, w: node.offsetWidth, h: node.offsetHeight, lift: 0 };
    this.tags.set(v.id, tag);
    return tag;
  }
}

/** How far up `box` must move to clear everything placed so far, or null if it can't. */
export function findLift(box: Box, placed: readonly Box[]): number | null {
  let y = box.y;
  while (box.y - y <= box.h * MAX_LIFT) {
    const top = y;
    const hit = placed.find(
      (p) =>
        box.x < p.x + p.w + GAP && p.x < box.x + box.w + GAP && top < p.y + p.h + GAP && p.y < top + box.h + GAP,
    );
    if (!hit) return box.y - y;
    y = hit.y - box.h - GAP;
  }
  return null;
}
