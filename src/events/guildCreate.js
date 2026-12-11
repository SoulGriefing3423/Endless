import { Events } from 'discord.js';
import { config } from '../config.js';
import { registerCommands } from '../lib/registerCommands.js';

// Appena il bot viene invitato nel server, registra subito i comandi.
export default {
  name: Events.GuildCreate,
  async execute(guild, client) {
    if (guild.id !== config.guildId) return;
    console.log(`🎉 Invitato in "${guild.name}"`);
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
  },
};
