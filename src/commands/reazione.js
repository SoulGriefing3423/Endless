// /reazione: la tua emoji sul messaggio quando qualcuno ti tagga (da Endless Plus+ in su).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { checkEmoji, reactionOf, setReaction } from '../lib/perks.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('reazione').setDescription('La tua emoji quando qualcuno ti tagga (Endless Plus+)')
    .addStringOption((o) => o.setName('emoji').setDescription('L\'emoji (vuoto = la togli)').setMaxLength(60)),
  async execute(interaction) {
    const gate = tierGate(interaction.member, 'plus', isTester(interaction.member));
    if (gate) return fail(interaction, gate);
    const text = interaction.options.getString('emoji');
    const r = text ? checkEmoji(text, interaction.guild) : { emoji: null };
    if (r.error) return fail(interaction, r.error);
    if (!r.emoji && !reactionOf(interaction.user.id)) return fail(interaction, 'Non hai ancora un\'emoji: scegline una con `/reazione emoji:🔥`.');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await setReaction(interaction.user.id, r.emoji);
    return ok(interaction, r.emoji ? `Da ora, quando qualcuno ti tagga, metto ${r.emoji} sul messaggio.` : 'Emoji tolta: non metto più niente quando ti taggano.');
  },
};
