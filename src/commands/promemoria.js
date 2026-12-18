// /promemoria: il bot ti scrive quando vuoi (Endless Plus+).
import { ActionRowBuilder, MessageFlags, SlashCommandBuilder, StringSelectMenuBuilder } from 'discord.js';
import { MAX_REMINDERS, addReminder, parseDuration, remindersOf } from '../lib/perks.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';

const MAX = 60 * 86400; // 60 giorni
export default {
  data: new SlashCommandBuilder().setName('promemoria').setDescription('Il bot ti ricorda qualcosa quando vuoi (Endless Plus+)')
    .addSubcommand((s) => s.setName('nuovo').setDescription('Crea un promemoria')
      .addStringOption((o) => o.setName('tra').setDescription('Tra quanto: 10m, 2h, 1g, 1h30m, 3 giorni…').setRequired(true).setMaxLength(40))
      .addStringOption((o) => o.setName('testo').setDescription('Cosa ricordarti').setRequired(true).setMaxLength(500)))
    .addSubcommand((s) => s.setName('lista').setDescription('I tuoi promemoria (e cancellali)')),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'plus', isTester(member));
    if (gate) return fail(interaction, gate);
    const mine = await remindersOf(member.id);
    if (interaction.options.getSubcommand() === 'lista') {
      if (!mine.length) return interaction.reply({ flags: MessageFlags.Ephemeral, content: '⏰ Non hai promemoria. Creane uno con `/promemoria nuovo`.' });
      const lines = mine.map((r, i) => `**${i + 1}.** <t:${Math.floor(Number(r.due_at) / 1000)}:R> · ${r.text.slice(0, 80)}`);
      const menu = new StringSelectMenuBuilder().setCustomId('perk:remdel').setPlaceholder('Scegli quelli da cancellare').setMinValues(1).setMaxValues(mine.length)
        .addOptions(mine.map((r, i) => ({ label: `${i + 1}. ${r.text}`.slice(0, 100), value: String(r.id) })));
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: `⏰ **I tuoi promemoria**\n${lines.join('\n')}`, components: [new ActionRowBuilder().addComponents(menu)], allowedMentions: { parse: [] } });
    }
    const seconds = parseDuration(interaction.options.getString('tra'));
    if (!seconds || seconds < 60) return fail(interaction, 'Non ho capito tra quanto. Scrivi ad esempio `10m`, `2h`, `1g` o `1h30m` (almeno 1 minuto).');
    if (seconds > MAX) return fail(interaction, 'Al massimo tra 60 giorni.');
    if (mine.length >= MAX_REMINDERS) return fail(interaction, `Hai già ${MAX_REMINDERS} promemoria: cancellane qualcuno con \`/promemoria lista\`.`);
    const text = interaction.options.getString('testo').replace(/@(everyone|here)/g, '@\u200b$1');
    const due = await addReminder(member.id, interaction.channelId, text, seconds);
    return interaction.reply({ flags: MessageFlags.Ephemeral, content: `⏰ Te lo ricordo <t:${Math.floor(due / 1000)}:R> (<t:${Math.floor(due / 1000)}:f>), in privato.\n-# Se hai i messaggi privati chiusi ti menziono qui.`, allowedMentions: { parse: [] } });
  },
};
