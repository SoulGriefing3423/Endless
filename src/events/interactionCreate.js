import { Events, MessageFlags } from 'discord.js';

// Smista comandi slash, pulsanti e moduli.
// I pulsanti/moduli usano customId del tipo "prefisso:azione:parametri".
export default {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    // Suggerimenti mentre si scrive un'opzione (es. la regola in /sanziona).
    if (interaction.isAutocomplete()) {
      await client.commands.get(interaction.commandName)?.autocomplete?.(interaction).catch((err) => console.error('Autocompletamento:', err.message));
      return;
    }
    let handler;
    let args = [];
    let label;
    if (interaction.isChatInputCommand()) {
      handler = client.commands.get(interaction.commandName);
      label = `/${interaction.commandName}`;
    } else if (interaction.isButton() || interaction.isModalSubmit() || interaction.isAnySelectMenu()) {
      const [prefix, ...rest] = interaction.customId.split(':');
      handler = client.components.get(prefix);
      args = rest;
      label = interaction.customId;
    }
    if (!handler) return;

    try {
      if (interaction.isChatInputCommand()) await handler.execute(interaction, client);
      else await handler.execute(interaction, args, client);
    } catch (err) {
      console.error(`Errore in ${label}:`, err);
      const reply = { content: `❌ ${err.userMessage ?? 'Qualcosa è andato storto.'}`, flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) await interaction.followUp(reply).catch(() => {});
      else await interaction.reply(reply).catch(() => {});
    }
  },
};
