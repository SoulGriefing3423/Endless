import { Events } from 'discord.js';
import { handleRemoved } from '../lib/counting.js';

// Se qualcuno cancella l'ultimo numero il bot lo ricorda a tutti.
export default {
  name: Events.MessageDelete,
  execute(message) {
    handleRemoved(message, 'cancellato').catch(() => {});
  },
};
