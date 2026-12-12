import { Events } from 'discord.js';
import { registerCommands } from '../lib/registerCommands.js';
import { startJailTimer } from '../lib/jail.js';
import { cacheInvites } from '../lib/welcome.js';
import { config } from '../config.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Online come ${client.user.tag}`);
    startJailTimer(client);
    const guild = client.guilds.cache.get(config.guildId);
    if (guild) await cacheInvites(guild).catch(() => {});
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
  },
};
