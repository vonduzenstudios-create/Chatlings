import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sim } from '../engine/sim/sim';
import { ChatInbox } from './inbox';
import { parseIrcLine, toChatMessage } from './irc';
import type { ChatMessage } from './message';
import { parseCommand, parseFaith, parsePageCode } from './parse';
import { PretendChat } from './pretend';
import { channelName, TwitchChat, type SocketLike } from './twitch';

const privmsg = (text: string, tags = '') =>
  `@badge-info=;badges=;color=#1E90FF;display-name=Dana;id=abc;room-id=99;tmi-sent-ts=1700000000000;user-id=42${tags} :dana!dana@dana.tmi.twitch.tv PRIVMSG #life :${text}`;
const read = (text: string, tags?: string) => toChatMessage(parseIrcLine(privmsg(text, tags))!);

describe('parseCommand', () => {
  const cases: [string, string | null][] = [
    ['!fish', 'fish'],
    ['!FISH please', 'fish'],
    ['  ! fish', 'fish'],
    ['!fish!!', 'fish'],
    ['！fish', 'fish'],
    ['!fish \u{e0000}', 'fish'],
    ['\u200b!fi\u200bsh', 'fish'],
    ['!dojo', 'train'],
    ['!fish !mine', 'fish'],
    ['fish', null],
    ['try !fish', null],
    ['!fisherman', null],
    ['!fish2', null],
    ['!fishé', null],
    ['!constructor', null],
    ['!', null],
    ['', null],
  ];
  for (const [text, expected] of cases) {
    it(`${JSON.stringify(text)} is ${expected}`, () => expect(parseCommand(text)).toEqual(expected));
  }
});

describe('prayers', () => {
  for (const [text, faith] of [['!pray', null], ['!pray duck', 'duck'], ['!worship the Helix Fossil!', 'helix'], ['!PRAY stinky cheese', 'cheese'], ['!duck', 'duck'], ['!fossil', 'helix'], ['!pray rubber ducky', 'duck'], ['!stinkycheese', 'cheese'], ['!pray to my cat', null]] as const)
    it(text, () => expect([parseCommand(text), parseFaith(text)]).toEqual(['pray', faith]));
  it('leaves the cheese roll its command', () => expect(parseCommand('!cheese')).toBe('cheese'));
});

describe('parsePageCode', () => {
  const cases: [string, string | null][] = [
    ['!sheet 482913', '482913'], ['! Sheet 482 913 thanks', '482913'], ['！sheet ４８２９１３', '482913'], ['!sheet482913', '482913'],
    ['!sheet', null], ['!sheet 48291', null], ['!sheet 4829131', null], ['type !sheet 482913', null], ['482913', null],
  ];
  for (const [text, expected] of cases) it(`${JSON.stringify(text)} is ${expected}`, () => expect(parsePageCode(text)).toEqual(expected));
});

describe('reading a Twitch line', () => {
  it('takes the player and text', () => {
    expect(read('!fish : now')).toEqual({
      userId: '42', login: 'dana', name: 'Dana', color: '#1E90FF', text: '!fish : now',
    });
  });
  it('finds the command in a reply', () => {
    expect(read('@Bob !fish', ';reply-parent-msg-id=x')?.text).toEqual('!fish');
  });
  it('unwraps /me', () => expect(read('\u0001ACTION !fish\u0001')?.text).toEqual('!fish'));
  it('skips messages shared from another channel, keeps its own', () => {
    expect(read('!fish', ';source-room-id=7')).toEqual(null);
    expect(read('!fish', ';source-room-id=99')).not.toBeNull();
  });
  it('unescapes tags', () => {
    expect(parseIrcLine('@a=x\\sy\\:\\\\z;b PING')?.tags.a).toEqual('x y;\\z');
  });
  it('survives junk', () => {
    for (const line of ['', ' ', '@', '@a=b', ':x', ':x ', '@a=b :c']) expect(parseIrcLine(line)).toEqual(null);
  });
});

describe('ChatInbox', () => {
  const say = (inbox: ChatInbox, userId: string, text: string, login = `u${userId}`) =>
    inbox.add({ userId, login, name: login, color: null, text });
  const drained = (inbox: ChatInbox) => inbox.drain().map((p) => [p.userId, p.command]);

  it('merges each viewer to one entry with their latest command', () => {
    const inbox = new ChatInbox();
    for (const text of ['!fish', '!work', 'hello', '!dance']) say(inbox, '1', text);
    say(inbox, '2', 'just talking');
    expect(drained(inbox)).toEqual([['1', 'work'], ['2', null]]);
    expect(drained(inbox)).toEqual([]);
  });
  it('keeps a first command typed right after !birth', () => {
    const inbox = new ChatInbox();
    say(inbox, '1', '!birth');
    say(inbox, '1', '!fish');
    expect(drained(inbox)).toEqual([['1', 'birth']]);
    expect(drained(inbox)).toEqual([['1', 'fish']]);
    expect(drained(inbox)).toEqual([]);
  });
  it('ignores chat bots', () => {
    const inbox = new ChatInbox();
    say(inbox, '1', '!birth to join', 'nightbot');
    expect(drained(inbox)).toEqual([]);
  });
});

