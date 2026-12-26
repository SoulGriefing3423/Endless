// "Ci sono" sotto l'annuncio di un evento.
import { MessageFlags } from 'discord.js';
import { eventRow, toggleGoing } from '../lib/serverevents.js';

export default {
  prefix: 'evento',
  async execute(i, [, id]) {
    await i.deferUpdate();
    const r = await toggleGoing(Number(id), i.user.id);
    await i.editReply({ components: [eventRow(i.guild, r.event)] });
    return i.followUp({ flags: MessageFlags.Ephemeral, content: r.inside ? '🙋 Segnato! Ti taggo quando inizia. Ripremi se cambi idea.' : '👋 Tolto: non ti taggo.' });
  },
};
