import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { sendLog } from '../lib/security.js';
import { fail, ok } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Elimina gli ultimi messaggi del canale')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('quanti').setDescription('Da 1 a 100').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption((o) => o.setName('utente').setDescription('Solo i messaggi di questo utente')),
  async execute(interaction) {
    const amount = interaction.options.getInteger('quanti', true);
    const user = interaction.options.getUser('utente');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    let messages = await interaction.channel.messages.fetch({ limit: 100 });
    messages = messages.filter((m) => !m.pinned); // i messaggi fissati restano
    if (user) messages = messages.filter((m) => m.author.id === user.id);
    const deleted = await interaction.channel.bulkDelete([...messages.values()].slice(0, amount), true).catch(() => null);
    if (!deleted) return fail(interaction, 'Non sono riuscito a eliminare i messaggi.');
    await sendLog(interaction.guild, {
      type: 'clear', mod: interaction.user, user: user ?? undefined,
      extra: [`${e.archivio} **${deleted.size}** messaggi eliminati in ${interaction.channel}`],
    });
    // Discord non elimina in blocco i messaggi più vecchi di 14 giorni.
    const note = deleted.size < Math.min(amount, messages.size) ? ' (quelli più vecchi di 14 giorni non si possono eliminare in blocco)' : '';
    return ok(interaction, `Eliminati **${deleted.size}** messaggi${note}.`);
  },
};
