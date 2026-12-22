// /colore: i 3 colori esclusivi (da Endless Premium in su).
import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { DEFAULTS } from '../lib/settings.js';
import { setExclusiveColor, tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('colore').setDescription('Scegli un colore esclusivo per il tuo nome (Endless Premium)')
    .addStringOption((o) => o.setName('colore').setDescription('Il colore').setRequired(true)
      .addChoices(...DEFAULTS.shop.colors.map((c) => ({ name: c.name.replace(/^\S+\s/, ''), value: c.key })), { name: 'Nessuno (lo togli)', value: 'nessuno' })),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'premium', isTester(member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await setExclusiveColor(member, interaction.options.getString('colore'));
    if (r.error) return fail(interaction, r.error);
    return interaction.editReply({
      embeds: [new EmbedBuilder().setColor(r.pick ? Number.parseInt(r.pick.color.slice(1), 16) : 0x2b2d31)
        .setDescription(r.pick ? `${e.verificato} Ora il tuo nome è **${r.pick.name.replace(/^\S+\s/, '')}**.\n-# Sta sopra ai colori del canale colori.` : `${e.verificato} Colore esclusivo tolto.`)],
    });
  },
};
