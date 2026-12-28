/** One chat message, wherever it came from. */
export interface ChatMessage {
  /** Twitch's user id. Unlike a name, it never changes. */
  userId: string;
  /** Lowercase account name. */
  login: string;
  /** The name as the viewer writes it. */
  name: string;
  /** Chat name colour as #rrggbb, or null if they never picked one. */
  color: string | null;
  text: string;
}
