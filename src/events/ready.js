import { Events } from 'discord.js';
import { registerCommands } from '../lib/registerCommands.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Online come ${client.user.tag}`);
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
  },
};
