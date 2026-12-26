// /sfondo: la tua immagine dietro la scheda account, dopo l'ok dello staff (Endless Titanium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { dropPerk, submitPerk } from '../lib/perkrequests.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('sfondo').setDescription('La tua immagine dietro la scheda account (Endless Titanium)')
    .addSubcommand((s) => s.setName('carica').setDescription('Manda l\'immagine: lo staff la guarda e poi compare sulla scheda')
      .addAttachmentOption((o) => o.setName('immagine').setDescription('PNG, JPG o WebP (meglio in verticale)').setRequired(true)))
    .addSubcommand((s) => s.setName('togli').setDescription('Torna allo sfondo normale')),
  async execute(interaction) {
    const gate = tierGate(interaction.member, 'titanium', isTester(interaction.member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (interaction.options.getSubcommand() === 'togli') {
      return await dropPerk(interaction.guild, interaction.user.id, 'sfondo') ? ok(interaction, 'Sfondo tolto: la scheda torna come prima.') : fail(interaction, 'Non hai uno sfondo tuo.');
    }
    await submitPerk(interaction.member, 'sfondo', interaction.options.getAttachment('immagine', true));
    return ok(interaction, 'Sfondo mandato allo staff. Appena risponde te lo scrivo in privato, poi lo vedi con `/account`.');
  },
};
