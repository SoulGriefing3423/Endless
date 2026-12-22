import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { fmt, getStars, pay } from '../lib/economy.js';
import { fail } from '../lib/commandUtils.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('paga').setDescription('Regala stelle a qualcuno')
    .addUserOption((o) => o.setName('utente').setDescription('A chi').setRequired(true))
    .addIntegerOption((o) => o.setName('stelle').setDescription('Quante').setRequired(true).setMinValue(1)),
  async execute(interaction) {
    const to = interaction.options.getUser('utente');
    const amount = interaction.options.getInteger('stelle');
    if (to.bot) return fail(interaction, 'I bot non usano le stelle.');
    try {
      const { left } = await pay(interaction.user.id, to.id, amount);
      const message = { content: `${to}`, embeds: [tag(new EmbedBuilder(), 'stelle').setColor(0xffdc73).setDescription([
        `${e.regalo} ${interaction.user} ha regalato **${fmt(amount)}** stelle a ${to}`,
        `-# Ti restano ${fmt(await getStars(interaction.user.id))} stelle · oggi puoi regalarne ancora ${fmt(left)}`,
      ].join('\n'))], allowedMentions: { users: [to.id] } };
      // le stelle sono già passate: se la risposta è scaduta si scrive nel canale
      await interaction.reply(message).catch(() => interaction.channel?.send(message));
    } catch (err) {
      if (err.userMessage) return fail(interaction, err.userMessage);
      throw err;
    }
  },
};
