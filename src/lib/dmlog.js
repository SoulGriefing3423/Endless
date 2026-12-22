// Log per lo staff: chi disattiva (o riattiva) i messaggi privati della streak,
// dal pulsante o dal sito. Va nel canale dei log di sicurezza.
import { EmbedBuilder } from 'discord.js';
import { getSettings } from './settings.js';
import { logChannel } from './security.js';
import { tag } from './banners.js';
import { e } from './theme.js';

const WAIT = 10_000;
const waiting = new Map(); // utente → { before, off, source, timer }

// Chi preme il pulsante più volte di fila non riempie i log: si aspettano 10
// secondi e si scrive solo se alla fine è cambiato qualcosa.
export function logDmChange(guild, userId, off, source) {
  if (!guild || !getSettings('security').logs.dmOff) return;
  const old = waiting.get(userId);
  if (old) clearTimeout(old.timer);
  const item = { before: old ? old.before : !off, off, source };
  item.timer = setTimeout(() => {
    waiting.delete(userId);
    if (item.off !== item.before) send(guild, userId, item).catch((err) => console.error('Log messaggi privati:', err.message));
  }, WAIT);
  waiting.set(userId, item);
}

async function send(guild, userId, { off, source }) {
  const lines = [
    `${e.campanella} **Messaggi privati ${off ? 'disattivati' : 'riattivati'}**`,
    '',
    `${e.stella} Utente: <@${userId}> \`${userId}\``,
    `${e.reply} ${off ? 'Non riceve più' : 'Riceve di nuovo'} in privato la scheda e i promemoria della streak`,
    `${e.info} Da: ${source}`,
  ];
  await logChannel(guild)?.send({
    embeds: [tag(new EmbedBuilder(), 'streak').setColor(off ? 0xf98d1f : 0x21eb59).setDescription(lines.join('\n')).setTimestamp()],
    allowedMentions: { parse: [] },
  });
}
