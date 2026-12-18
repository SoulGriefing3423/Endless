// /salta: passa alla prossima canzone.
import { SlashCommandBuilder } from 'discord.js';
import { controlError, protectedBy, sessionOf, skip } from '../lib/music.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('salta').setDescription('Salta la canzone che sta suonando'),
  async execute(interaction) {
    const s = sessionOf(interaction.guildId);
    const err = controlError(interaction.member, s) ?? (s.current ? protectedBy(interaction.member, s) : 'Non sta suonando niente.');
    if (err) return fail(interaction, err);
    const title = s.current.title;
    skip(s);
    return ok(interaction, `Saltata: **${title}**.`);
  },
};
