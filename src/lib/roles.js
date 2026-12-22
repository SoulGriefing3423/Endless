import { PermissionFlagsBits as P } from 'discord.js';

// Un ruolo che si può dare in automatico: niente permessi da staff, non gestito
// da Discord o da un bot, e più in basso di quello del bot.
const DANGER = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.BanMembers, P.KickMembers, P.ModerateMembers, P.ManageWebhooks, P.ManageMessages, P.MentionEveryone];
export const safeRole = (guild, role) => Boolean(role && role.id !== guild.id && !role.managed && role.editable && !DANGER.some((p) => role.permissions.has(p)));

// Dare e togliere ruoli senza perdere niente.
// Con un elenco, discord.js rimanda a Discord TUTTI i ruoli della persona come li
// ricorda lui: se un altro modulo li ha appena cambiati, quel cambio va perso.
// Uno alla volta, invece, Discord aggiunge o toglie solo quel ruolo.
export async function changeRoles(member, { add = [], remove = [] }, reason) {
  const id = (r) => (typeof r === 'string' ? r : r.id);
  for (const r of remove) await member.roles.remove(id(r), reason);
  for (const r of add) await member.roles.add(id(r), reason);
  return add.length + remove.length;
}

// La persona, oppure null solo se non è davvero più nel server. Se è Discord a
// non rispondere si dà errore: «non lo so» non deve passare per «se n'è andata».
export async function memberOrGone(guild, id) {
  try { return await guild.members.fetch(id); } catch (err) {
    if (err.code === 10007 || err.code === 10013) return null;
    throw Object.assign(new Error(`Membro ${id}: ${err.message}`), { userMessage: 'Discord non risponde bene in questo momento: riprova tra poco.' });
  }
}

// Tutti i membri in memoria. Discord limita questa richiesta (e a volte la fa
// aspettare minuti): se ci sono già tutti non si chiede, e chi arriva mentre è
// in corso aspetta la stessa risposta.
let pending = null;
export async function ensureMembers(guild) {
  if (guild.members.cache.size >= guild.memberCount) return guild.members.cache;
  pending ??= guild.members.fetch().finally(() => { pending = null; });
  await pending.catch((err) => console.error('Elenco membri:', err.message));
  return guild.members.cache;
}
