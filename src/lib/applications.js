// Candidature per lo staff.
// - In 📜・candidatura un pannello a immagini con i ruoli aperti: ogni ruolo ha
//   il suo pulsante, che apre un modulo con 5 domande (una pensata per il ruolo).
// - Le risposte arrivano allo staff in 🗂・candidature, con i precedenti della
//   persona e i pulsanti Accetta / Rifiuta (Staff Manager e gradi più alti).
// - Chi viene accettato riceve il ruolo, entra come Trial Staff e lo sa in
//   privato; chi viene rifiutato riceve il motivo e quando può riprovare.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits, SectionBuilder, SeparatorBuilder, SeparatorSpacingSize,
  TextDisplayBuilder, TextInputStyle, ThumbnailBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { freshChannel } from './relocate.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { logChannel } from './security.js';
import { e } from './theme.js';
import { backToTop, findPanel as findPanelMessage } from './backtotop.js';
import { seasonTag } from './season.js';
import { changeRoles, memberOrGone } from './roles.js';
import { oneAtATime } from './lock.js';

const LAYOUT = 'v1';
const DAY = 86_400_000;
const BLURPLE = ['#6f7bff', '#4752e0'];
const GREEN = ['#3ddc84', '#159b5a'];
const RED = ['#ff6b8a', '#d9346a'];
export const TRIAL_DAYS = 14;

// ─── I ruoli per cui ci si può candidare ─────────────────────────────────
// find: come si riconosce il ruolo nel server. question: la domanda del ruolo.
export const ROLES = {
  helper: {
    name: 'Helper', emoji: '📨', find: /・\s*helper/i, icon: 'chat', colors: ['#6f7bff', '#4752e0'], accent: 0x5865f2,
    text: 'Aiuti i membri e segui i ticket',
    question: { label: 'Un utente non trova i colori: cosa gli dici?', placeholder: 'Scrivi come gli risponderesti' },
  },
  moderatore: {
    name: 'Moderatore', emoji: '🛡️', find: /・\s*moderatore/i, icon: 'shield', colors: ['#ff6b8a', '#d9346a'], accent: 0xd9346a,
    text: 'Tieni in ordine chat e vocali',
    question: { label: 'Due utenti si insultano in chat. Cosa fai?', placeholder: 'Passo per passo, come interverresti' },
  },
  partner: {
    name: 'Partner Manager', emoji: '📡', find: /partner\s*manager/i, icon: 'link', colors: ['#2fd5a0', '#159b74'], accent: 0x159b74,
    text: 'Porti nuove partnership a Endless',
    question: { label: 'Quante partnership faresti a settimana?', placeholder: 'Anche solo un numero, es. 12', min: 1 },
  },
  eventi: {
    name: 'Gestore Eventi', emoji: '🌐', find: /event\s*manager|gestore\s*eventi/i, icon: 'gift', colors: ['#ffb547', '#e2821b'], accent: 0xe2821b,
    text: 'Organizzi eventi e giveaway',
    question: { label: 'Che evento organizzeresti per Endless?', placeholder: 'Raccontalo: cosa si fa, quando, che premi' },
  },
  developer: {
    name: 'Developer', emoji: '💎', find: /developer/i, icon: 'hammer', colors: ['#5ec8ff', '#2a86d1'], accent: 0x2a86d1,
    text: 'Bot, sito e strumenti tecnici',
    question: { label: 'Con cosa programmi? Un tuo progetto?', placeholder: 'Linguaggi, strumenti, un link se ce l\'hai' },
  },
};
export const roleOf = (key) => ROLES[key] ?? null;

