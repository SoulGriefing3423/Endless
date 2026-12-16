import { Events } from 'discord.js';
import { onChatMessage } from '../lib/games.js';
import { isGameThread, touchThread } from '../lib/gamethreads.js';

// Ogni tanto, in chat, compare un forziere di stelle. Nei tavoli dei giochi
// ogni messaggio conta come attività (il tavolo si chiude dopo 2 giorni senza).
export default {
  name: Events.MessageCreate,
  async execute(message) {
    await onChatMessage(message).catch((err) => console.error('Forziere:', err.message));
    if (isGameThread(message.channel)) touchThread(message.channelId);
  },
};
