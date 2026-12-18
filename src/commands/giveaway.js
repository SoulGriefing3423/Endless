// /giveaway: metti in palio le tue stelle (Endless Titanium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { MAX_STARS, MIN_STARS, startGiveaway } from '../lib/giveaway.js';
import { parseDuration } from '../lib/perks.js';
import { fmt } from '../lib/economy.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('giveaway').setDescription('Metti in palio le tue stelle in questo canale (Endless Titanium)')
    .addIntegerOption((o) => o.setName('stelle').setDescription(`Quante stelle tue (da ${MIN_STARS})`).setRequired(true).setMinValue(MIN_STARS).setMaxValue(MAX_STARS))
    .addStringOption((o) => o.setName('durata').setDescription('Quanto dura: 30m, 2h, 1g… (da 5 minuti a 7 giorni)').setRequired(true).setMaxLength(30))
    .addIntegerOption((o) => o.setName('vincitori').setDescription('Quante persone vincono (1-10, si dividono le stelle)').setMinValue(1).setMaxValue(10)),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'titanium', isTester(member));
    if (gate) return fail(interaction, gate);
    const seconds = parseDuration(interaction.options.getString('durata'));
    if (!seconds) return fail(interaction, 'Non ho capito la durata. Scrivi ad esempio `30m`, `2h` o `1g`.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const stars = interaction.options.getInteger('stelle');
    const r = await startGiveaway(member, interaction.channel, { stars, winners: interaction.options.getInteger('vincitori') ?? 1, seconds });
    if (r.error) return fail(interaction, r.error);
    return interaction.editReply({ content: `🎉 Giveaway partito: **${fmt(stars)} stelle** tolte dal tuo saldo e messe in palio. ${r.message.url}` });
  },
};
