import { REST, Routes } from 'discord.js';
import { config } from './config.js';
import { loadModules } from './lib/loader.js';

// Registra gli slash command solo nel tuo server: compaiono subito.
const commands = (await loadModules('commands')).map((c) => c.data.toJSON());
const rest = new REST().setToken(config.token);

await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
console.log(`✅ Registrati ${commands.length} comandi: ${commands.map((c) => '/' + c.name).join(', ')}`);
