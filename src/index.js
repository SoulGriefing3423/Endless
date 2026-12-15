import { Client, Collection, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './config.js';
import { loadModules } from './lib/loader.js';
import { startDashboard } from './dashboard/server.js';
import { loadSettings } from './lib/settings.js';
import { installBanners } from './lib/banners.js';

installBanners();

await loadSettings();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildInvites,
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.Channel, Partials.GuildMember, Partials.User],
});

client.commands = new Collection();
for (const command of await loadModules('commands')) {
  client.commands.set(command.data.name, command);
}

client.components = new Collection();
for (const component of await loadModules('components')) {
  client.components.set(component.prefix, component);
}

for (const event of await loadModules('events')) {
  const handler = (...args) => event.execute(...args, client);
  if (event.once) client.once(event.name, handler);
  else client.on(event.name, handler);
}

process.on('unhandledRejection', (err) => console.error('Errore non gestito:', err));

// La dashboard parte subito: l'hosting vede il servizio attivo anche durante il login.
startDashboard(client);

await client.login(config.token);
