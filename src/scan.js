import { writeFileSync, mkdirSync } from 'node:fs';
import { Client, GatewayIntentBits } from 'discord.js';
import { config } from './config.js';
import { scanGuild } from './lib/scanner.js';
import { buildReport } from './lib/report.js';

// Uso: npm run scan  → accende il bot, legge il server, scrive i file ed esce.
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

client.once('clientReady', async () => {
  try {
    const guild = await client.guilds.fetch(config.guildId);
    console.log(`🔍 Scansione di "${guild.name}"…`);
    const snapshot = await scanGuild(guild, (m) => console.log('  ' + m));
    mkdirSync('snapshot', { recursive: true });
    writeFileSync('snapshot/server.json', JSON.stringify(snapshot, null, 2));
    writeFileSync('snapshot/REPORT.md', buildReport(snapshot));
    console.log('\n✅ Fatto! File creati: snapshot/REPORT.md e snapshot/server.json');
    console.log(`   Bot esterni trovati: ${snapshot.bots.map((b) => b.name).join(', ') || 'nessuno'}`);
  } catch (err) {
    console.error('❌ Scansione fallita:', err.message);
    if (err.message.includes('disallowed intents')) {
      console.error('   Attiva "Server Members Intent" e "Message Content Intent" nel Developer Portal → Bot.');
    }
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(config.token);
