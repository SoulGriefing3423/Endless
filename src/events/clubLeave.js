import { Events } from 'discord.js';
import { ownerLeft } from '../lib/clubs.js';

// Esce chi ha un club privato: se non rientra entro 7 giorni il club si elimina.
export default {
  name: Events.GuildMemberRemove,
  async execute(member) { await ownerLeft(member.guild, member.id).catch((err) => console.error('Club (uscita):', err.message)); },
};
