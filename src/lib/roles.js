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
