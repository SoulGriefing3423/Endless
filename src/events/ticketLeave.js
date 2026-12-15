import { Events } from 'discord.js';
import { onLeave } from '../lib/tickets.js';
import { onRepLeave } from '../lib/partners.js';

// Chi esce: i suoi ticket si chiudono; se era referente di un partner, lo staff lo sa.
export default {
  name: Events.GuildMemberRemove,
  async execute(member) {
    await onLeave(member).catch((err) => console.error('Ticket (uscita):', err.message));
    await onRepLeave(member).catch((err) => console.error('Partner (uscita):', err.message));
  },
};
