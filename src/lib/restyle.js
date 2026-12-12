// Sistema nomi e permessi del server nello stile di Endless.
// Prima si calcola un piano (anteprima), poi lo si applica salvando un backup
// che permette di tornare indietro con /stile ripristina.
import { ChannelType, PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { jailChannel, jailRole } from './jail.js';
import { quarantineRole } from './security.js';

const BACKUPS = 'data/backups';

// ─── Regole sui nomi ──────────────────────────────────────────────────────

const EMOJI = /^((?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|️|‍|⃣)+)\s*・?\s*(.+)$/u;
// Ruoli separatore ("⁣   Staff⠀⠀⠀", "───────") e colori ("🧊 • • • •"): sono già decorativi.
const DECORATIVE = /[⠀⁣─•‹›]/;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Ruoli senza emoji che conosciamo: diamo loro un'emoji coerente.
const KNOWN_ROLES = {
  '16+': '🔹・16+',
  '16-': '🔸・16-',
  'he/him': '💙・He/Him',
  'she/her': '💗・She/Her',
  'they/them': '🤍・They/Them',
  '24/7': '🌙・24/7',
};

export function styleRoleName(name) {
  if (DECORATIVE.test(name)) return name;
  const known = KNOWN_ROLES[name.trim().toLowerCase()];
  if (known) return known;
  const m = name.trim().match(EMOJI);
  if (!m) return name;
  return `${m[1]}・${cap(m[2].trim())}`;
}

// Categorie: "›› Nome ›━━━━"
export function styleCategoryName(name) {
  if (name.trim().startsWith('››')) return name;
  const clean = name.replace(/(\p{Extended_Pictographic}|️|‍)/gu, '').trim();
  if (!clean) return name;
  // Parole tutte maiuscole ("BAN", "HELP") diventano normali, il resto resta com'è.
  const words = clean.split(/\s+/).map((w) => (w.length > 1 && w === w.toUpperCase() ? cap(w.toLowerCase()) : w));
  return `›› ${cap(words.join(' '))} ›━━━━`;
}

// Chi può tenere Amministratore: owner, co-owner e il ruolo Admin.
const KEEP_ADMIN = /owner|・admin$/i;
const JUNK_ROLE = /^(nuovo ruolo|new role|test|tes \d*|\.+[ .]*)$/i;

// ─── Piano ────────────────────────────────────────────────────────────────

export async function planRestyle(guild) {
  await guild.members.fetch().catch(() => {});
  const me = guild.members.me;
  const plan = { roleNames: [], roleAdmin: [], categories: [], overwrites: [], notes: [] };

  for (const role of guild.roles.cache.sort((a, b) => b.position - a.position).values()) {
    if (role.id === guild.id || role.managed) continue;
    const target = styleRoleName(role.name);
    const takesAdmin = role.permissions.has(PermissionFlagsBits.Administrator) && !KEEP_ADMIN.test(role.name);

    if (!role.editable) {
      if (target !== role.name || takesAdmin) plan.notes.push(`Ruolo "${role.name}" sta sopra il bot: non posso toccarlo (sposta il ruolo del bot più in alto)`);
      continue;
    }
    if (target !== role.name) plan.roleNames.push({ id: role.id, from: role.name, to: target });
    if (takesAdmin) {
      if (me.roles.cache.has(role.id)) plan.notes.push(`"${role.name}" dà Amministratore anche a questo bot: lo lascio, altrimenti il bot perderebbe i permessi. Dai al bot un ruolo suo con Amministratore e rifai l'anteprima`);
      else plan.roleAdmin.push({ id: role.id, name: role.name, members: role.members.size });
    }
    if (JUNK_ROLE.test(role.name.trim())) plan.notes.push(`Ruolo "${role.name}" sembra di prova (${role.members.size} membri): valuta se eliminarlo`);
    else if (role.members.size === 0 && !DECORATIVE.test(role.name)) plan.notes.push(`Ruolo "${role.name}" non ha nessun membro`);
    if (/^muted$/i.test(role.name)) plan.notes.push('Ruolo "Muted" non serve più: /mute usa il timeout di Discord');
  }

  for (const c of guild.channels.cache.values()) {
    if (c.type !== ChannelType.GuildCategory || !c.manageable) continue;
    const target = styleCategoryName(c.name);
    if (target !== c.name) plan.categories.push({ id: c.id, from: c.name, to: target });
  }

  // Quarantena e prigione non devono vedere nessun canale (tranne la prigione).
  const hidden = [quarantineRole(guild), jailRole(guild)].filter(Boolean);
  const jail = jailChannel(guild);
  for (const c of guild.channels.cache.values()) {
    if (c.isThread() || !c.manageable) continue;
    for (const role of hidden) {
      if (role.id === jailRole(guild)?.id && c.id === jail?.id) continue;
      if (c.permissionOverwrites.cache.get(role.id)?.deny.has(PermissionFlagsBits.ViewChannel)) continue;
      plan.overwrites.push({ channelId: c.id, channel: c.name, roleId: role.id, role: role.name });
    }
  }

  // Canali con lo stesso nome e canali senza stile.
  const seen = new Map();
  for (const c of guild.channels.cache.values()) {
    if (c.isThread() || c.type === ChannelType.GuildCategory) continue;
    seen.set(c.name, (seen.get(c.name) ?? 0) + 1);
    if (!c.name.includes('・') && !c.name.startsWith('▸') && !c.name.startsWith('››') && !/^ticket-\d+$/.test(c.name)) {
      plan.notes.push(`Canale "${c.name}"${c.parent ? ` in "${c.parent.name}"` : ''} non segue lo stile "emoji・nome"`);
    }
  }
  for (const [name, n] of seen) if (n > 1) plan.notes.push(`Ci sono ${n} canali chiamati "${name}"`);

  return plan;
}

export const planSize = (p) => p.roleNames.length + p.roleAdmin.length + p.categories.length + p.overwrites.length;

export function planText(p) {
  const out = ['ANTEPRIMA /stile — niente è stato ancora modificato', ''];
  out.push(`RUOLI DA RINOMINARE (${p.roleNames.length})`, ...p.roleNames.map((r) => `  ${r.from}  →  ${r.to}`), '');
  out.push(`AMMINISTRATORE DA TOGLIERE (${p.roleAdmin.length})`, ...p.roleAdmin.map((r) => `  ${r.name} (${r.members} membri)`), '');
  out.push(`CATEGORIE DA RINOMINARE (${p.categories.length})`, ...p.categories.map((c) => `  ${c.from}  →  ${c.to}`), '');
  const byRole = Object.groupBy(p.overwrites, (o) => o.role);
  out.push(`CANALI DA NASCONDERE (${p.overwrites.length})`);
  for (const [role, list] of Object.entries(byRole)) out.push(`  a ${role}: ${list.map((o) => o.channel).join(', ')}`);
  out.push('', `DA VALUTARE A MANO, il bot non li tocca (${p.notes.length})`, ...p.notes.map((n) => `  - ${n}`));
  return out.join('\n');
}

// ─── Applica e ripristina ─────────────────────────────────────────────────

export async function applyRestyle(guild, plan, { parts = 'all', onProgress } = {}) {
  const doNames = parts !== 'perms';
  const doPerms = parts !== 'names';
  const backup = { createdAt: Date.now(), guildId: guild.id, roles: [], channels: [], overwrites: [] };
  const steps = [];

  if (doNames) {
    for (const r of plan.roleNames) {
      steps.push(async () => {
        const role = guild.roles.cache.get(r.id);
        backup.roles.push({ id: role.id, name: role.name, permissions: role.permissions.bitfield.toString() });
        await role.setName(r.to, 'Stile Endless');
      });
    }
    for (const c of plan.categories) {
      steps.push(async () => {
        const ch = guild.channels.cache.get(c.id);
        backup.channels.push({ id: ch.id, name: ch.name });
        await ch.setName(c.to, 'Stile Endless');
      });
    }
  }
  if (doPerms) {
    for (const r of plan.roleAdmin) {
      steps.push(async () => {
        const role = guild.roles.cache.get(r.id);
        if (!backup.roles.some((b) => b.id === role.id)) backup.roles.push({ id: role.id, name: role.name, permissions: role.permissions.bitfield.toString() });
        await role.setPermissions(role.permissions.remove(PermissionFlagsBits.Administrator), 'Stile Endless: niente Amministratore');
      });
    }
    for (const o of plan.overwrites) {
      steps.push(async () => {
        const ch = guild.channels.cache.get(o.channelId);
        const old = ch.permissionOverwrites.cache.get(o.roleId);
        backup.overwrites.push({ channelId: ch.id, targetId: o.roleId, existed: !!old, allow: old?.allow.bitfield.toString() ?? '0', deny: old?.deny.bitfield.toString() ?? '0' });
        await ch.permissionOverwrites.edit(o.roleId, { ViewChannel: false }, { reason: 'Stile Endless' });
      });
    }
  }

  // Il backup viene scritto prima di iniziare e aggiornato ad ogni passo:
  // anche se qualcosa si interrompe, si può tornare indietro.
  mkdirSync(BACKUPS, { recursive: true });
  const file = path.join(BACKUPS, `stile-${backup.createdAt}.json`);
  const save = () => writeFileSync(file, JSON.stringify(backup, null, 2));
  save();

  const errors = [];
  let done = 0;
  for (const step of steps) {
    try { await step(); } catch (err) { errors.push(err.message); }
    done++;
    save();
    if (done % 15 === 0) await onProgress?.(done, steps.length);
  }
  return { done, total: steps.length, errors, file };
}

export function latestBackup() {
  let files = [];
  try { files = readdirSync(BACKUPS).filter((f) => f.startsWith('stile-')).sort(); } catch { return null; }
  if (!files.length) return null;
  const file = path.join(BACKUPS, files.at(-1));
  return { file, data: JSON.parse(readFileSync(file, 'utf8')) };
}

export async function restoreBackup(guild, data) {
  const errors = [];
  let done = 0;
  for (const r of data.roles) {
    const role = guild.roles.cache.get(r.id);
    if (!role) continue;
    try { await role.edit({ name: r.name, permissions: new PermissionsBitField(BigInt(r.permissions)) }, 'Ripristino stile'); done++; } catch (err) { errors.push(err.message); }
  }
  for (const c of data.channels) {
    const ch = guild.channels.cache.get(c.id);
    if (!ch) continue;
    try { await ch.setName(c.name, 'Ripristino stile'); done++; } catch (err) { errors.push(err.message); }
  }
  for (const o of data.overwrites) {
    const ch = guild.channels.cache.get(o.channelId);
    if (!ch) continue;
    try {
      // Rimettiamo "Vedi canale" com'era: permesso, negato o neutro.
      const view = PermissionFlagsBits.ViewChannel;
      const before = (BigInt(o.allow) & view) ? true : (BigInt(o.deny) & view) ? false : null;
      if (!o.existed) await ch.permissionOverwrites.delete(o.targetId, 'Ripristino stile');
      else await ch.permissionOverwrites.edit(o.targetId, { ViewChannel: before }, { reason: 'Ripristino stile' });
      done++;
    } catch (err) { errors.push(err.message); }
  }
  return { done, errors };
}
