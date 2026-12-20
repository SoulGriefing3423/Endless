import { Events } from 'discord.js';
import { onBump } from '../lib/bump.js';

// DISBOARD risponde a /bump: grazie a chi l'ha fatto e promemoria tra 2 ore.
export default {
  name: Events.MessageCreate,
  execute(message) {
    if (!message.author?.bot) return;
    onBump(message).catch((err) => console.error('Bump:', err.message));
  },
};
