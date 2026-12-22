// Ruoli all'ingresso e ruoli che restano.
// - Chi entra riceve i ruoli base (i separatori Colors, Ruolo Custom, Special,
//   Server, Profile e 🎐・Member). I nomi si confrontano senza spazi invisibili ed emoji.
// - Chi esce: si salvano i suoi ruoli; se rientra li ritrova (tranne quelli con
//   permessi da staff/amministratore, per sicurezza, e quelli gestiti da Discord o dai bot).
import { PermissionFlagsBits as P } from 'discord.js';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { getJail, jailRole } from './jail.js';
import { quarantineRole } from './security.js';
import { ensureMembers } from './roles.js';

// In prigione o in quarantena niente ruoli in più: un permesso di un ruolo
// potrebbe scavalcare il blocco.
export const isConfined = async (id) => Boolean(await getJail(id) ?? await get('SELECT user_id FROM quarantine WHERE user_id = ?', id));
const savedRoles = async (id) => JSON.parse((await loadFile(`ruoli/${id}.json`))?.toString() ?? 'null');

// Uscire e rientrare non fa scappare dalla quarantena. Se quando è uscito non
// aveva più il ruolo (tolto a mano), la quarantena era finita: si cancella.
export async function requarantine(member) {
  const row = await get('SELECT user_id FROM quarantine WHERE user_id = ?', member.id);
  const role = row && quarantineRole(member.guild);
  if (!role) return false;
  const saved = await savedRoles(member.id);
  if (saved && !saved.roles.includes(role.id)) { await run('DELETE FROM quarantine WHERE user_id = ?', member.id); return false; }
  await member.roles.add(role.id, 'Rientrato durante la quarantena');
  return true;
}

const cfg = () => getSettings('joinRoles');
const plain = (n) => String(n).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const DANGER = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.BanMembers, P.KickMembers, P.ModerateMembers, P.ManageWebhooks, P.ManageMessages, P.MentionEveryone];

export function baseRoles(guild) {
  const out = [];
  for (const want of cfg().names) {
    const w = plain(want);
    const role = guild.roles.cache.find((r) => !r.managed && r.id !== guild.id && plain(r.name) === w);
    if (role) out.push(role);
  }
  return out;
}

const safe = (guild, role) => role && role.id !== guild.id && !role.managed && role.editable && !DANGER.some((p) => role.permissions.has(p));

// Esce: si ricordano i ruoli.
export async function rememberRoles(member) {
  if (member.user?.bot || !cfg().restore) return;
  const ids = [...(member.roles?.cache?.keys() ?? [])].filter((id) => id !== member.guild.id);
  if (!ids.length) return;
  await saveFile(`ruoli/${member.id}.json`, Buffer.from(JSON.stringify({ roles: ids, at: Date.now() })));
}

// Entra: ruoli base + quelli che aveva.
export async function giveJoinRoles(member, reason = 'Ruoli di chi entra') {
  if (member.user.bot || !cfg().enabled) return { added: 0 };
  if (await isConfined(member.id)) return { added: 0, jailed: true };
  const guild = member.guild;
  // i ruoli veri di adesso: i nostri si aggiungono a quelli, senza cancellarne altri appena arrivati
  member = await guild.members.fetch({ user: member.id, force: true }).catch(() => member);
  const never = new Set([jailRole(guild)?.id, quarantineRole(guild)?.id]);
  const add = new Map();
  for (const r of baseRoles(guild)) if (r.editable && !member.roles.cache.has(r.id)) add.set(r.id, r);
  let restored = 0;
  if (cfg().restore) {
    const saved = await savedRoles(member.id);
    for (const id of saved?.roles ?? []) {
      if (never.has(id)) continue; // il ruolo della prigione lo mette solo la prigione
      const r = guild.roles.cache.get(id);
      if (safe(guild, r) && !member.roles.cache.has(id) && !add.has(id)) { add.set(id, r); restored++; }
    }
  }
  if (!add.size) return { added: 0, restored: 0 };
  await member.roles.add([...add.values()], reason);
  return { added: add.size, restored };
}

// Una volta sola: chi è già nel server e non ha i ruoli base li riceve.
export async function backfillBaseRoles(guild) {
  const done = (await loadFile('meta/ruoli-base'))?.toString();
  const roles = baseRoles(guild);
  const key = roles.map((r) => r.id).sort().join(',');
  if (done === key || !roles.length) return { skipped: 'già fatto' };
  await ensureMembers(guild);
  const confined = new Set([...await all('SELECT user_id FROM jail'), ...await all('SELECT user_id FROM quarantine')].map((r) => r.user_id));
  let fixed = 0;
  for (const m of guild.members.cache.values()) {
    if (m.user.bot || confined.has(m.id)) continue;
    const missing = roles.filter((r) => r.editable && !m.roles.cache.has(r.id));
    if (!missing.length) continue;
    if (await m.roles.add(missing, 'Ruoli base per tutti').then(() => true, () => false)) fixed++;
  }
  await saveFile('meta/ruoli-base', Buffer.from(key));
  return { fixed, roles: roles.map((r) => r.name) };
}
