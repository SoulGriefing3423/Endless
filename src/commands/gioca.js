import { SlashCommandBuilder } from 'discord.js';
import { checkChannel, parseBet } from '../lib/games.js';
import { getStars } from '../lib/economy.js';
import { fail } from '../lib/commandUtils.js';
import { runGame } from '../components/game.js';

const bet = (s) => s.addStringOption((o) => o.setName('puntata').setDescription('Quante stelle: un numero, «metà» o «tutto»').setRequired(true).setMaxLength(12));

export default {
  data: new SlashCommandBuilder().setName('gioca').setDescription('Gioca le tue stelle')
    .addSubcommand((s) => bet(s.setName('moneta').setDescription('Testa o croce: se indovini raddoppi'))
      .addStringOption((o) => o.setName('scelta').setDescription('Testa o croce').setRequired(true)
        .addChoices({ name: 'Testa', value: 'testa' }, { name: 'Croce', value: 'croce' })))
    .addSubcommand((s) => bet(s.setName('dadi').setDescription('Due dadi a testa contro il banco')))
    .addSubcommand((s) => bet(s.setName('slot').setDescription('Tre uguali sulla riga: fino a 100 volte la puntata')))
    .addSubcommand((s) => bet(s.setName('blackjack').setDescription('Arriva più vicino a 21 del banco'))),
  async execute(interaction) {
    try {
      await checkChannel(interaction);
      const game = interaction.options.getSubcommand();
      const amount = parseBet(interaction.options.getString('puntata'), await getStars(interaction.user.id));
      await interaction.deferReply();
      const { payload, table } = await runGame(interaction, game, amount, interaction.options.getString('scelta'));
      const msg = await interaction.editReply(payload);
      if (table) table.message = msg;
    } catch (err) {
      if (err.userMessage) return fail(interaction, err.userMessage);
      throw err;
    }
  },
};
