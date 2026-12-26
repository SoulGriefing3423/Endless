// Domanda del giorno: la lancia una persona dello staff con /domanda (mai il bot
// da solo: Discord vieta i messaggi automatici fatti per tenere attiva la chat).
// Chi risponde al messaggio entro un giorno prende le stelle, una volta a testa.
import { AttachmentBuilder } from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars } from './economy.js';
import { questionCard } from './cards.js';
import { QUESTIONS } from '../data/questions.js';
import { inLine } from './lock.js';

const HOUR = 3_600_000;
const cfg = () => getSettings('question');
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };

let current = null; // quella aperta adesso: { id, messageId, by, stars, until }
const open = (row) => { current = row?.message_id && Number(row.created_at) + 24 * HOUR > Date.now()
  ? { id: Number(row.id), messageId: row.message_id, by: row.by_id, stars: Number(row.stars), until: Number(row.created_at) + 24 * HOUR } : null; };
export async function loadQuestion() { open(await get('SELECT * FROM questions WHERE message_id IS NOT NULL ORDER BY id DESC LIMIT 1')); return Boolean(current); }

// Una a caso tra quelle pronte, evitando le ultime usate.
export async function randomQuestion() {
  const used = new Set((await all('SELECT text FROM questions ORDER BY id DESC LIMIT ?', QUESTIONS.length - 10)).map((r) => r.text));
  const left = QUESTIONS.filter((q) => !used.has(q));
  return left[Math.floor(Math.random() * left.length)] ?? QUESTIONS[0];
}

export const askQuestion = (member, { text = null, stars = null } = {}) => inLine('domanda', async () => {
  const guild = member.guild, now = Date.now();
  const before = await get('SELECT * FROM questions WHERE message_id IS NOT NULL ORDER BY id DESC LIMIT 1');
  const next = before ? Number(before.created_at) + cfg().everyHours * HOUR : 0;
  if (next > now) oops(`C'è già una domanda recente: la prossima si può mandare <t:${Math.floor(next / 1000)}:R>.`);
  const channel = (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・general$/i.test(n)) || findText(guild, 'general');
  if (!channel) oops('Non trovo la chat general.');
  const question = text?.trim() || await randomQuestion(), prize = stars ?? cfg().stars;
  const row = await run('INSERT INTO questions (text, by_id, stars, channel_id, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *', question, member.id, prize, channel.id, now);
  try {
    const msg = await channel.send({ files: [new AttachmentBuilder(await questionCard({ text: question, stars: prize, by: member.displayName }), { name: 'domanda.png' })] });
    open(await run('UPDATE questions SET message_id = ? WHERE id = ? RETURNING *', msg.id, row.id));
  } catch (err) { await run('DELETE FROM questions WHERE id = ?', row.id); throw err; }
  return { question, channel, stars: prize };
});

// Una risposta (con "Rispondi") alla domanda aperta.
export async function onAnswer(message) {
  const q = current;
  if (!q || message.reference?.messageId !== q.messageId || Date.now() > q.until || message.author.bot || message.author.id === q.by) return false;
  if ((message.content?.trim().length ?? 0) < 2 && !message.attachments?.size) return false;
  const first = await run('INSERT INTO question_answers (question_id, user_id, answered_at) VALUES (?, ?, ?) ON CONFLICT (question_id, user_id) DO NOTHING RETURNING user_id', q.id, message.author.id, Date.now());
  if (!first) return false;
  if (q.stars) await addStars(message.author.id, q.stars);
  await message.react('⭐').catch(() => {});
  return true;
}
