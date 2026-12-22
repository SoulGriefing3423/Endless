import { Events } from 'discord.js';
import { reapplyOnJoin } from '../lib/jail.js';
import { requarantine } from '../lib/joinroles.js';
import { inLine } from '../lib/lock.js';

// Uscire e rientrare non fa scappare dalla prigione, né dalla quarantena.
// I moduli che danno ruoli a chi entra passano in fila, uno alla volta (entra:<id>).
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    await inLine(`entra:${member.id}`, async () => {
      await reapplyOnJoin(member).catch((err) => console.error('Prigione al rientro:', err.message));
      await requarantine(member).catch((err) => console.error('Quarantena al rientro:', err.message));
    });
  },
};
