import { SlashCommandBuilder } from 'discord.js';
import { MessageFlags } from 'discord.js';
import { checkChannel, createDuel, readBet, who } from '../lib/games.js';
import { addGuest, isGameThread, tableThread, threadRow } from '../lib/gamethreads.js';
import { getSettings } from '../lib/settings.js';
import { e } from '../lib/theme.js';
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
      const bet = raw ? await readBet(raw, interaction.user.id) : 0;
      if (target.bot) return fail(interaction, 'I bot non giocano: sfida una persona.');
      if (target.id === interaction.user.id) return fail(interaction, 'Non puoi sfidare te stesso/a.');
      const member = await interaction.guild?.members?.fetch(target.id).catch(() => null) ?? interaction.options.getMember('utente');
      if (!member) return fail(interaction, 'Questa persona non è nel server.');
      const game = interaction.options.getString('gioco');
      const challenger = who(interaction.user, interaction.member), rival = { ...who(target, member), bot: false };

      // Dal canale dei giochi: thread della sfida, ci entra anche l'avversario.
      if (interaction.channelId === getSettings('games').channel) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const thread = await tableThread(interaction.guild, interaction.user, interaction.member, 'duel');
        await addGuest(thread, member);
        const { duel, payload } = await createDuel(challenger, rival, game, bet);
        duel.message = await thread.send(payload);
        return interaction.editReply({ content: `${e.spunta} Sfida lanciata qui: ${thread}` });
      }
      // Già nel proprio thread delle sfide: l'avversario entra qui.
      const row = isGameThread(interaction.channel) ? await threadRow(interaction.channelId) : null;
      if (row?.kind === 'duel' && row.owner_id === interaction.user.id) await addGuest(interaction.channel, member);
      await interaction.deferReply();
      const { duel, payload } = await createDuel(challenger, rival, game, bet);
      duel.message = await interaction.editReply(payload);
    } catch (err) {
      if (err.userMessage) return fail(interaction, err.userMessage);
      throw err;
    }
  },
};
