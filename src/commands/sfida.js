import { SlashCommandBuilder } from 'discord.js';
import { checkChannel, createDuel, parseBet, who } from '../lib/games.js';
import { getStars } from '../lib/economy.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('sfida').setDescription('Sfida qualcuno a sasso carta forbici o a tris')
    .addUserOption((o) => o.setName('utente').setDescription('Chi sfidi').setRequired(true))
    .addStringOption((o) => o.setName('gioco').setDescription('A cosa giocate').setRequired(true)
      .addChoices({ name: 'Sasso, carta, forbici', value: 'rps' }, { name: 'Tris', value: 'tris' }))
    .addStringOption((o) => o.setName('puntata').setDescription('Stelle a testa (vuoto = amichevole)').setMaxLength(12)),
  async execute(interaction) {
    try {
      await checkChannel(interaction);
      const target = interaction.options.getUser('utente');
      const raw = interaction.options.getString('puntata');
      const bet = raw ? parseBet(raw, await getStars(interaction.user.id)) : 0;
      const member = interaction.options.getMember('utente');
      const { duel, payload } = await createDuel(who(interaction.user, interaction.member), { ...who(target, member), bot: target.bot }, interaction.options.getString('gioco'), bet);
      await interaction.deferReply();
      duel.message = await interaction.editReply(payload);
    } catch (err) {
      if (err.userMessage) return fail(interaction, err.userMessage);
      throw err;
    }
  },
};
