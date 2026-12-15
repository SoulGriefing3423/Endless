import { getRule } from '../lib/rules.js';
import { Events, PermissionFlagsBits } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { isWhitelisted, recordAction } from '../lib/security.js';
import { isTicketChannel } from '../lib/tickets.js';

const INVITE = /(?:discord(?:app)?\.com\/invite|discord\.gg)\/([\w-]+)/i;
const recent = new Map(); // utente → orari dei messaggi
const cooldown = new Map(); // utente → ultima punizione
const inviteGuild = new Map(); // codice invito → id server (cache)

async function isForeignInvite(message) {
  const code = message.content.match(INVITE)?.[1];
  if (!code) return false;
  if (code === message.guild.vanityURLCode) return false;
  if (!inviteGuild.has(code)) {
    const invite = await message.client.fetchInvite(code).catch(() => null);
    inviteGuild.set(code, invite?.guild?.id ?? null);
  }
  return inviteGuild.get(code) !== message.guild.id;
}

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.inGuild() || message.author.bot || !message.member) return;
    const s = getSettings('security').antispam;
    if (!s.enabled || s.ignoredChannels.includes(message.channelId)) return;
    // Nei ticket si incollano descrizioni lunghe e inviti: lì niente anti-spam.
    if (isTicketChannel(message.channelId)) return;
    // Lo staff è escluso; nei canali partner gli inviti sono normali.
    if (isWhitelisted(message.guild, message.author.id)) return;
    if (message.member.permissions.has(PermissionFlagsBits.ManageMessages)) return;
    const name = message.channel.name ?? '';

    let reason = null;
    const now = Date.now();
    const times = (recent.get(message.author.id) ?? []).filter((t) => now - t < s.seconds * 1000);
    times.push(now);
    recent.set(message.author.id, times);

    let rule = null; // regola del regolamento: così conta come recidiva
    if (times.length > s.messages) { reason = 'Flood di messaggi'; rule = '2.1'; }
    else if (message.mentions.users.size + message.mentions.roles.size > s.maxMentions) { reason = 'Troppe menzioni'; rule = '2.2'; }
    else if (message.content.split('\n').length > s.maxLines || message.content.length > s.maxLength) { reason = 'Muro di testo'; rule = '2.1'; }
    else if (s.blockInvites && !name.includes('partner') && (await isForeignInvite(message))) { reason = 'Invito a un altro server'; rule = '3.1'; }
    if (!reason) return;

    await message.delete().catch(() => {});
    if (now - (cooldown.get(message.author.id) ?? 0) < 10_000) return;
    cooldown.set(message.author.id, now);
    recent.delete(message.author.id);

    const duration = s.timeoutMinutes * 60000;
    if (message.member.moderatable) await message.member.timeout(duration, `Anti-spam: ${reason}`).catch(() => {});
    await recordAction(message.guild, {
      type: 'antispam', user: message.author, reason: `${reason} in ${message.channel}`, duration, rule: getRule(rule),
    });
  },
};
