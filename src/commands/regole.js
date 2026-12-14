import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { rulesMenu } from '../lib/rulebook.js';
import { CATEGORIES } from '../lib/rules.js';

export default {
  data: new SlashCommandBuilder()
    .setName('regole')
    .setDescription('Il regolamento di Endless con le sanzioni')
    .addIntegerOption((o) => o.setName('categoria').setDescription('Quale parte del regolamento')
      .addChoices(...CATEGORIES.map((c, i) => ({ name: `${i + 1} · ${c.name}`, value: i })))),
  async execute(interaction) {
    const cat = interaction.options.getInteger('categoria');
    return interaction.reply({ ...rulesMenu(cat), flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  },
};
