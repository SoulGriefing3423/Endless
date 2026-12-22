import { Events } from 'discord.js';
import { getLevelRow, syncLevelRoles } from '../lib/levels.js';
import { isConfined } from '../lib/joinroles.js';
import { inLine } from '../lib/lock.js';

// Chi esce e rientra ritrova i ruoli dei livelli.
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    if (member.user.bot) return;
    await inLine(`entra:${member.id}`, async () => {
      if (await isConfined(member.id)) return; // li ritrova quando esce dalla prigione
      const row = await getLevelRow(member.id);
      if (row.level > 0) await syncLevelRoles(member.guild.members.cache.get(member.id) ?? member, row.level);
    }).catch((err) => console.error('Livelli al rientro:', err.message));
  },
};
