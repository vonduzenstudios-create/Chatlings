import type { ChatMessage } from './message';

/** A parsed line of Twitch's chat protocol (IRC with message tags). */
export interface IrcLine {
  tags: Record<string, string>;
  /** Who sent it, up to the "!" (a login name or a server name). */
  nick: string;
  command: string;
  params: string[];
}

const TAG_ESCAPES: Record<string, string> = { ':': ';', s: ' ', r: '\r', n: '\n', '\\': '\\' };

function unescapeTag(value: string): string {
  return value.includes('\\')
    ? value.replace(/\\(.?)/gs, (_, c: string) => TAG_ESCAPES[c] ?? c)
    : value;
}

export function parseIrcLine(line: string): IrcLine | null {
  let rest = line;
  const tags: Record<string, string> = Object.create(null);

  if (rest.startsWith('@')) {
    const end = rest.indexOf(' ');
    if (end < 0) return null;
    for (const pair of rest.slice(1, end).split(';')) {
      const eq = pair.indexOf('=');
      if (eq < 0) tags[pair] = '';
      else tags[pair.slice(0, eq)] = unescapeTag(pair.slice(eq + 1));
    }
    rest = rest.slice(end + 1).trimStart();
  }

  let nick = '';
  if (rest.startsWith(':')) {
    const end = rest.indexOf(' ');
    if (end < 0) return null;
    nick = rest.slice(1, end).split('!', 1)[0];
    rest = rest.slice(end + 1).trimStart();
  }

  // Everything after the first " :" is one final parameter that may hold spaces.
  const split = rest.indexOf(' :');
  const head = split < 0 ? rest : rest.slice(0, split);
  const params = head.split(' ').filter(Boolean);
  if (split >= 0) params.push(rest.slice(split + 2));
  const command = params.shift();
  return command ? { tags, nick, command, params } : null;
}

/**
 * Turns a PRIVMSG line into a chat message. Returns null for anything that isn't a viewer
 * talking in this channel, including messages mirrored in from another channel during a
 * Shared Chat session: those people are watching someone else's stream.
 */
export function toChatMessage(line: IrcLine): ChatMessage | null {
  if (line.command !== 'PRIVMSG' || line.params.length < 2) return null;
  const { tags, nick } = line;
  const userId = tags['user-id'];
  if (!userId || !nick) return null;
  const sourceRoom = tags['source-room-id'];
  if (sourceRoom && sourceRoom !== tags['room-id']) return null;

  let text = line.params[1];
  // "/me goes fishing" arrives wrapped in a control sequence.
  const action = /^\u0001ACTION (.*?)\u0001?$/s.exec(text);
  if (action) text = action[1];
  // A reply arrives with "@name " in front, which would hide the command behind it.
  if (tags['reply-parent-msg-id']) text = text.replace(/^@\S+\s+/, '');

  const { color } = tags;
  return {
    userId,
    login: nick.toLowerCase(),
    name: tags['display-name']?.trim() || nick,
    color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : null,
    text,
  };
}
