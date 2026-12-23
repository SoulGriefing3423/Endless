import { Events } from 'discord.js';
import { ownerBack } from '../lib/clubs.js';

// Rientra in tempo chi aveva un club privato: resta suo.
export default {
  name: Events.GuildMemberAdd,
  async execute(member) { await ownerBack(member.guild, member.id).catch((err) => console.error('Club (rientro):', err.message)); },
};
