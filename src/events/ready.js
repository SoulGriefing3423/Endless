import { Events } from 'discord.js';

export default {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    console.log(`✅ Online come ${client.user.tag} in ${client.guilds.cache.size} server`);
  },
};
