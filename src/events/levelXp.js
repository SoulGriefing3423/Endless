import { Events } from 'discord.js';
import { onMessage } from '../lib/levels.js';

// Esperienza e stelle a chi chatta (al massimo una volta al minuto).
export default {
  name: Events.MessageCreate,
  async execute(message) {
    await onMessage(message).catch((err) => console.error('Livelli:', err.message));
  },
};
