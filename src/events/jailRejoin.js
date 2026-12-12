import { Events } from 'discord.js';
import { reapplyOnJoin } from '../lib/jail.js';

// Uscire e rientrare non fa scappare dalla prigione.
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    await reapplyOnJoin(member).catch((err) => console.error('Prigione al rientro:', err.message));
  },
};
