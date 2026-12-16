import { Events } from 'discord.js';
import { onChatMessage, onGamesMessage } from '../lib/games.js';

// Ogni tanto, in chat, compare un forziere di stelle; nel canale dei giochi il pannello torna in fondo.
export default {
  name: Events.MessageCreate,
  async execute(message) {
    await onChatMessage(message).catch((err) => console.error('Forziere:', err.message));
    onGamesMessage(message);
  },
};
