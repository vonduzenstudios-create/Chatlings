import { render } from 'preact';
import type { AdminOrder, AdminState } from '../../../src/shared';
import '../fonts';
import styles from '../styles.css?inline';
import { Admin } from './Admin';
import adminStyles from './admin.css?inline';

let close: (() => void) | null = null;

/** Opens the admin page beside the game, for a town that lives in the game's own page. Call again to close it. In a shadow root, like the character page. */
export function toggleAdmin(admin: { state(): AdminState; order(order: AdminOrder): void }): void {
  if (close) return close();
  const panel = document.createElement('aside');
  panel.ariaLabel = 'Admin page';
  panel.style.cssText = 'all:initial;position:fixed;right:0;top:0;z-index:61;width:min(460px,100vw);height:100%;overflow-y:auto;overscroll-behavior:contain;background:#fff;box-shadow:0 0 40px #0008';
  const style = document.createElement('style'), page = document.createElement('div');
  style.textContent = styles + adminStyles;
  page.className = 'page';
  panel.attachShadow({ mode: 'open' }).append(style, page);
  document.body.append(panel);

  close = () => {
    close = null;
    render(null, page);
    panel.remove();
  };
  const desk = {
    watch(tell: (contact: { is: 'live'; state: AdminState }) => void) {
      const look = () => tell({ is: 'live', state: admin.state() });
      const timer = setInterval(look, 400);
      look();
      return () => clearInterval(timer);
    },
    order: async (order: AdminOrder) => admin.order(order),
  };
  render(<Admin desk={desk} onClose={close} />, page);
}
