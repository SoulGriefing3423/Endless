import { Events } from 'discord.js';
import { scheduleMemberCount } from '../lib/membercount.js';

// Qualcuno esce: il numero nella vocale "Membri" si aggiorna.
export default {
  name: Events.GuildMemberRemove,
  execute(member) { scheduleMemberCount(member.guild); },
};
