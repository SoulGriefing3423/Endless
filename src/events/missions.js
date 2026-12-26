// Missioni del giorno: contano i messaggi e le risposte. Quando ne finisci una,
// il bot mette 🎯 sul messaggio (le stelle arrivano da sole, vedi /missioni).
import { Events } from 'discord.js';
import { bumpQuiet } from '../lib/missions.js';

const EVERY = 5000; // un messaggio ogni 5 secondi: scrivere una lettera alla volta non serve
const last = new Map();

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.author.bot || message.webhookId || message.system) return;
    if (/bannat/i.test(message.channel.name ?? '') || ((message.content?.trim().length ?? 0) < 2 && !message.attachments.size && !message.stickers?.size)) return;
    const id = message.author.id, now = Date.now();
    if (now - (last.get(id) ?? 0) < EVERY) return;
    last.set(id, now);
    if (last.size > 500) for (const [k, t] of last) if (now - t > EVERY) last.delete(k);
    const won = await bumpQuiet(id, 'messages');
    const to = message.reference?.messageId ? message.mentions?.repliedUser : null;
    if (to && to.id !== id && !to.bot) won.push(...await bumpQuiet(id, 'replies'));
    if (won.length) await message.react('🎯').catch(() => {});
  },
};
