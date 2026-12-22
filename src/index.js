import { Client, Collection, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './config.js';
import { loadModules } from './lib/loader.js';
import { startDashboard } from './dashboard/server.js';
import { loadSettings } from './lib/settings.js';
import { installBanners } from './lib/banners.js';

installBanners();

await loadSettings();

// Gli stati dei membri (per il vantaggio gratis) si leggono solo se nel
// Developer Portal è acceso "Presence Intent": chiederli senza permesso
// impedirebbe il login, quindi prima si controlla.
async function presenceAllowed() {
  try {
    const res = await fetch('https://discord.com/api/v10/applications/@me', { headers: { Authorization: `Bot ${config.token}` }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return false;
    const { flags = 0 } = await res.json();
    return Boolean(flags & ((1 << 12) | (1 << 13))); // GATEWAY_PRESENCE o GATEWAY_PRESENCE_LIMITED
  } catch {
    return false;
  }
}
const presences = await presenceAllowed();

const client = new Client({
  intents: [
    ...(presences ? [GatewayIntentBits.GuildPresences] : []),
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

client.presencesEnabled = presences;
console.log(presences ? '🟢 Stati dei membri: leggibili' : '⚪ Stati dei membri: non leggibili (Presence Intent spento nel Developer Portal)');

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
// Un errore imprevisto finisce nei log invece di spegnere il bot.
process.on('uncaughtException', (err) => console.error('Errore imprevisto:', err));

// La dashboard parte subito: l'hosting vede il servizio attivo anche durante il login.
startDashboard(client);

// Senza login il bot non serve a niente: meglio fermarsi e farsi riavviare.
await client.login(config.token).catch((err) => { console.error('Login non riuscito:', err.message); process.exit(1); });
