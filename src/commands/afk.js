// /afk: sei via? Chi ti menziona lo sa. Quando torni a scrivere si toglie da solo (Endless Plus+).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { afkOf, clearAfk, setAfk } from '../lib/perks.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('afk').setDescription('Segnati come AFK: chi ti menziona saprà che sei via (Endless Plus+)')
    .addStringOption((o) => o.setName('motivo').setDescription('Perché sei via (facoltativo)').setMaxLength(100)),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'plus', isTester(member));
    if (gate) return fail(interaction, gate);
    if (afkOf(member.id) && !interaction.options.getString('motivo')) {
      await clearAfk(member.id);
      return ok(interaction, 'Non sei più AFK.');
    }
    const text = interaction.options.getString('motivo')?.replace(/\s+/g, ' ').replace(/@(everyone|here)|<[@#&!]+\d+>/g, '').trim() || null;
    await setAfk(member.id, text);
    return interaction.reply({
      flags: MessageFlags.Ephemeral,
      content: `💤 Sei AFK${text ? `: ${text}` : ''}.\n-# Chi ti menziona lo saprà. Quando torni a scrivere lo tolgo da solo (oppure usa di nuovo /afk).`,
    });
  },
};
