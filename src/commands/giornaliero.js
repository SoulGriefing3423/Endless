import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { claimDaily, fmt } from '../lib/economy.js';
import { getLevelRow } from '../lib/levels.js';
import { shopBoost } from '../lib/shop.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

const ts = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;

export default {
  data: new SlashCommandBuilder().setName('giornaliero').setDescription('Prendi le stelle di oggi (più giorni di fila = più stelle)'),
  async execute(interaction) {
    const level = (await getLevelRow(interaction.user.id)).level;
    try {
      const r = await claimDaily(interaction.user.id, level, shopBoost(interaction.member, 'daily'));
      const dots = Array.from({ length: r.streakDays }, (_, i) => (i < Math.min(r.streak, r.streakDays) ? '🟡' : '⚫')).join('');
      const lines = [
        `### ${e.moneta} +${fmt(r.amount)} stelle`,
        `${e.fiamma} Serie: **${r.streak}** ${r.streak === 1 ? 'giorno' : 'giorni'} di fila`,
        dots,
        r.maxed ? `-# Serie al massimo: il giornaliero vale il doppio finché non salti un giorno.` : `-# Torna ogni giorno: al ${r.streakDays}° di fila vale il doppio.`,
        '',
        `${e.portafoglio} Ora hai **${fmt(r.total)}** stelle · il prossimo ${ts(r.next)}`,
      ];
      await interaction.reply({ embeds: [tag(new EmbedBuilder(), 'stelle').setColor(0xffdc73).setDescription(lines.join('\n'))] });
    } catch (err) {
      if (!err.next) throw err;
      await interaction.reply({ embeds: [tag(new EmbedBuilder(), 'stelle').setColor(0x2b2d31)
        .setDescription(`${e.calendario} Il giornaliero di oggi l'hai già preso.\n${e.reply} Il prossimo ${ts(err.next)} · serie di **${err.streak}** giorni`)], flags: 64 });
    }
  },
};