// Le domande del modulo (massimo 5): la quarta cambia in base al ruolo.
export function questionsFor(key) {
  const r = roleOf(key);
  return [
    { id: 'chi', label: 'Come ti chiami e quanti anni hai?', style: TextInputStyle.Short, max: 80, placeholder: 'Es. Luca, 17 anni' },
    { id: 'esperienza', label: 'Hai già fatto lo staffer? Dove e come?', style: TextInputStyle.Paragraph, max: 700, placeholder: 'Server, ruolo e per quanto tempo. Se è la prima volta va bene lo stesso' },
    { id: 'perche', label: `Perché vuoi fare ${r.name}?`.slice(0, 45), style: TextInputStyle.Paragraph, max: 700, placeholder: 'Cosa porteresti a Endless' },
    { id: 'ruolo', label: r.question.label.slice(0, 45), style: TextInputStyle.Paragraph, max: 700, placeholder: r.question.placeholder, min: r.question.min },
    { id: 'tempo', label: 'Quanto tempo puoi dedicare a Endless?', style: TextInputStyle.Short, max: 120, placeholder: 'Es. 2 ore al giorno, soprattutto la sera' },
  ];
}

// ─── Ruoli e canali del server ───────────────────────────────────────────

const roleBy = (guild, re) => guild.roles.cache.filter((r) => re.test(r.name)).sort((a, b) => b.position - a.position).first() ?? null;
export const guildRole = (guild, key) => (roleOf(key) ? roleBy(guild, roleOf(key).find) : null);

// I ruoli che si vedono nel pannello: esistono nel server e non sono chiusi.
export function openRoles(guild) {
  const closed = getSettings('applications').closed;
  return Object.keys(ROLES).filter((k) => !closed.includes(k) && guildRole(guild, k));
}

// Chi decide: owner, chi ha Amministratore, Co Owner, Supervisor, Admin, Staff Manager.
const DECIDERS = [/・\s*owner\b/i, /co\s*owner/i, /supervisor/i, /・\s*admin\b/i, /staff\s*manager/i];
export function canDecide(member) {
  if (!member?.guild) return false;
  if (member.id === member.guild.ownerId || member.permissions?.has(PermissionFlagsBits.Administrator)) return true;
  return member.roles.cache.some((r) => DECIDERS.some((re) => re.test(r.name)));
}
const staffManagers = (guild) => guild.roles.cache.filter((r) => /staff\s*manager/i.test(r.name)).map((r) => r.id);

const findPanel = (guild) => findText(guild, (n) => /・\s*candidatura$/i.test(n));
export async function panelChannel(guild) {
  const id = getSettings('applications').panelChannel;
  if (id) return { channel: guild.channels.cache.get(id) ?? null };
  return freshChannel(guild, 'candidatura', findPanel);
}
export function reviewChannel(guild) {
  const id = getSettings('applications').reviewChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, (n) => /・\s*candidature$/i.test(n)) ?? logChannel(guild);
}

// Il ruolo separatore dello staff: solo caratteri invisibili e la parola "Staff".
const bare = (name) => name.replace(/[\s\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2800\u3164\ufeff]/g, '');
export const staffSeparator = (guild) => guild.roles.cache.find((r) => bare(r.name) === 'Staff' && bare(r.name) !== r.name) ?? null;

// ─── Dati ────────────────────────────────────────────────────────────────

export const getApplication = (id) => get('SELECT * FROM applications WHERE id = ?', id);
export const pendingApplications = () => all("SELECT * FROM applications WHERE status = 'pending' AND test = 0 ORDER BY created_at");
const answersOf = (row) => JSON.parse(row.answers ?? '{}');

