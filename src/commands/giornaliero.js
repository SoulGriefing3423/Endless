import { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { claimDaily, getStars, levelMultiplier } from '../lib/economy.js';
import { getLevelRow } from '../lib/levels.js';
import { shopBoost } from '../lib/shop.js';
import { dailyCard } from '../lib/cards.js';
import { getSettings } from '../lib/settings.js';

// Il giornaliero: solo la scheda grande, come la guida.
const card = (img) => ({
  flags: MessageFlags.IsComponentsV2,
  components: [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://giornaliero.png'))],
  files: [new AttachmentBuilder(img, { name: 'giornaliero.png' })],
  allowedMentions: { parse: [] },
});
const pct = (k) => `+${Math.round((k - 1) * 100)}%`;

export default {
  data: new SlashCommandBuilder().setName('giornaliero').setDescription('Prendi le stelle di oggi (più giorni di fila = più stelle)'),
  async execute(interaction) {
    const level = (await getLevelRow(interaction.user.id)).level;
    const extra = shopBoost(interaction.member, 'daily');
    try {
      const r = await claimDaily(interaction.user.id, level, extra);
      await interaction.deferReply();
      const lm = levelMultiplier(level);
      const bonuses = [
        lm > 1 ? `Livello ${level >= 50 ? '×2' : pct(lm)}` : null,
        extra > 1 ? `Grado ${pct(extra)}` : null,
      ].filter(Boolean);
      await interaction.editReply(card(await dailyCard({ ...r, bonuses })));
    } catch (err) {
      if (!err.next) throw err;
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const img = await dailyCard({ done: true, streak: Number(err.streak), streakDays: getSettings('economy').streakDays, total: await getStars(interaction.user.id) });
      await interaction.editReply(card(img));
    }
  },
};
