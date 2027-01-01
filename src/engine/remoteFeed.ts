import { Mirror } from './mirror';
import type { PageMessage, TownMessage } from './wire';

const RETRY_MS = 2000;

/** Watches a town that runs in its own program. Reconnects by itself, and starts afresh if the town did. */
export class RemoteFeed extends Mirror {
  onStatus?: (connected: boolean) => void;
  private socket: WebSocket | null = null;

  constructor(private url: string, private reload: () => void, delay = 0) {
    super(delay);
    this.connect();
  }

  private connect() {
    const socket = new WebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    socket.onmessage = ({ data }) => this.receive(typeof data === 'string' ? (JSON.parse(data) as TownMessage) : (data as ArrayBuffer));
    socket.onopen = () => { this.socket = socket; this.connected(); this.onStatus?.(true); };
    socket.onclose = () => {
      this.socket = null;
      this.onStatus?.(false);
      setTimeout(() => this.connect(), RETRY_MS);
    };
  }

  protected startAfresh() { this.reload(); }

  protected send(m: PageMessage) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(m));
    return true;
  }
}
