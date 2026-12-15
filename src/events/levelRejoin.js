import { Events } from 'discord.js';
import { getLevelRow, syncLevelRoles } from '../lib/levels.js';

// Chi esce e rientra ritrova i ruoli dei livelli.
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    if (member.user.bot) return;
    const row = await getLevelRow(member.id).catch(() => null);
    if (row?.level > 0) await syncLevelRoles(member, row.level).catch(() => {});
  },
};
