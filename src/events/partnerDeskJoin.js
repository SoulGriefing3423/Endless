import { Events } from 'discord.js';
import { onDeskJoin } from '../lib/partnerdesk.js';

// Entra il gestore che si aspettava: la sua partnership esce da sola.
export default {
  name: Events.GuildMemberAdd,
  execute(member) {
    onDeskJoin(member).catch((err) => console.error('Partner (entrata gestore):', err.message));
  },
};
