import { Events } from 'discord.js';
import { onJoin } from '../lib/welcome.js';
import { getJail } from '../lib/jail.js';

export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    // Chi rientra durante la prigione non riceve il benvenuto.
    await onJoin(member, { skipWelcome: !!(await getJail(member.id)) }).catch((err) => console.error('Benvenuto:', err));
  },
};
