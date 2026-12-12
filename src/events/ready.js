import { Events } from 'discord.js';
import { registerCommands } from '../lib/registerCommands.js';
import { setupJail, startJailTimer } from '../lib/jail.js';
import { cacheInvites, captureTemplate } from '../lib/welcome.js';
import { getSettings } from '../lib/settings.js';
import { config } from '../config.js';
import { startDashboard } from '../dashboard/server.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Online come ${client.user.tag}`);
    startJailTimer(client);
    startDashboard(client);
    const guild = client.guilds.cache.get(config.guildId);
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
    if (!guild) return;
    await cacheInvites(guild).catch(() => {});

    // Benvenuto: se non l'abbiamo ancora, copiamo quello che esiste già.
    if (!getSettings('welcome').template) {
      const t = await captureTemplate(guild).catch((err) => console.error('Copia benvenuto:', err.message));
      console.log(t ? `👋 Benvenuto copiato dal messaggio di ${t.source.author}` : '⚠️ Benvenuto esistente non trovato: usa /benvenuto copia');
    }

    // Prigione: pannello nel canale e permessi sistemati (tocca solo ciò che manca).
    await setupJail(guild)
      .then((r) => console.log(`🔨 Prigione pronta in #${r.channel.name} (${r.changed} canali sistemati)`))
      .catch((err) => console.error('Prigione:', err.message));
  },
};
