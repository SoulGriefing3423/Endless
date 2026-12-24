// /avviso: scrive in privato a chi ha premuto "Avvisami in privato" (solo il proprietario).
import { ActionRowBuilder, ModalBuilder, PermissionFlagsBits, SlashCommandBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { nextAlertAt } from '../lib/alerts.js';
import { isTrusted } from '../lib/ownerOnly.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('avviso').setDescription('Scrivi in privato a chi ha acceso "Avvisami in privato"')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    if (!isTrusted(interaction)) return fail(interaction, 'Solo il proprietario del server può mandare avvisi in privato.');
    const next = await nextAlertAt();
    if (next) return fail(interaction, `Al massimo un avviso al giorno: il prossimo si può mandare <t:${Math.floor(next / 1000)}:R>.`);
    return interaction.showModal(new ModalBuilder().setCustomId('alert:form').setTitle('Avviso in privato').addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('testo').setLabel('Cosa vuoi dire?')
        .setPlaceholder('Es. Stasera alle 21 serata giochi in vocale, vi aspettiamo!').setStyle(TextInputStyle.Paragraph).setMinLength(5).setMaxLength(1500))));
  },
};
