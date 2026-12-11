import { config } from '../config.js';

// Registra gli slash command nel server. Il bot lo fa da solo all'avvio e
// quando viene invitato: dopo ogni aggiornamento i comandi nuovi compaiono subito.
export async function registerCommands(client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) {
    console.log('ℹ️ Il bot non è ancora nel server: invitalo con il link di "npm run invite".');
    return;
  }
  const body = client.commands.map((c) => c.data.toJSON());
  await guild.commands.set(body);
  console.log(`✅ Comandi registrati in "${guild.name}": ${body.map((c) => '/' + c.name).join(', ')}`);
}
