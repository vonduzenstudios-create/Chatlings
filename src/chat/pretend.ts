import type { ChatInput, ChatSource, CommandName } from '../shared';

/** Chat for testing without Twitch. A stand-in: the chat work replaces it with a fuller one. */
export class PretendChat implements ChatSource {
  private said = new Map<string, ChatInput>();

  start() {}
  stop() {}

  say(name: string, text: string) {
    const userId = name.toLowerCase();
    const word = /^!(\w+)/.exec(text.trim())?.[1].toLowerCase();
    const known: Record<string, CommandName> = { birth: 'birth', fish: 'fish', train: 'train', dojo: 'train', work: 'work', home: 'home' };
    this.said.set(userId, { userId, name, color: null, command: (word && known[word]) || this.said.get(userId)?.command || null });
  }

  drain() {
    const all = [...this.said.values()];
    this.said.clear();
    return all;
  }
}
