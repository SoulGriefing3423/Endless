// /astronave: la tua nave (o quella di qualcun altro), con i pulsanti per giocare.
import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { isLive } from '../lib/ships.js';
import { checkPlace, checkPlayer, view } from '../lib/shipviews.js';

export default {
  // finché il gioco è in prova il comando lo vede solo chi è amministratore
  get data() {
    const c = new SlashCommandBuilder().setName('astronave').setDescription('La tua astronave: falla crescere con le stelle e raggiungi i pianeti')
      .addUserOption((o) => o.setName('utente').setDescription('Guarda la nave di qualcun altro'));
    return isLive() ? c : c.setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
  },
  async execute(interaction) {
    await checkPlace(interaction);
    const target = interaction.options.getMember('utente');
    const other = target && target.id !== interaction.user.id;
    if (interaction.options.getUser('utente') && !target) return interaction.reply({ content: '❌ Questa persona non è nel server.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await checkPlayer(interaction.member);
    return interaction.editReply(await view('nave', other ? target : interaction.member, { mine: !other }));
  },
};
