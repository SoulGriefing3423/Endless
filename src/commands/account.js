import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { accountPayload } from '../lib/account.js';
import { e } from '../lib/theme.js';

// La scheda dell'account: la tua (solo per te) o quella di un altro (in chat).
export default {
  data: new SlashCommandBuilder().setName('account').setDescription('La scheda con livello, stelle, streak e statistiche')
    .addUserOption((o) => o.setName('utente').setDescription('Di chi vuoi vedere la scheda (di base la tua)')),
  async execute(interaction) {
    const user = interaction.options.getUser('utente') ?? interaction.user;
    const member = interaction.options.getMember('utente') ?? (user.id === interaction.user.id ? interaction.member : null);
    if (!member) return interaction.reply({ content: `${e.attenzione} ${user} non è nel server.`, flags: MessageFlags.Ephemeral });
    if (member.user.bot) return interaction.reply({ content: `${e.attenzione} I bot non hanno una scheda.`, flags: MessageFlags.Ephemeral });
    const own = user.id === interaction.user.id;
    await interaction.deferReply(own ? { flags: MessageFlags.Ephemeral } : {});
    const payload = await accountPayload(member, { own });
    await interaction.editReply({ ...payload, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
  },
};