// Si può candidare? Torna null se sì, altrimenti il motivo (per l'utente).
export async function blockedReason(member, key, { test = false } = {}) {
  const r = roleOf(key);
  if (!r) return 'Questo ruolo non esiste più.';
  if (!openRoles(member.guild).includes(key)) return `Le candidature per **${r.name}** al momento sono chiuse.`;
  const role = guildRole(member.guild, key);
  if (!test && role && member.roles.cache.has(role.id)) return `Sei già **${r.name}**.`;
  const pending = await get("SELECT * FROM applications WHERE user_id = ? AND status = 'pending' AND test = 0", member.id);
  if (!test && pending) return `Hai già una candidatura in attesa (**${roleOf(pending.role)?.name ?? pending.role}**): aspetta la risposta.`;
  if (test) return null;
  const s = getSettings('applications');
  const since = Date.now() - (member.joinedTimestamp ?? Date.now());
  if (since < s.minDays * DAY) {
    return `Per candidarti devi essere nel server da almeno ${s.minDays} giorni: potrai farlo <t:${Math.floor((member.joinedTimestamp + s.minDays * DAY) / 1000)}:R>.`;
  }
  const last = await get("SELECT * FROM applications WHERE user_id = ? AND status = 'rejected' AND test = 0 ORDER BY decided_at DESC LIMIT 1", member.id);
  if (last && Date.now() - last.decided_at < s.retryDays * DAY) {
    return `La tua ultima candidatura non è passata: puoi riprovare <t:${Math.floor((last.decided_at + s.retryDays * DAY) / 1000)}:R>.`;
  }
  return null;
}

// ─── Il messaggio per lo staff ───────────────────────────────────────────

const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const quote = (text) => String(text || '—').trim().split('\n').map((l) => `> ${l}`).join('\n');

async function history(guild, userId) {
  const cases = await get('SELECT COUNT(*) AS n FROM cases WHERE user_id = ?', userId).catch(() => null);
  const level = await get('SELECT level FROM levels WHERE user_id = ?', userId).catch(() => null);
  const before = await get("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'rejected' AND test = 0", userId).catch(() => null);
  return { cases: Number(cases?.n ?? 0), level: level?.level ?? 0, rejected: Number(before?.n ?? 0) };
}

function statusLine(row) {
  if (row.status === 'accepted') return `${e.spunta} **Accettata** da <@${row.decided_by}> ${ts(row.decided_at)}`;
  if (row.status === 'rejected') return `${e.croce} **Rifiutata** da <@${row.decided_by}> ${ts(row.decided_at)}${row.reason ? `\n> ${row.reason}` : ''}`;
  if (row.status === 'left') return `${e.croce} Ha lasciato il server prima della risposta`;
  return `${e.timer} In attesa di uno Staff Manager · inviata ${ts(row.created_at)}`;
}

export async function reviewPayload(guild, row, { ping = false } = {}) {
  const r = roleOf(row.role) ?? { name: row.role, emoji: '📝', accent: 0x5865f2 };
  const user = await guild.client.users.fetch(row.user_id).catch(() => null);
  const member = await guild.members.fetch(row.user_id).catch(() => null);
  const h = await history(guild, row.user_id);
  const facts = [
    member?.joinedTimestamp ? `nel server dal ${ts(member.joinedTimestamp, 'd')}` : null,
    user ? `account del ${ts(user.createdTimestamp, 'd')}` : null,
    `livello ${h.level}`,
    h.cases ? `${e.attenzione} ${h.cases} ${h.cases === 1 ? 'sanzione' : 'sanzioni'}` : 'nessuna sanzione',
    h.rejected && row.status === 'pending' ? `${h.rejected} ${h.rejected === 1 ? 'candidatura rifiutata' : 'candidature rifiutate'} prima` : null,
  ].filter(Boolean);
  const head = [
    `## ${r.emoji} Candidatura #${row.id} · ${r.name}${row.test ? ' · prova' : ''}`,
    `<@${row.user_id}>${user ? ` · \`${user.username}\`` : ''}`,
    `-# ${facts.join(' · ')}`,
  ].join('\n');
  const box = new ContainerBuilder().setAccentColor(row.status === 'accepted' ? 0x21b35a : row.status === 'rejected' ? 0xd9346a : r.accent);
  const avatar = user?.displayAvatarURL({ extension: 'png', size: 256 });
  if (avatar) box.addSectionComponents(new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(head)).setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar)));
  else box.addTextDisplayComponents(new TextDisplayBuilder().setContent(head));
  box.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
  const answers = answersOf(row);
  const lines = questionsFor(row.role in ROLES ? row.role : 'helper').map((q) => `**${q.label}**\n${quote(answers[q.id])}`);
  const pings = ping && getSettings('applications').pingOnNew && !row.test ? staffManagers(guild) : [];
  const status = `-# ${statusLine(row)}${row.status !== 'pending' && row.dm_ok === 0 ? ' · non ho potuto avvisarlo in privato (DM chiusi)' : ''}`;
  // Discord conta tutti i testi del messaggio insieme (4000): alle risposte resta il posto che avanza
  const room = 3950 - head.length - status.length - pings.length * 26;
  const text = lines.join('\n');
  box.addTextDisplayComponents(new TextDisplayBuilder().setContent(text.length > room ? `${text.slice(0, room - 1)}…` : text));
  box.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(status));
  if (row.status === 'pending') {
    box.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`cand:yes:${row.id}`).setLabel('Accetta').setStyle(ButtonStyle.Success).setEmoji('✅'),
      new ButtonBuilder().setCustomId(`cand:no:${row.id}`).setLabel('Rifiuta').setStyle(ButtonStyle.Danger).setEmoji('✖️'),
    ));
  }
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [...(pings.length ? [new TextDisplayBuilder().setContent(pings.map((id) => `<@&${id}>`).join(' '))] : []), box],
    allowedMentions: { roles: pings },
  };
}

