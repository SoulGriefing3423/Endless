// /domanda: lo staff lancia la domanda del giorno in general.
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { askQuestion } from '../lib/question.js';
import { isStaffMember } from '../lib/weekly.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('domanda').setDescription('Lancia la domanda del giorno in general (staff)')
    .addStringOption((o) => o.setName('testo').setDescription('La domanda (vuoto = ne scelgo una io)').setMinLength(5).setMaxLength(140))
    .addIntegerOption((o) => o.setName('stelle').setDescription('Stelle a chi risponde (0-200, di base 50)').setMinValue(0).setMaxValue(200)),
  async execute(interaction) {
    if (!isStaffMember(interaction.member)) return fail(interaction, 'La domanda del giorno la lancia lo staff.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await askQuestion(interaction.member, { text: interaction.options.getString('testo'), stars: interaction.options.getInteger('stelle') });
    return ok(interaction, `Domanda mandata in ${r.channel}: «${r.question}»\n-# Vale per 24 ore: chi risponde al messaggio riceve ${r.stars} stelle, una volta a testa.`);
  },
};
