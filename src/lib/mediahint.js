// Chi è nuovo e non può ancora mandare immagini: dopo qualche messaggio il bot
// gli risponde (una volta sola) dicendo quanto manca per sbloccare i media.
// Discord non permette messaggi "visibili solo a te" fuori da pulsanti e
// comandi: la risposta lo menziona e si cancella da sola dopo pochi secondi.
import { PermissionFlagsBits } from 'discord.js';
import { get, run } from './db.js';
import { getSettings } from './settings.js';
import { getLevelRow, levelFromXp, xpForLevel } from './levels.js';

const counts = new Map(); // utente → messaggi da quando il bot è acceso
const done = new Set(); // già avvisati (anche dal database)
const MEDIA = PermissionFlagsBits.AttachFiles | PermissionFlagsBits.EmbedLinks;

// Ritorna il testo mandato (per le prove) o null.
export async function mediaHint(message) {
  const lv = getSettings('levels');
  const c = lv.mediaHint ?? {};
  if (!c.enabled || !lv.enabled || !message.inGuild?.() || message.author.bot || message.webhookId || message.system) return null;
  if (lv.ignoredChannels?.includes(message.channelId) || /counting|bannat/i.test(message.channel?.name ?? '')) return null;
  const member = message.member;
  if (!member || done.has(member.id)) return null;
  // può già mandare media qui (livello, grado, supporter, staff…): niente avviso
  const perms = message.channel.permissionsFor?.(member);
  if (!perms || perms.has(MEDIA)) return null;
  const n = (counts.get(member.id) ?? 0) + 1;
  counts.set(member.id, n);
  if (n < (c.after ?? 5)) return null;
  done.add(member.id);
  if (await get('SELECT user_id FROM media_hints WHERE user_id = ?', member.id)) return null;
  await run('INSERT INTO media_hints (user_id, at) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING', member.id, Date.now());

  const { xp = 0 } = await getLevelRow(member.id);
  const level = levelFromXp(Number(xp)).level;
  if (level >= lv.mediaLevel) return null; // ha il livello ma non il ruolo: ci pensano i ruoli dei livelli
  const missing = Math.max(1, xpForLevel(lv.mediaLevel) - Number(xp));
  const minutes = Math.max(1, Math.ceil(missing / ((lv.xpMin + lv.xpMax) / 2)));
  const text = `📸 ${member} continua così! Al **livello ${lv.mediaLevel}** sblocchi **immagini, GIF, file e link** in chat: ti mancano **${missing} XP**, più o meno ${minutes} ${minutes === 1 ? 'minuto' : 'minuti'} di chat attiva (anche la vocale con gli altri conta).\n-# Questo messaggio sparisce tra ${c.seconds ?? 20} secondi · /rank per vedere i tuoi XP`;
  const sent = await message.reply({ content: text, allowedMentions: { users: [member.id], repliedUser: false } }).catch(() => null);
  if (sent) setTimeout(() => sent.delete().catch(() => {}), (c.seconds ?? 20) * 1000).unref?.();
  return text;
}
