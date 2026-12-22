// /nick: cambia il tuo nickname (da Endless Plus+ in su).
import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('nick').setDescription('Cambia il tuo nickname nel server (Endless Plus+)')
    .addStringOption((o) => o.setName('nome').setDescription('Il nuovo nickname (vuoto = torni al tuo nome)').setMaxLength(32)),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'plus', isTester(member));
    if (gate) return fail(interaction, gate);
    const name = interaction.options.getString('nome')?.trim().replace(/\s+/g, ' ') || null;
    if (name && /@(everyone|here)|<[@#]/i.test(name)) return fail(interaction, 'Nel nickname non si possono mettere menzioni.');
    if (!member.manageable) return fail(interaction, 'Non posso cambiare il tuo nickname: il tuo ruolo è più in alto di quello del bot.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await member.setNickname(name, 'Shop: /nick');
    return interaction.editReply({
      embeds: [new EmbedBuilder().setColor(0x5a63e1).setDescription(name ? `${e.verificato} Ora ti chiami **${name}**.` : `${e.verificato} Nickname tolto: torni al tuo nome.`)],
    });
  },
};