async function refreshReview(guild, row) {
  const channel = guild.channels.cache.get(row.channel_id);
  const msg = channel && row.message_id ? await channel.messages.fetch(row.message_id).catch(() => null) : null;
  if (msg) await msg.edit(await reviewPayload(guild, row));
}

// ─── Inviare, accettare, rifiutare ───────────────────────────────────────

export const submitApplication = (member, key, answers, options) => oneAtATime(`candidati:${member.id}`, () => submitNow(member, key, answers, options),
  () => { throw Object.assign(new Error('in corso'), { userMessage: 'Sto già mandando la tua candidatura: aspetta un attimo.' }); });
async function submitNow(member, key, answers, { test = false } = {}) {
  const guild = member.guild;
  const channel = reviewChannel(guild);
  if (!channel) throw new Error('Canale delle candidature non trovato');
  const row = await run('INSERT INTO applications (user_id, role, answers, created_at, test) VALUES (?, ?, ?, ?, ?) RETURNING *',
    member.id, key, JSON.stringify(answers), Date.now(), test ? 1 : 0);
  let msg;
  try { msg = await channel.send(await reviewPayload(guild, row, { ping: true })); } catch (err) {
    await run('DELETE FROM applications WHERE id = ?', row.id); // non è arrivata allo staff: si può rimandare
    throw err;
  }
  await run('UPDATE applications SET channel_id = ?, message_id = ? WHERE id = ?', channel.id, msg.id, row.id);
  return { ...row, channel_id: channel.id, message_id: msg.id };
}

