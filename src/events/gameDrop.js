import { Events } from 'discord.js';
import { onChatMessage } from '../lib/games.js';

// Ogni tanto, in chat, compare un forziere di stelle.
export default {
  name: Events.MessageCreate,
  async execute(message) {
    await onChatMessage(message).catch((err) => console.error('Forziere:', err.message));
  },
};
