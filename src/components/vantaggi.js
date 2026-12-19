import { AttachmentBuilder, MessageFlags } from 'discord.js';
import { boostCard, freeCard, levelsCard } from '../lib/freeperks.js';

// Pulsanti della guida ai perks: i vantaggi in un'immagine, solo per chi preme.
const CARDS = { boost: boostCard, livelli: levelsCard, gratis: freeCard };

export default {
  prefix: 'vantaggi',
  async execute(i, [action]) {
    const card = CARDS[action];
    if (!card) return null;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    return i.editReply({ files: [new AttachmentBuilder(await card(i.guild, i.member), { name: `vantaggi-${action}.png` })] });
  },
};