// Il messaggio in privato con l'esito: due immagini, come i pannelli.
async function resultDm(guild, row, member) {
  const r = roleOf(row.role);
  const logo = guild.iconURL({ extension: 'png', size: 256 });
  const yes = row.status === 'accepted';
  const s = getSettings('applications');
  const cover = await verticalCover({
    logo, kicker: yes ? '#Staff' : '#Candidatura', icon: yes ? 'check' : 'doc', mascot: yes ? 'candidature' : null, look: COVER_LOOK, colors: yes ? GREEN : RED,
    lines: yes ? ['Candidatura accettata!', `Benvenuto/a nello staff come ${r.name}.`] : ['Candidatura non accettata', `Questa volta come ${r.name} non è andata.`],
  });
  const info = await verticalInfo({
    colors: yes ? GREEN : RED, heading: yes ? 'E ADESSO?' : 'NON MOLLARE',
    facts: yes ? [
      { icon: r.icon, colors: r.colors, title: r.name, text: 'Il ruolo è già tuo: lo vedi nel tuo profilo.' },
      { icon: 'clock', title: `${TRIAL_DAYS} giorni di prova`, text: 'Sei Trial Staff: impari affiancando gli altri.' },
      { icon: 'book', title: 'Regolamento staff', text: 'Leggilo per primo: vale per tutto lo staff.' },
    ] : [
      ...(row.reason ? [{ icon: 'chat', title: 'Il motivo', text: row.reason }] : []),
      { icon: 'clock', title: 'Puoi riprovare', text: `Tra ${s.retryDays} giorni puoi mandare una nuova candidatura.` },
      { icon: 'star', title: 'Fatti conoscere', text: 'Scrivi in chat e partecipa agli eventi: ci ricordiamo di chi c\'è.' },
    ],
  });
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [gallery('candidatura.png'), gallery('candidatura-info.png')];
  if (yes) {
    const rules = findText(guild, (n) => /regolamento-staff$/i.test(n));
    if (rules) components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, rules)).setLabel('Regolamento staff').setEmoji('📰')));
  }
  return member.send({
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(cover, { name: 'candidatura.png' }), new AttachmentBuilder(info, { name: 'candidatura-info.png' })],
  }).then(() => 1, () => 0);
}

// Torna { error } se qualcosa non va, altrimenti la riga aggiornata.
export const decide = (guild, row, decider, options) => oneAtATime(`candidatura:${row.id}`, async () => decideNow(guild, (await getApplication(row.id)) ?? row, decider, options),
  () => ({ error: 'Qualcuno sta già rispondendo a questa candidatura.' }));

async function decideNow(guild, row, decider, { accept, reason = null }) {
  if (row.status !== 'pending') return { error: 'Questa candidatura ha già una risposta.' };
  const member = await memberOrGone(guild, row.user_id);
  if (!member) {
    await run("UPDATE applications SET status = 'left', decided_at = ? WHERE id = ?", Date.now(), row.id);
    const left = await getApplication(row.id);
    await refreshReview(guild, left);
    return { error: 'Ha lasciato il server: la candidatura è chiusa.' };
  }
  let given = [];
  if (accept && !row.test) {
    // il ruolo scelto e, se è nuovo nello staff, Trial Staff ed Endless Staffer
    const role = guildRole(guild, row.role);
    if (!role) return { error: `Il ruolo ${roleOf(row.role)?.name ?? row.role} non c'è più tra quelli delle candidature.` };
    const roles = [role];
    const staffer = roleBy(guild, /endless\s*staffer/i);
    if (!staffer || !member.roles.cache.has(staffer.id)) roles.push(roleBy(guild, /・\s*trial\s*staff/i), staffer);
    roles.push(staffSeparator(guild)); // il separatore "Staff" (quello con i caratteri invisibili)
    given = roles.filter((x) => x && !member.roles.cache.has(x.id));
    const top = guild.members.me.roles.highest.position;
    const high = given.filter((x) => x.position >= top);
    if (high.length) return { error: `Non posso dare ${high.map((x) => `<@&${x.id}>`).join(', ')}: il ruolo del bot deve stare più in alto.` };
    try {
      await changeRoles(member, { add: given }, `Candidatura #${row.id} accettata da ${decider.user.username}`);
    } catch (err) {
      return { error: `Non sono riuscito a dare i ruoli: ${err.message}` };
    }
  }
  await run('UPDATE applications SET status = ?, decided_by = ?, decided_at = ?, reason = ? WHERE id = ?',
    accept ? 'accepted' : 'rejected', decider.id, Date.now(), reason || null, row.id);
  const done = await getApplication(row.id);
  const dm = await resultDm(guild, done, member).catch(() => 0);
  await run('UPDATE applications SET dm_ok = ? WHERE id = ?', dm, row.id);
  done.dm_ok = dm;
  await refreshReview(guild, done);
  return { row: done, given, dm: Boolean(dm) };
}

