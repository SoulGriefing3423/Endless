// Pulsanti del canale "🔔・ping".
import { MessageFlags } from 'discord.js';
import { availablePings, pingSummary } from '../lib/pings.js';
import { changeRoles } from '../lib/roles.js';
import { e } from '../lib/theme.js';

export default {
  prefix: 'ping',
  async execute(i, [action, key]) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const member = i.member;
    const list = availablePings(i.guild);
    try {
      if (action === 't') {
        const p = list.find((x) => x.key === key);
        if (!p) return i.editReply({ content: `${e.attenzione} Questo ping non c'è più.` });
        const has = member.roles.cache.has(p.role.id);
        if (has) await member.roles.remove(p.role, 'Ping scelti'); else await member.roles.add(p.role, 'Ping scelti');
        return i.editReply({ content: `${has ? '🔕' : '🔔'} ${has ? 'Non ricevi più' : 'Ora ricevi'} i ping **${p.label}**.\n-# ${pingSummary(member)}` });
      }
      if (action === 'all' || action === 'none') {
        const roles = list.map((p) => p.role.id);
        const add = action === 'all' ? roles.filter((id) => !member.roles.cache.has(id)) : [];
        const remove = action === 'none' ? roles.filter((id) => member.roles.cache.has(id)) : [];
        await changeRoles(member, { add, remove }, 'Ping scelti');
        return i.editReply({ content: action === 'all' ? `🔔 Ora ricevi **tutti** i ping.` : `🔕 Tolti tutti i ping: non ricevi più notifiche dai ruoli.` });
      }
      return i.editReply({ content: `👀 ${pingSummary(member)}` });
    } catch (err) {
      if (err.code !== 50013) throw err;
      return i.editReply({ content: `${e.attenzione} Non riesco a darti il ruolo: il ruolo del bot deve stare **sopra** i ruoli dei ping. Avvisa lo staff!` });
    }
  },
};
