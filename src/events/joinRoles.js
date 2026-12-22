import { Events } from 'discord.js';
import { giveJoinRoles } from '../lib/joinroles.js';
import { inLine } from '../lib/lock.js';

// Chi entra: ruoli base e, se era già stato qui, i ruoli che aveva.
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    await inLine(`entra:${member.id}`, () => giveJoinRoles(member)).catch((err) => console.error('Ruoli all\'ingresso:', err.message));
  },
};
