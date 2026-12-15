import { Events } from 'discord.js';
import { onStreakMessage } from '../lib/streak.js';

// Il primo messaggio del giorno accende (o allunga) la streak.
export default {
  name: Events.MessageCreate,
  async execute(message) {
    await onStreakMessage(message).catch((err) => console.error('Streak:', err.message));
  },
};
