import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { levelFromXp, rankOf, topLevels } from '../lib/levels.js';
import { fmt, starsRank, topStars } from '../lib/economy.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';
import { myWeek, PLACES, standings } from '../lib/weekly.js';
import { loadFile } from '../lib/db.js';

const MEDALS = ['🥇', '🥈', '🥉'];
const pos = (i) => MEDALS[i] ?? `**${i + 1}.**`;

export default {
  data: new SlashCommandBuilder().setName('classifica').setDescription('I primi 10 del server')
    .addStringOption((o) => o.setName('tipo').setDescription('Cosa vuoi vedere').addChoices(
      { name: 'Livelli', value: 'livelli' }, { name: 'Stelle', value: 'stelle' }, { name: 'Settimana (in corso)', value: 'settimana' })),
  async execute(interaction) {
    const type = interaction.options.getString('tipo') ?? 'livelli';
    if (type === 'settimana') return interaction.reply({ ...(await weekBoard(interaction)), allowedMentions: { parse: [] } });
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

// La classifica settimanale in corso, quella che esce domenica.
export async function weekBoard(interaction, { ephemeral = false } = {}) {
  const top = await standings(interaction.guild, 10);
  const meta = JSON.parse((await loadFile('meta/classifica'))?.toString() ?? 'null');
  const lines = [`### ${e.trofeo} Classifica della settimana`, meta?.lastAt ? `-# Dal ${new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long' }).format(meta.lastAt)} a oggi` : '', ''];
  if (!top.length) lines.push('Ancora nessuno questa settimana: inizia a chattare!');
  top.forEach((t, i) => lines.push(`${pos(i)} ${t.member} · **${fmt(t.xp)}** XP`));
  const me = await myWeek(interaction.guild, interaction.user.id);
  lines.push('', me.position ? `-# Tu sei **#${me.position}** con ${fmt(me.xp)} XP${me.position > 3 ? ` · ti mancano **${fmt(me.third - me.xp + 1)}** XP per il podio` : ''}` : '-# Tu non hai ancora XP questa settimana');
  lines.push(`-# Premi: ${PLACES.map((p) => p.medal).join(' ')} ruolo per una settimana, stelle e XP in più · esce domenica alle 12:00`);
  return { embeds: [tag(new EmbedBuilder(), 'livelli').setColor(0x7c4dff).setDescription(lines.filter((l, i) => l || i !== 1).join('\n'))], ...(ephemeral ? { flags: 64 } : {}) };
}