// ─── Pannello ────────────────────────────────────────────────────────────

export function panelButtons(guild) {
  const keys = openRoles(guild);
  const rows = [];
  for (let i = 0; i < keys.length; i += 3) {
    rows.push(new ActionRowBuilder().addComponents(keys.slice(i, i + 3).map((k) =>
      new ButtonBuilder().setCustomId(`cand:role:${k}`).setLabel(ROLES[k].name).setStyle(ButtonStyle.Secondary).setEmoji(ROLES[k].emoji))));
  }
  return rows;
}

async function panelPayload(guild, { draw = true } = {}) {
  const s = getSettings('applications');
  const keys = openRoles(guild);
  const spec = {
    cover: {
      logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Candidature', icon: 'users', mascot: 'candidature', look: COVER_LOOK, colors: BLURPLE,
      lines: keys.length ? ['Vuoi entrare nello staff?', 'Scegli il ruolo e candidati qui sotto.'] : ['Lo staff per ora è al completo.', 'Le candidature riaprono presto!'],
    },
    roles: keys.length ? {
      colors: BLURPLE, heading: 'RUOLI DISPONIBILI',
      rows: keys.map((k) => ({ icon: ROLES[k].icon, colors: ROLES[k].colors, title: ROLES[k].name, text: ROLES[k].text })),
      footer: `Tutti iniziano come Trial Staff per ${TRIAL_DAYS} giorni`,
    } : null,
    rules: {
      colors: BLURPLE, heading: 'PRIMA DI CANDIDARTI',
      facts: [
        { icon: 'clock', title: `Nel server da ${s.minDays} giorni`, text: 'Così prima ci conosciamo un po\'.' },
        { icon: 'lock', title: 'Account protetto', text: 'Serve l\'autenticazione a due fattori attiva.' },
        { icon: 'book', title: 'Conosci le regole', text: 'Quelle del server e quelle dello staff.' },
        { icon: 'chat', title: 'Fatti vedere', text: 'In chat e in vocale, durante la settimana.' },
        { icon: 'doc', title: 'Una alla volta', text: `Se non passa, riprovi dopo ${s.retryDays} giorni.` },
      ],
      steps: ['Scegli il ruolo', 'Rispondi a 5 domande', 'Ti rispondiamo noi'],
    },
  };
  const images = await drawAll(draw, () => [verticalCover(spec.cover), spec.roles && verticalInfo(spec.roles), verticalInfo(spec.rules)]);
  if (!spec.roles) images[1] = null; // nessun ruolo aperto: quell'immagine non c'è
  const names = ['candidature.png', 'candidature-ruoli.png', 'candidature-requisiti.png'];
  const files = []; const components = [];
  images.forEach((img, n) => {
    if (!img) return;
    files.push(new AttachmentBuilder(img, { name: names[n] }));
    components.push(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${names[n]}`)));
  });
  components.push(...panelButtons(guild));
  const { logo, ...stable } = spec.cover;
  return {
    flags: MessageFlags.IsComponentsV2, components, files,
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([stable, spec.roles, spec.rules, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishApplicationsPanel(guild, { force = false } = {}) {
  const { channel, note, cloned } = await panelChannel(guild);
  if (!channel) return { skipped: note ?? 'canale delle candidature non trovato' };
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/candidature-panel'))?.toString() ?? 'null');
  const s = getSettings('applications');
  const { message: old } = await findPanelMessage(channel, s.panelMessageId, 'candidature.png');
  if (!force && old && meta?.version === version) { await backToTop('candidature', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('applications', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/candidature-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('candidature', channel, [msg.id]);
  return { published: true, channel: channel.name, cloned, note };
}
