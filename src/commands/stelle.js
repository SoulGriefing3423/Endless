import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { fmt, romeDay, starsRank, wallet } from '../lib/economy.js';
import { getSettings } from '../lib/settings.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('stelle').setDescription('Quante stelle hai (o ha un altro)')
    .addUserOption((o) => o.setName('utente').setDescription('Di chi vuoi vedere le stelle')),
  async execute(interaction) {
    const user = interaction.options.getUser('utente') ?? interaction.user;
    await interaction.deferReply();
    const w = await wallet(user.id);
    const days = getSettings('economy').streakDays;
    const claimed = w.daily_day === romeDay();
    const streak = Math.min(w.streak, days);
    const dots = Array.from({ length: days }, (_, i) => (i < streak ? '🟡' : '⚫')).join('');
    const lines = [
      `### ${e.moneta} ${fmt(w.stars)} stelle`,
      `${user} · **#${await starsRank(user.id)}** nel server`,
      '',
      `${e.fiamma} Serie: **${w.streak}** ${w.streak === 1 ? 'giorno' : 'giorni'} di fila`,
      dots,
      claimed ? `-# Giornaliero già preso oggi` : `-# Il giornaliero di oggi è ancora da prendere: /giornaliero`,
    ];
    await interaction.editReply({ embeds: [tag(new EmbedBuilder(), 'stelle').setColor(0xffdc73).setThumbnail(user.displayAvatarURL({ size: 256 })).setDescription(lines.join('\n'))] });
  },
};
