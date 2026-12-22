import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { getLevelRow, levelFromXp, nextReward, rankOf } from '../lib/levels.js';
import { fmt, getStars } from '../lib/economy.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';
import { themeOf } from '../lib/perks.js';
import { hasTier } from '../lib/shop.js';

// Barra di testo finché non arriva la scheda disegnata.
const bar = (part, total, size = 12) => {
  const full = Math.round((part / total) * size);
  return `${'▰'.repeat(full)}${'▱'.repeat(size - full)}`;
};

export default {
  data: new SlashCommandBuilder().setName('rank').setDescription('Il tuo livello (o quello di un altro)')
    .addUserOption((o) => o.setName('utente').setDescription('Di chi vuoi vedere il livello')),
  async execute(interaction) {
    const user = interaction.options.getUser('utente') ?? interaction.user;
    await interaction.deferReply();
    const row = await getLevelRow(user.id);
    const { level, into, need } = levelFromXp(Number(row.xp));
    const next = nextReward(interaction.guild, level);
    const lines = [
      `### ${e.classifica} Livello ${level}`,
      `${user} · **#${await rankOf(user.id)}** nel server`,
      '',
      `${bar(into, need)} **${Math.floor((into / need) * 100)}%**`,
      `-# ${fmt(into)} / ${fmt(need)} XP per il livello ${level + 1} · ${fmt(row.xp)} XP in tutto`,
      '',
      `${e.moneta} **${fmt(await getStars(user.id))}** stelle`,
      `${e.microfono} **${fmt(row.voice_min)}** minuti in vocale`,
    ];
    if (next) lines.push(`${e.regalo} Prossimo premio: **${next.role.name}** al livello ${next.level}`);
    const member = interaction.guild.members.cache.get(user.id);
    const theme = member && hasTier(member, 'premium') ? await themeOf(user.id) : null; // il tema (Endless Premium)
    await interaction.editReply({ embeds: [tag(new EmbedBuilder(), 'livelli').setColor(theme ? Number.parseInt(theme.colors[0].slice(1), 16) : 0xffb547).setThumbnail(user.displayAvatarURL({ size: 256 })).setDescription(lines.join('\n'))] });
  },
};
