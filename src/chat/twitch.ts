import type { ChatInput, ChatSource, TypedCode } from '../shared';
import { ChatInbox } from './inbox';
import { parseIrcLine, toChatMessage } from './irc';
import { parsePageCode } from './parse';

export type ChatStatus = 'connecting' | 'live' | 'reconnecting' | 'stopped';

export const TWITCH_CHAT_URL = 'wss://irc-ws.chat.twitch.tv:443';

/** The parts of the standard WebSocket this file uses, so tests can pass in a stand-in. */
export interface SocketLike {
  onopen: ((event: any) => void) | null;
  onmessage: ((event: any) => void) | null;
  onclose: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  send(data: string): void;
  close(): void;
}

export interface TwitchChatOptions {
  /** Channel name, with or without "#", or a twitch.tv link. */
  channel: string;
  /**
   * Leave out to read as a guest, which needs no account or secret. Pass a login and a user
   * token with the chat:read scope if Twitch ever stops allowing guests. Never put a token in
   * code that ships to a web page.
   */
  auth?: { login: string; token: string };
  connect?: (url: string) => SocketLike;
}

const JOIN_TIMEOUT = 15_000;
/** Check on a quiet line this often. A quiet chat and a dead connection look the same. */
const QUIET_CHECK = 60_000;
const PONG_TIMEOUT = 10_000;
const FIRST_RETRY = 1_000;
const MAX_RETRY = 30_000;

export function channelName(input: string): string {
  const name = input
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?((www|m)\.)?twitch\.tv\//, '')
    .replace(/^[#@]/, '')
    .replace(/[/?#].*$/, '');
  if (!/^[a-z0-9_]{1,25}$/.test(name)) throw new Error(`Not a Twitch channel name: "${input}"`);
  return name;
}

/**
 * Reads a Twitch channel's chat and stays connected. It only listens: nothing in here can
 * post to chat.
 */
export class TwitchChat implements ChatSource {
  status: ChatStatus = 'stopped';
  /** Called on every status change. `detail` is a short reason, when there is one. */
  onStatus?: (status: ChatStatus, detail?: string) => void;

  /** Called when a viewer types the code that the player website shows them. */
  onPageCode?: (typed: TypedCode) => void;

  readonly channel: string;
  /** The Twitch user id of whoever owns the channel, once it has been joined. */
  ownerId: string | null = null;
  private readonly auth: TwitchChatOptions['auth'];
  private readonly connect: (url: string) => SocketLike;
  private readonly inbox = new ChatInbox();
  private socket: SocketLike | null = null;
  private failures = 0;
  /** The one pending deadline: joining, checking a quiet line, awaiting a pong or retrying. */
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: TwitchChatOptions) {
    this.channel = channelName(options.channel);
    this.auth = options.auth;
    this.connect = options.connect ?? ((url) => new WebSocket(url));
  }

  start(): void {
    if (this.status !== 'stopped') return;
    this.failures = 0;
    this.setStatus('connecting');
    this.open();
  }

  stop(detail?: string): void {
    this.drop();
    this.setStatus('stopped', detail);
  }

  drain(): ChatInput[] {
    return this.inbox.drain();
  }

  private open(): void {
    const socket = this.connect(TWITCH_CHAT_URL);
    this.socket = socket;
    this.wait(JOIN_TIMEOUT, () =>
      this.retry(`no answer from #${this.channel}, check that the channel name is right`),
    );

    socket.onopen = () => {
      socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      if (this.auth) {
        socket.send(`PASS oauth:${this.auth.token.replace(/^oauth:/, '')}`);
        socket.send(`NICK ${this.auth.login.toLowerCase()}`);
      } else {
        socket.send(`NICK justinfan${10_000 + Math.floor(Math.random() * 80_000)}`);
      }
      socket.send(`JOIN #${this.channel}`);
    };
    socket.onmessage = (event) => {
      for (const line of String(event.data).split('\r\n')) {
        // A line can end this connection, and the rest of the batch goes with it.
        if (this.socket !== socket) return;
        if (line) this.receive(line);
      }
    };
    socket.onclose = () => this.retry('connection closed');
    // A close event always follows an error, so there is nothing more to do here.
    socket.onerror = () => {};
  }

  private receive(raw: string): void {
    if (this.status === 'live') this.watchForSilence();
    const line = parseIrcLine(raw);
    if (!line) return;

    switch (line.command) {
      case 'PRIVMSG': {
        const message = toChatMessage(line);
        if (!message) break;
        this.inbox.add(message);
        const code = parsePageCode(message.text);
        if (code) this.onPageCode?.({ code, userId: message.userId });
        break;
      }
      case 'PING':
        this.socket?.send(`PONG :${line.params[0] ?? ''}`);
        break;
      case 'ROOMSTATE': // Sent once the channel has been joined.
        this.ownerId = line.tags['room-id'] || this.ownerId;
        if (this.status !== 'live') {
          this.failures = 0;
          this.setStatus('live');
          this.watchForSilence();
        }
        break;
      case 'RECONNECT': // Twitch is about to restart this server.
        this.retry('Twitch asked for a reconnect');
        break;
      case 'NOTICE': {
        const text = line.params[1] ?? '';
        // A bad token stays bad, so trying again would only get the address blocked.
        if (/^(Login authentication failed|Improperly formatted auth)/i.test(text)) this.stop(text);
        else if (line.tags['msg-id'] === 'msg_channel_suspended') this.retry(text);
        break;
      }
    }
  }

  private watchForSilence(): void {
    this.wait(QUIET_CHECK, () => {
      this.socket?.send('PING :still-there');
      this.wait(PONG_TIMEOUT, () => this.retry('Twitch went quiet'));
    });
  }

  private retry(detail: string): void {
    this.drop();
    this.setStatus('reconnecting', detail);
    // Doubling waits with some randomness, so a Twitch outage isn't met with a hammering.
    const delay = Math.min(MAX_RETRY, FIRST_RETRY * 2 ** this.failures) * (0.75 + Math.random() / 2);
    this.failures += 1;
    this.wait(delay, () => this.open());
  }

  /** Lets go of the current connection without triggering another retry. */
  private drop(): void {
    clearTimeout(this.timer);
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
  }

  private wait(ms: number, then: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(then, ms);
  }

  private setStatus(status: ChatStatus, detail?: string): void {
    this.status = status;
    this.onStatus?.(status, detail);
  }
}
