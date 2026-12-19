// /playnext: la tua canzone va in cima alla coda (Endless Plus+).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Oops, play } from '../lib/music.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';
import { musicClock } from '../lib/cards.js';

export default {
  data: new SlashCommandBuilder().setName('playnext').setDescription('Metti una canzone in cima alla coda (Endless Plus+)')
    .addStringOption((o) => o.setName('canzone').setDescription('Nome della canzone o link di YouTube').setRequired(true).setMaxLength(300)),
  async execute(interaction) {
    const gate = tierGate(interaction.member, 'plus', isTester(interaction.member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const r = await play(interaction.member, interaction.options.getString('canzone'), interaction.channel, { front: true });
      if (r.added > 1) return ok(interaction, `Ho messo in cima alla coda **${r.added} canzoni**.`);
      return ok(interaction, `${r.now ? 'Ora suona' : 'È la prossima'}: **${r.first.title}** · ${musicClock(r.first.duration)}`);
    } catch (err) {
      if (!(err instanceof Oops)) console.error('/playnext:', err.message);
      return fail(interaction, err instanceof Oops ? err.message + (err.detail && isTester(interaction.member) ? `\n-# Dettaglio tecnico (lo vedi solo tu): \`${err.detail.replace(/`/g, "'")}\`` : '') : 'Qualcosa è andato storto, riprova.');
    }
  },
};
