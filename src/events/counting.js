import { Events } from 'discord.js';
import { handleMessage } from '../lib/counting.js';

// Counting: ogni numero scritto in "💯・counting".
export default {
  name: Events.MessageCreate,
  execute(message) {
    handleMessage(message).catch((err) => console.error('Counting:', err.message));
  },
};