describe('TwitchChat', () => {
  class FakeSocket implements SocketLike {
    onopen: SocketLike['onopen'] = null;
    onmessage: SocketLike['onmessage'] = null;
    onclose: SocketLike['onclose'] = null;
    onerror: SocketLike['onerror'] = null;
    sent: string[] = [];
    closed = false;
    send(data: string) { this.sent.push(data); }
    close() { this.closed = true; }
    receive(...lines: string[]) { this.onmessage?.({ data: lines.map((l) => `${l}\r\n`).join('') }); }
  }
  let sockets: FakeSocket[];
  let chat: TwitchChat;
  const latest = () => sockets.at(-1)!;
  const goLive = () => {
    latest().onopen?.({});
    latest().receive(':tmi.twitch.tv 001 x :Welcome', '@room-id=99 :tmi.twitch.tv ROOMSTATE #life');
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    chat = new TwitchChat({ channel: '#Life', connect: () => (sockets.push(new FakeSocket()), latest()) });
    chat.start();
  });

  it('joins as a guest and hears chat', () => {
    goLive();
    expect(latest().sent[1]).toMatch(/^NICK justinfan\d+$/);
    expect(latest().sent.at(-1)).toEqual('JOIN #life');
    expect(chat.status).toEqual('live');
    latest().receive(privmsg('!fish'), 'PING :abc', privmsg('hi'));
    expect(chat.drain()).toEqual([{ userId: '42', name: 'Dana', color: '#1E90FF', command: 'fish' }]);
    expect(latest().sent.at(-1)).toEqual('PONG :abc');
  });
  it('hands on a code for the player website, with who typed it', () => {
    const typed: unknown[] = [];
    chat.onPageCode = (t) => typed.push(t);
    goLive();
    latest().receive(privmsg('!sheet 482913'), privmsg('!fish'));
    expect(typed).toEqual([{ code: '482913', userId: '42' }]);
    expect(chat.drain()).toMatchObject([{ userId: '42', command: 'fish' }]);
  });
  it('comes back after a drop, a requested reconnect and a dead line', () => {
    goLive();
    latest().onclose?.({});
    expect(chat.status).toEqual('reconnecting');
    vi.advanceTimersByTime(1_300);
    expect(sockets.length).toEqual(2);
    goLive();
    latest().receive(':tmi.twitch.tv RECONNECT', privmsg('too late'));
    expect(latest().closed).toBe(true);
    expect(chat.drain()).toEqual([]);
    vi.advanceTimersByTime(1_300);
    expect(sockets.length).toEqual(3);
    goLive();
    vi.advanceTimersByTime(60_000);
    expect(latest().sent.at(-1)).toEqual('PING :still-there');
    expect(chat.status).toEqual('live');
    vi.advanceTimersByTime(10_000);
    expect(chat.status).toEqual('reconnecting');
  });
  it('stays connected while the quiet line still answers', () => {
    goLive();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(60_000);
      latest().receive(':tmi.twitch.tv PONG tmi.twitch.tv :still-there');
    }
    expect(sockets.length).toEqual(1);
  });
  it('waits longer after each failure, up to about 30 seconds', () => {
    for (let i = 0; i < 8; i++) {
      const base = Math.min(30_000, 1_000 * 2 ** i);
      latest().onclose?.({});
      vi.advanceTimersByTime(base * 0.74);
      expect(sockets.length).toEqual(i + 1);
      vi.advanceTimersByTime(base * 0.52);
      expect(sockets.length).toEqual(i + 2);
    }
  });
  it('gives up on a bad login, and stop means stop', () => {
    latest().onopen?.({});
    latest().receive(':tmi.twitch.tv NOTICE * :Login authentication failed');
    expect(chat.status).toEqual('stopped');
    vi.advanceTimersByTime(600_000);
    expect(sockets.length).toEqual(1);
  });
  it('reads channel names as people paste them', () => {
    expect(channelName('https://www.twitch.tv/Some_One?x=1')).toEqual('some_one');
    expect(() => channelName('not a channel')).toThrow();
  });
});

describe('PretendChat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  const run = (crowd: number, seconds: number, during?: (chat: PretendChat) => void) => {
    const chat = new PretendChat({ crowd });
    const heard: ChatMessage[] = [];
    chat.onMessage = (m) => heard.push(m);
    chat.start();
    during?.(chat);
    vi.advanceTimersByTime(seconds * 1000);
    chat.stop();
    return heard;
  };
  it('chats at a steady rate, and everyone is born first', () => {
    const heard = run(1800, 60);
    expect(Math.abs(heard.length - 600)).toBeLessThanOrEqual(1);
    const seen = new Set<string>();
    for (const m of heard) {
      if (!seen.has(m.userId)) expect(m.text).toEqual('!birth');
      seen.add(m.userId);
    }
  });
  it('gives 10,000 viewers different names', () => {
    const names = new Map<string, string>();
    for (const m of run(10_000, 1200)) names.set(m.userId, m.name.toLowerCase());
    expect(names.size).toBeGreaterThan(9_000);
    expect(new Set(names.values()).size).toEqual(names.size);
  });
  it('piles into an event', () => {
    const heard = run(1000, 40, (chat) => chat.rush('!work'));
    expect(heard.filter((m) => m.text === '!work').length).toBeGreaterThan(200);
  });
  it('treats one name as one player', () => {
    const chat = new PretendChat();
    const heard: ChatMessage[] = [];
    chat.onMessage = (m) => heard.push(m);
    chat.start();
    chat.say(' Matthew ', '!birth');
    chat.say('matthew', '!fish');
    chat.say('', '!fish');
    chat.stop();
    expect(heard.map((m) => m.userId)).toEqual(['pretend:matthew', 'pretend:matthew']);
  });
  it('runs a crowd of 10,000 through the town', () => {
    const chat = new PretendChat({ crowd: 10_000, secondsBetweenMessages: 5 });
    const sim = new Sim({ seed: 1, residents: 0 });
    chat.start();
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(1_000);
      for (const input of chat.drain()) sim.hear(input);
    }
    chat.stop();
    expect(sim.characters.length).toBeGreaterThan(9_000);
    expect(new Set(sim.characters.map((c) => c.activity)).size).toBeGreaterThan(3);
  });
});
