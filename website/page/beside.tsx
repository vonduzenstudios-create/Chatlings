import { render } from 'preact';
import type { TownApi } from '../../src/shared';
import { App } from './App';
import { GameBackend } from './backend/town';
import './fonts';
import styles from './styles.css?inline';

const FOLLOW_EVERY = 300;

let close: (() => void) | null = null;

/**
 * Opens the character page beside the game, for a town that lives in the game's own page. Call again to close it.
 * It lives in a shadow root, so that its styles and the game's stay apart. A frame would do that too, but a page
 * that is itself shown in a sandboxed frame can't reach into one.
 */
export function toggleCharacterPage(town: TownApi, viewer: () => { userId: string; name: string }): void {
  if (close) return close();

  const panel = document.createElement('aside');
  panel.ariaLabel = 'Character page';
  panel.style.cssText = 'all:initial;position:fixed;right:0;top:0;z-index:60;width:min(480px,100vw);height:100%;overflow-y:auto;overscroll-behavior:contain;background:#fff;box-shadow:0 0 40px #0008';
  const style = document.createElement('style');
  style.textContent = styles;
  const page = document.createElement('div');
  page.className = 'page';
  panel.attachShadow({ mode: 'open' }).append(style, page);
  document.body.append(panel);

  let shown: string | null = null;
  let typed: string | null = null;
  const follow = () => {
    const { userId, name } = viewer();
    // Wait until they stop typing the name, rather than looking up every letter.
    const settled = userId === typed || shown === null;
    typed = userId;
    if (!settled || userId === shown) return;
    shown = userId;
    render(<App key={userId} backend={new GameBackend(town, userId, name || 'nobody')} onClose={close!} />, page);
  };
  const timer = setInterval(follow, FOLLOW_EVERY);
  close = () => {
    close = null;
    clearInterval(timer);
    render(null, page);
    panel.remove();
  };
  follow();
}
