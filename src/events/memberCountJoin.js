import { Events } from 'discord.js';
import { scheduleMemberCount } from '../lib/membercount.js';

// Qualcuno entra: il numero nella vocale "Membri" si aggiorna.
export default {
  name: Events.GuildMemberAdd,
  execute(member) { scheduleMemberCount(member.guild); },
};
