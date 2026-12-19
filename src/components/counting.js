import { AttachmentBuilder, MessageFlags } from 'discord.js';
import { boardCard, statsCard } from '../lib/counting.js';

// Pulsanti del pannello counting: statistiche e classifica, solo per chi preme.
export default {
  prefix: 'counting',
  async execute(i, [action]) {
    if (action !== 'me' && action !== 'top') return null;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const png = action === 'me' ? await statsCard(i.member) : await boardCard(i.guild);
    return i.editReply({ files: [new AttachmentBuilder(png, { name: `counting-${action}.png` })] });
  },
};
