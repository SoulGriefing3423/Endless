// Profilo del bot: foto = icona del server, descrizione ("Info") carina.
// Si applica una volta sola (e di nuovo solo se cambia l'icona del server
// o il testo qui sotto): Discord limita i cambi di foto.
import { loadFile, saveFile } from './db.js';
import { dashboardUrl } from '../dashboard/server.js';

const description = () => [
  '🌙 Il bot ufficiale di **Endless**, fatto su misura per il server.',
  '',
  '🛡️ Protegge da raid, nuke e spam',
  '👋 Dà il benvenuto ai nuovi membri',
  '🔨 Gestisce la prigione e gli appelli',
  '✨ E presto economia, minigame, shop e ticket',
  '',
  `🌐 Dashboard: ${dashboardUrl()}`,
  '',
  'Fatto con amore per la community 🤍',
].join('\n');

export async function syncProfile(client, guild) {
  const text = description();
  const want = JSON.stringify({ icon: guild.icon, text });
  if ((await loadFile('meta/profile'))?.toString() === want) return;

  if (guild.icon) {
    await client.user.setAvatar(guild.iconURL({ extension: 'png', size: 1024 }))
      .then(() => console.log('🖼️ Foto del bot = icona del server'))
      .catch((err) => console.error('Foto del bot:', err.message));
  }
  await client.application.edit({ description: text })
    .then(() => console.log('📝 Descrizione del bot aggiornata'))
    .catch((err) => console.error('Descrizione del bot:', err.message));
  await saveFile('meta/profile', Buffer.from(want));
}
