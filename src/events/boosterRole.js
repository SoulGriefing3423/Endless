import { Events } from 'discord.js';
import { checkBooster } from '../lib/freeperks.js';

// Il ruolo dei booster segue il boost vero (arriva e va via da solo).
export default {
  name: Events.GuildMemberUpdate,
  execute(old, member) {
    if (Boolean(old?.premiumSince) === Boolean(member.premiumSince) && !old?.partial) return;
    checkBooster(member).catch((err) => console.error('Booster:', err.message));
  },
};
