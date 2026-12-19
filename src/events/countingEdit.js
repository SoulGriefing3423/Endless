import { Events } from 'discord.js';
import { handleRemoved } from '../lib/counting.js';

// Se qualcuno cambia l'ultimo numero il bot ricorda quello vero.
export default {
  name: Events.MessageUpdate,
  execute(_old, message) {
    handleRemoved(message, 'modificato').catch(() => {});
  },
};
