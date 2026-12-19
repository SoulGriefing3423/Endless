// Ruolo "Bot ufficiale": il bot lo crea, se lo dà e lo mette il più in alto possibile.
// Discord non lascia a un bot mettere un ruolo sopra il proprio ruolo più alto:
// arriva subito sotto. Per portarlo in cima a tutti lo trascina l'owner una volta
// (Impostazioni server › Ruoli); da lì in poi resta il ruolo più alto del bot.
import { PermissionFlagsBits } from 'discord.js';
import { getSettings, updateSettings } from './settings.js';
import { theme } from './theme.js';

const NAME = 'Bot ufficiale';

export async function ensureBotRole(guild) {
  const me = guild.members.me ?? (await guild.members.fetchMe());
  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) return { skipped: 'manca il permesso Gestisci ruoli' };
  const saved = getSettings('botRole').id;
  let role = (saved && guild.roles.cache.get(saved)) ?? guild.roles.cache.find((r) => !r.managed && r.name.toLowerCase().endsWith(NAME.toLowerCase()));
  let created = false;
  if (!role) {
    role = await guild.roles.create({
      name: NAME,
      color: theme.colors.primary,
      hoist: true, // si vede a parte nella lista membri
      permissions: me.permissions.bitfield, // gli stessi permessi che il bot ha già
      reason: 'Ruolo del bot ufficiale di Endless',
    });
    created = true;
  }
  if (role.id !== saved) updateSettings('botRole', (v) => { v.id = role.id; });
  if (!me.roles.cache.has(role.id)) await me.roles.add(role, 'Ruolo del bot ufficiale');
  // il più in alto che il bot può: subito sotto il suo ruolo più alto
  const top = me.roles.highest;
  let moved = false;
  if (top.id !== role.id && role.position < top.position - 1) {
    await role.setPosition(top.position - 1, { reason: 'Ruolo del bot ufficiale in alto' });
    moved = true;
  }
  const onTop = guild.roles.cache.every((r) => r.id === role.id || r.position < role.position);
  return { role, created, moved, onTop };
}
