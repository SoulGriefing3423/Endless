// Avvisi in privato: il bot scrive SOLO a chi ha premuto "Avvisami in privato".
// Discord vieta i messaggi privati a chi non li ha chiesti (e può bloccare il bot):
// per questo non esiste, e non va aggiunto, un modo per scrivere a tutti i membri.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { all, get, loadFile, run, saveFile } from './db.js';
import { oneAtATime } from './lock.js';
import { memberOrGone } from './roles.js';
import { e } from './theme.js';

const META = 'meta/avvisi-privati';
const EVERY = 20 * 3_600_000; // al massimo un avviso al giorno
const PAUSE = 1500; // tra una persona e l'altra: Discord blocca chi scrive a tanti di fila
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };

const offButton = () => new ButtonBuilder().setCustomId('alert:off').setLabel('Non avvisarmi più').setStyle(ButtonStyle.Secondary).setEmoji('🔕');
export const wantsAlerts = async (userId) => Boolean(await get('SELECT user_id FROM dm_alerts WHERE user_id = ?', userId));
export const countAlerts = async () => Number((await get('SELECT COUNT(*) AS n FROM dm_alerts')).n);
export const turnOff = (userId) => run('DELETE FROM dm_alerts WHERE user_id = ?', userId);

// Prima si prova a scrivere: se ha i messaggi privati chiusi non si segna niente e glielo si dice.
// Se invece è Discord a non farcela, il permesso l'ha dato lo stesso: si segna.
export async function turnOn(user, guild) {
  try {
    await user.send({
      content: `${e.campanella} **Avvisi di ${guild.name} accesi.** Ti scrivo qui solo quando c'è un evento importante.`,
      components: [new ActionRowBuilder().addComponents(offButton())],
    });
  } catch (err) {
    if (err.code === 50007) return { closed: true };
    console.error('Avvisi in privato (conferma):', err.message);
  }
  await run('INSERT INTO dm_alerts (user_id, since) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING', user.id, Date.now());
  return { on: true };
}

export function alertPayload(guild, text) {
  return {
    content: `${e.campanella} **${guild.name}**\n${text}`,
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guild.id}`).setLabel('Vai al server').setEmoji('🚀'), offButton())],
    allowedMentions: { parse: [] },
  };
}

// Quando si potrà mandare il prossimo (0 = subito).
export async function nextAlertAt() {
  const { lastAt = 0 } = JSON.parse((await loadFile(META))?.toString() ?? '{}');
  return lastAt + EVERY > Date.now() ? lastAt + EVERY : 0;
}

// Uno alla volta e con calma. Chi non c'è più o ha chiuso i messaggi privati esce dall'elenco.
export const sendAlert = (guild, text, { pause = PAUSE } = {}) => oneAtATime('avviso', async () => {
  const next = await nextAlertAt();
  if (next) oops(`Al massimo un avviso al giorno: il prossimo si può mandare <t:${Math.floor(next / 1000)}:R>.`);
  const people = await all('SELECT user_id FROM dm_alerts ORDER BY since');
  if (!people.length) oops('Nessuno ha ancora acceso gli avvisi in privato.');
  await saveFile(META, Buffer.from(JSON.stringify({ lastAt: Date.now() })));
  const out = { sent: 0, closed: 0, gone: 0, failed: 0, stopped: false };
  for (const { user_id: id } of people) {
    try {
      const member = await memberOrGone(guild, id);
      if (!member) { await turnOff(id); out.gone++; continue; }
      if (!(await wantsAlerts(id))) continue; // li ha spenti mentre si mandavano
      await member.send(alertPayload(guild, text));
      out.sent++;
    } catch (err) {
      if (err.code === 50007) { await turnOff(id); out.closed++; } // messaggi privati chiusi
      else if (err.code === 20026 || err.code === 40003) { out.stopped = true; break; } // Discord dice basta: ci si ferma
      else { out.failed++; console.error('Avviso in privato:', err.message); }
    }
    await wait(pause);
  }
  return out;
}, () => oops('Sto già mandando un avviso: aspetta che finisca.'));
