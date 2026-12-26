// Pulsanti dei vantaggi dei gradi: cancella promemoria, partecipa al giveaway.
import { MessageFlags } from 'discord.js';
import { deleteReminder } from '../lib/perks.js';
import { toggleEntry } from '../lib/giveaway.js';

export default {
  prefix: 'perk',
  async execute(i, [action, id]) {
    if (action === 'remdel') {
      let n = 0;
      for (const v of i.values) n += (await deleteReminder(i.user.id, Number(v))).length;
      return i.update({ content: `⏰ Cancellati **${n}** promemoria.`, components: [] });
    }
    if (action === 'gw') {
      const r = await toggleEntry(i.guild, Number(id), i.member);
      return i.reply({
        flags: MessageFlags.Ephemeral,
        content: r.error ? `⚠️ ${r.error}` : r.joined ? `🎉 Partecipi${r.tickets > 1 ? ` con **${r.tickets} biglietti**` : ''}! Siete in **${r.count}**. Ripremi se vuoi uscire.` : '👋 Sei uscito dal giveaway.',
      });
    }
  },
};
