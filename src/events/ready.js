import { Events } from 'discord.js';
import { registerCommands } from '../lib/registerCommands.js';
import { setupJail, startJailTimer } from '../lib/jail.js';
import { cacheInvites, captureTemplate, welcomeChannel } from '../lib/welcome.js';
import { getSettings } from '../lib/settings.js';
import { loadFile } from '../lib/db.js';
import { config } from '../config.js';
import { syncProfile } from '../lib/profile.js';
import { setBannerLogo } from '../lib/banners.js';
import { syncEmojis } from '../lib/emojis.js';
import { publishRules } from '../lib/rulebook.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Online come ${client.user.tag}`);
    startJailTimer(client);
    const guild = client.guilds.cache.get(config.guildId);
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
    if (!guild) return;
    await cacheInvites(guild).catch(() => {});
    await syncProfile(client, guild).catch((err) => console.error('Profilo:', err.message));
    await setBannerLogo(guild.iconURL({ extension: 'png', size: 256 })).catch(() => {});
    await syncEmojis(client)
      .then((r) => console.log(`😀 Emoji del bot: ${r.total} (${r.created} nuove, ${r.updated} aggiornate)`))
      .catch((err) => console.error('Emoji:', err.message));

    // Benvenuto: copiamo quello che c'è già in ・general (se manca, se mancano
    // le immagini o se era stato preso da un'altra chat).
    const template = getSettings('welcome').template;
    const missing = template && (await Promise.all(template.files.map((f) => loadFile(`welcome/${f}`)))).some((f) => !f);
    const elsewhere = template && welcomeChannel(guild) && template.source.channelId !== welcomeChannel(guild).id;
    const old = template && (template.version ?? 1) < 3; // copiato con una versione vecchia
    if (!template || missing || elsewhere || old) {
      const t = await captureTemplate(guild).catch((err) => console.error('Copia benvenuto:', err.message));
      console.log(t ? `👋 Benvenuto copiato dal messaggio di ${t.source.author} in #${guild.channels.cache.get(t.source.channelId)?.name}` : '⚠️ Benvenuto esistente non trovato: usa /benvenuto copia');
    }
    console.log(`👋 I benvenuti arrivano in #${welcomeChannel(guild)?.name ?? '(canale non trovato)'}`);

    // Prigione: pannello nel canale e permessi sistemati (tocca solo ciò che manca).
    await setupJail(guild)
      .then((r) => console.log(`🔨 Prigione pronta in #${r.channel.name} (${r.changed} canali sistemati). Un bannato vede: ${r.visible.join(', ')}`))
      .catch((err) => console.error('Prigione:', err.message));

    // Regolamento nel suo thread (solo se è cambiato).
    await publishRules(guild)
      .then((r) => console.log(r.skipped ? `📜 Regolamento: ${r.skipped}` : `📜 Regolamento pubblicato (${r.published} messaggi, pulsante indietro: ${r.back ? `${r.back.url} (da ${r.backFrom})` : 'non trovato'})${r.notes.length ? ` ・ ${r.notes.join(' ・ ')}` : ''}`))
      .catch((err) => console.error('Regolamento:', err.message));
  },
};
