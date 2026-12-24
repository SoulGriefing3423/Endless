// Pulsanti del regalo di Natale.
import { MessageFlags } from 'discord.js';
import { approveGift, cancelGift, drawPrize, openedPayload, openGift } from '../lib/gift.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  prefix: 'gift',
  async execute(i, [action]) {
    if (action === 'open') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      return i.editReply(await openedPayload(i.guild, await openGift(i.member)));
    }
    // Da qui in giù: i pulsanti dell'anteprima, solo per l'owner.
    if (!isTester(i.member)) return fail(i, 'Questo pulsante è solo per il proprietario del server.');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (action === 'try') return i.editReply(await openedPayload(i.guild, { stars: drawPrize().stars, test: true }));
    if (action === 'approve') {
      const at = Math.floor((await approveGift(i.guild, i.user.id)) / 1000);
      return ok(i, at * 1000 > Date.now()
        ? `Perfetto: il regalo esce da solo in news <t:${at}:F>, con @everyone. Se cambi idea premi **Annulla l'uscita**.`
        : 'Perfetto: il regalo sta uscendo adesso in news.');
    }
    if (action === 'cancel') {
      await cancelGift(i.guild);
      return ok(i, 'Uscita annullata: il regalo resta qui in anteprima.');
    }
    return fail(i, 'Azione sconosciuta.');
  },
};
