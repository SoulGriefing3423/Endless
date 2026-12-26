// Endless Plus+: quando qualcuno ti tagga, il bot mette la tua emoji sul messaggio (/reazione).
import { Events } from 'discord.js';
import { reactionOf } from '../lib/perks.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';

const EVERY = 5000; // al massimo una ogni 5 secondi a persona
const last = new Map();

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.author.bot || message.webhookId || !message.mentions?.users?.size) return;
    let n = 0;
    for (const id of message.mentions.users.keys()) {
      const emoji = id !== message.author.id && reactionOf(id);
      if (!emoji || n >= 3 || Date.now() - (last.get(id) ?? 0) < EVERY) continue;
      // solo se è taggato davvero nel testo: rispondere a un suo messaggio non conta
      if (!message.content.includes(`<@${id}>`) && !message.content.includes(`<@!${id}>`)) continue;
      const member = message.guild.members.cache.get(id);
      if (!member || tierGate(member, 'plus', isTester(member))) continue;
      last.set(id, Date.now()); n++;
      await message.react(emoji).catch(() => {});
    }
  },
};
