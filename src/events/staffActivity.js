import { Events } from 'discord.js';
import { countMessage } from '../lib/stafflevels.js';

// I messaggi dello staff contano per i livelli staff (salvati ogni minuto).
export default {
  name: Events.MessageCreate,
  execute(message) {
    try { countMessage(message); } catch (err) { console.error('Attività staff:', err.message); }
  },
};
