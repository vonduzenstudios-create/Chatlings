import type { ChatSource } from '../shared';
import { mountPretendPanel, type PretendPanel } from './panel';
import { PretendChat } from './pretend';
import { TwitchChat } from './twitch';

/**
 * Picks where chat comes from, using the page address. For the browser version only.
 *   ?channel=somechannel   real Twitch chat, read as a guest
 *   ?crowd=200             pretend chat with 200 made-up viewers
 *   (nothing)              pretend chat with nobody but you
 */
export function chatForPage(query = new URLSearchParams(location.search)): { chat: ChatSource; say?: PretendChat['say']; panel?: PretendPanel } {
  const channel = query.get('channel');
  if (channel) {
    const chat = new TwitchChat({ channel });
    chat.onStatus = (status, detail) => console.info(`Twitch chat #${chat.channel}: ${status}${detail ? ` (${detail})` : ''}`);
    return { chat };
  }
  const crowd = Math.max(0, Math.floor(Number(query.get('crowd')) || 0));
  const chat = new PretendChat({ crowd });
  const panel = mountPretendPanel(chat, crowd);
  return { chat, panel, say: (name, text) => chat.say(name, text) };
}
