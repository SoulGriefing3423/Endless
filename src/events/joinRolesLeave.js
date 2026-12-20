import { Events } from 'discord.js';
import { rememberRoles } from '../lib/joinroles.js';

// Chi esce: si ricordano i suoi ruoli, per ridarglieli se rientra.
export default {
  name: Events.GuildMemberRemove,
  async execute(member) {
    await rememberRoles(member).catch((err) => console.error('Ruoli (uscita):', err.message));
  },
};
