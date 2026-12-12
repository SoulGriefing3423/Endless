import { Events } from 'discord.js';
import { onLeave } from '../lib/welcome.js';

export default {
  name: Events.GuildMemberRemove,
  async execute(member) {
    await onLeave(member).catch((err) => console.error('Uscita:', err));
  },
};
