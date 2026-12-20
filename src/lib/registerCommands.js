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
  await removeGhostCommands(client).catch((err) => console.error('Comandi vecchi:', err.message));
}

// Comandi rimasti registrati a nome del bot da prima (es. /stats): Discord li
// mostra ma nessuno risponde ("L'applicazione non ha risposto"). Si tolgono.
// Il comando "Avvia" delle attività (tipo 4) Discord non lo fa togliere: resta.
export const ghostLog = { at: null, removed: [], kept: [] };
export async function removeGhostCommands(client) {
  const global = await client.application.commands.fetch();
  ghostLog.at = Date.now(); ghostLog.removed = []; ghostLog.kept = [];
  for (const cmd of global.values()) {
    if (cmd.type === 4) { ghostLog.kept.push(cmd.name); continue; }
    // i nostri comandi stanno nel server: anche uno globale con lo stesso nome è un doppione
    await cmd.delete().then(() => ghostLog.removed.push(cmd.name), (err) => ghostLog.kept.push(`${cmd.name} (${err.message})`));
  }
  if (ghostLog.removed.length) console.log(`🧹 Comandi vecchi tolti: ${ghostLog.removed.map((n) => '/' + n).join(', ')}`);
  return ghostLog;
}
