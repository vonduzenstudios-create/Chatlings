import { COMMANDS, type ChatInput, type CommandName, type FaithId } from '../shared';
import type { ChatMessage } from './message';
import { parseCommand, parseFaith } from './parse';

/** Chat bots that post reminders such as "!birth to join", which would give them a character. */
const BOTS = new Set([
  'nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'botrixoficial',
  'sery_bot', 'soundalerts', 'kofistreambot', 'own3d', 'pokemoncommunitygame',
]);

/** Being born, something to do, and entering an event don't replace each other. */
type Slot = 'birth' | 'activity' | 'event';
const slotOf = (command: CommandName): Slot =>
  command === 'birth' ? 'birth' : COMMANDS[command].ready && !COMMANDS[command].activity ? 'event' : 'activity';

interface Waiting extends Record<Slot, CommandName | null> {
  message: ChatMessage;
  /** Goes with an activity that is a prayer. */
  faith: FaithId | null;
}

/**
 * Collects chat between game ticks and merges it to one entry per viewer. However fast chat
 * scrolls, the game handles each viewer at most once per tick, and someone spamming commands
 * costs no more than someone who typed once.
 */
export class ChatInbox {
  private waiting = new Map<string, Waiting>();

  add(message: ChatMessage): void {
    if (BOTS.has(message.login)) return;
    const entry = this.waiting.get(message.userId) ?? { message, birth: null, activity: null, event: null, faith: null };
    entry.message = message;
    const command = parseCommand(message.text);
    // A command the game can't do yet counts as talk, so it doesn't push out one that works.
    if (command && COMMANDS[command].ready) {
      entry[slotOf(command)] = command;
      if (command === 'pray') entry.faith = parseFaith(message.text);
    }
    this.waiting.set(message.userId, entry);
  }

  /**
   * One entry for everyone who spoke since the last call, in the order they first spoke. Each
   * entry holds one command, so someone who typed "!birth" and then "!fish" in the same tick
   * is born now and goes fishing on the next call.
   */
  drain(): ChatInput[] {
    if (this.waiting.size === 0) return [];
    const batch = this.waiting;
    this.waiting = new Map();
    return Array.from(batch, ([userId, entry]) => {
      const { name, color } = entry.message;
      const command = entry.birth ?? entry.activity ?? entry.event;
      if (command) {
        entry[slotOf(command)] = null;
        if (entry.birth ?? entry.activity ?? entry.event) this.waiting.set(userId, entry);
      }
      return { userId, name, color, command, ...(command === 'pray' && { faith: entry.faith }) };
    });
  }
}
