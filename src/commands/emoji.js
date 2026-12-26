// /emoji: una tua emoji nel server, dopo l'ok dello staff (Endless Titanium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { dropPerk, submitPerk } from '../lib/perkrequests.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('emoji').setDescription('La tua emoji nel server (Endless Titanium)')
    .addSubcommand((s) => s.setName('proponi').setDescription('Manda l\'immagine: lo staff la guarda e poi la usano tutti')
      .addAttachmentOption((o) => o.setName('immagine').setDescription('PNG, JPG, WebP o GIF (meglio quadrata)').setRequired(true))
      .addStringOption((o) => o.setName('nome').setDescription('Come si chiama (lettere, numeri e _)').setRequired(true).setMaxLength(32)))
    .addSubcommand((s) => s.setName('togli').setDescription('Togli la tua emoji dal server')),
  async execute(interaction) {
    const gate = tierGate(interaction.member, 'titanium', isTester(interaction.member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (interaction.options.getSubcommand() === 'togli') {
      return await dropPerk(interaction.guild, interaction.user.id, 'emoji') ? ok(interaction, 'Emoji tolta dal server.') : fail(interaction, 'Non hai un\'emoji nel server.');
    }
    const row = await submitPerk(interaction.member, 'emoji', interaction.options.getAttachment('immagine', true), interaction.options.getString('nome', true));
    return ok(interaction, `Proposta mandata: \`:${row.name}:\`. Appena lo staff risponde te lo scrivo in privato.\n-# Ne puoi avere una alla volta: quella nuova prende il posto di quella vecchia.`);
  },
};
