import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { levelFromXp, rankOf, topLevels } from '../lib/levels.js';
import { fmt, starsRank, topStars } from '../lib/economy.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

const MEDALS = ['🥇', '🥈', '🥉'];
const pos = (i) => MEDALS[i] ?? `**${i + 1}.**`;

export default {
  data: new SlashCommandBuilder().setName('classifica').setDescription('I primi 10 del server')
    .addStringOption((o) => o.setName('tipo').setDescription('Cosa vuoi vedere').addChoices(
      { name: 'Livelli', value: 'livelli' }, { name: 'Stelle', value: 'stelle' })),
  async execute(interaction) {
    const type = interaction.options.getString('tipo') ?? 'livelli';
    const stars = type === 'stelle';
    const rows = stars ? await topStars() : await topLevels();
    const lines = [`### ${stars ? e.moneta : e.classifica} Classifica ${stars ? 'stelle' : 'livelli'}`, ''];
    if (!rows.length) lines.push('Ancora nessuno in classifica: inizia a chattare!');
    rows.forEach((r, i) => lines.push(stars
      ? `${pos(i)} <@${r.user_id}> · **${fmt(r.stars)}** stelle`
      : `${pos(i)} <@${r.user_id}> · livello **${levelFromXp(Number(r.xp)).level}** · ${fmt(r.xp)} XP`));
    const mine = stars ? await starsRank(interaction.user.id) : await rankOf(interaction.user.id);
    lines.push('', `-# Tu sei **#${mine}**`);
    await interaction.reply({ embeds: [tag(new EmbedBuilder(), stars ? 'stelle' : 'livelli').setColor(stars ? 0xffdc73 : 0xffb547).setDescription(lines.join('\n'))], allowedMentions: { parse: [] } });
  },
};
