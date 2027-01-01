import { el } from './dom';
import { clampRect, DEFAULT_LAYOUT, PANEL_IDS, PANEL_NAMES, parseLayout, STAGE, type Layout, type PanelId, type Rect } from './layout';
import type { StreamScreen } from './screen';

/** Counts up when the panels change so much that a layout saved before no longer fits. */
const STORAGE_KEY = 'tpl.layout.2';
const SNAP = 8;

/** The layout last saved on this computer, or the default one. */
export function savedLayout(): Layout {
  try {
    return parseLayout(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseLayout(null);
  }
}

/**
 * Press L to move and resize panels by dragging. Changes are kept on this
 * computer; "Copy layout" gives the text to paste into `layout.ts` for everyone.
 */
export function enableLayoutEditor(screen: StreamScreen): () => void {
  let layout = savedLayout();
  let overlay: HTMLElement | null = null;
  screen.setLayout(layout);

  const save = (next: Layout) => {
    layout = next;
    screen.setLayout(layout);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Private windows may refuse storage. The layout still applies until reload.
    }
  };

  const draw = () => {
    overlay?.remove();
    overlay = el('div', 'edit-layer');
    // Biggest first, so a panel lying on another one can be grabbed.
    const ids = [...PANEL_IDS].sort((a, b) => area(layout[b]) - area(layout[a]));
    for (const id of ids) overlay.append(handle(id));

    const copy = el('button', '', 'Copy layout');
    copy.onclick = async () => {
      const text = JSON.stringify(layout, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = 'Copied';
      } catch {
        console.info(text);
        copy.textContent = 'Printed to the console';
      }
    };
    const reset = el('button', '', 'Reset');
    reset.onclick = () => {
      save(structuredClone(DEFAULT_LAYOUT));
      draw();
    };
    const done = el('button', '', 'Done');
    done.onclick = close;
    overlay.append(el('div', 'edit-bar', copy, reset, done));
    screen.stage.append(overlay);
  };

  const close = () => {
    overlay?.remove();
    overlay = null;
  };

  const handle = (id: PanelId): HTMLElement => {
    const grip = el('span', 'edit-grip');
    const label = el('span', 'edit-name');
    const box = el('div', 'edit-box', label, grip);
    const place = (r: Rect) => {
      box.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
      label.textContent = `${PANEL_NAMES[id]}  ${r.w} × ${r.h}`;
    };
    place(layout[id]);

    box.onpointerdown = (e) => {
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      const start = layout[id];
      const scale = screen.stage.getBoundingClientRect().width / STAGE.w;
      const resizing = e.target === grip;
      box.onpointermove = (m) => {
        const dx = snap((m.clientX - e.clientX) / scale);
        const dy = snap((m.clientY - e.clientY) / scale);
        const next = clampRect(
          resizing
            ? {
                ...start,
                w: Math.min(start.w + dx, STAGE.w - start.x),
                h: Math.min(start.h + dy, STAGE.h - start.y),
              }
            : { ...start, x: start.x + dx, y: start.y + dy },
        );
        layout = { ...layout, [id]: next };
        screen.setLayout(layout);
        place(next);
      };
      box.onpointerup = box.onpointercancel = () => {
        box.onpointermove = null;
        save(layout);
      };
    };
    return box;
  };

  const onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]');
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'l' || e.key === 'L') overlay ? close() : draw();
    else if (e.key === 'Escape') close();
  };
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('keydown', onKey);
    close();
  };
}

function area(r: Rect): number {
  return r.w * r.h;
}

function snap(n: number): number {
  return Math.round(n / SNAP) * SNAP;
}
