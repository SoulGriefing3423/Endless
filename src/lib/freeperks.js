// Vantaggi gratis e guida ai perks (🧼・perks).
// - Supporter: chi mette l'invito di Endless (discord.gg/EndlessIT) nello stato
//   personalizzato riceve 💠・supporter, con XP e stelle del giornaliero in più.
//   Funziona solo quando il server ha l'invito personalizzato (livello 3 di boost)
//   e il bot può leggere gli stati (Presence Intent attivo nel Developer Portal).
// - Booster: chi boosta riceve 🏮・Server Booster, con XP e giornaliero in più.
// - Guida ai perks: le grafiche di sempre, ma i pulsanti mostrano i vantaggi
//   (solo a chi li preme) invece di portare ai thread.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ActivityType, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, ThreadAutoArchiveDuration,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalInfo } from './cards.js';
import { backToTop, findPanel } from './backtotop.js';
import { seasonTag } from './season.js';
import { ensureMembers } from './roles.js';
import { stationBonus } from './stationbonus.js';

const cfg = () => getSettings('freePerks');
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');
const BLUE = ['#6f7bff', '#4752e0'];
const PINK = ['#ff8ad8', '#c42fa0'];
const GREEN = ['#5ef0b0', '#1fae74'];
const GOLD = ['#ffe08a', '#e09a1f'];
const SKY = ['#7fd0ff', '#3498db'];
export const VANITY_BOOSTS = 14; // boost per il livello 3, che sblocca l'invito personalizzato

// ─── Ruoli ────────────────────────────────────────────────────────────────

const roleBy = (guild, id, re) => (id && guild.roles.cache.get(id)) || guild.roles.cache.find((r) => !r.managed && re.test(r.name)) || null;
export const supporterRole = (guild) => roleBy(guild, cfg().supporterRole, /supporter/i);
export const boosterRole = (guild) => roleBy(guild, cfg().boosterRole, /server\s*booster/i);

// Il bot sa leggere gli stati? (lo decide index.js all'avvio)
export const canReadStatus = (client) => Boolean(client?.presencesEnabled);

// Il vantaggio dello stato è attivo solo con l'invito personalizzato.
export function statusPerk(guild) {
  const code = guild.vanityURLCode ?? null;
  const ready = Boolean(code) && canReadStatus(guild.client) && cfg().statusEnabled;
  return { code: code ?? cfg().vanity, ready, hasVanity: Boolean(code), canRead: canReadStatus(guild.client) };
}

export function statusMatches(presence, code) {
  const custom = presence?.activities?.find((a) => a.type === ActivityType.Custom);
  const text = `${custom?.state ?? ''} ${custom?.name === 'Custom Status' ? '' : custom?.name ?? ''}`;
  const safe = String(code).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:discord(?:app)?\\.(?:gg|com/invite)/|\\.gg/|\\bgg/)${safe}(?![\\w-])`, 'i').test(text);
}

// In prigione o in quarantena niente ruoli in più (un loro permesso scavalcherebbe il blocco).
const confined = (member) => member.roles.cache.some((r) => /quarantin|quarantena|bannato/i.test(r.name));

// Mette o toglie il ruolo supporter in base allo stato. Ritorna 'add', 'remove' o null.
export async function checkSupporter(member, presence) {
  if (!member || member.user?.bot) return null;
  const { ready, code } = statusPerk(member.guild);
  const role = supporterRole(member.guild);
  if (!ready || !role || confined(member)) return null;
  const has = member.roles.cache.has(role.id);
  // da offline (o invisibile) lo stato non si vede: non si tocca niente
  if (!presence || presence.status === 'offline') return null;
  const wants = statusMatches(presence, code);
  if (wants && !has) {
    await member.roles.add(role, 'Invito di Endless nello stato').catch(() => null);
    return 'add';
  }
  if (!wants && has) {
    await member.roles.remove(role, 'Invito di Endless tolto dallo stato').catch(() => null);
    return 'remove';
  }
  return null;
}

// Il ruolo dei booster segue il boost vero.
export async function checkBooster(member) {
  if (!member || member.user?.bot || !cfg().boosterRoleSync) return null;
  const role = boosterRole(member.guild);
  if (!role || confined(member)) return null;
  const boosting = Boolean(member.premiumSince);
  const has = member.roles.cache.has(role.id);
  if (boosting && !has) { await member.roles.add(role, 'Boost a Endless').catch(() => null); return 'add'; }
  if (!boosting && has) { await member.roles.remove(role, 'Boost finito').catch(() => null); return 'remove'; }
  return null;
}

// All'avvio: stati e boost di tutti.
export async function sweepFreePerks(guild) {
  let supporters = 0, boosters = 0;
  await ensureMembers(guild);
  for (const member of guild.members.cache.values()) {
    if (await checkBooster(member)) boosters++;
    const presence = guild.presences?.cache?.get(member.id);
    if (presence && await checkSupporter(member, presence)) supporters++;
  }
  return { supporters, boosters, ...statusPerk(guild) };
}

// In più sull'XP e sul giornaliero (in %): si somma a quello dei gradi dello shop.
export function freeBonus(member, kind) {
  if (!member?.roles?.cache || (kind !== 'xp' && kind !== 'daily')) return 0;
  const c = cfg();
  let bonus = stationBonus(); // la Stazione Endless aiuta tutti
  const sup = supporterRole(member.guild);
  if (sup && member.roles.cache.has(sup.id)) bonus += c.supporter[kind] ?? 0;
  const boo = boosterRole(member.guild);
  if (member.premiumSince || (boo && member.roles.cache.has(boo.id))) bonus += c.booster[kind] ?? 0;
  return bonus;
}

// ─── Le schede dei vantaggi (le vede solo chi preme) ──────────────────────

export async function boostCard(guild, member, make = verticalInfo) {
  const c = cfg().booster;
  const boosts = guild.premiumSubscriptionCount ?? 0;
  const voice = guild.channels.cache.find((ch) => /booster/i.test(ch.name) && ch.isVoiceBased?.());
  return make({
    colors: PINK, heading: 'VANTAGGI BOOST',
    facts: [
      { icon: 'star', colors: PINK, title: `Ruolo ${boosterRole(guild)?.name.replace(/^\S+・/, '') ?? 'Server Booster'}`, text: 'In evidenza nella lista dei membri, arriva da solo appena boosti' },
      { icon: 'bars', colors: BLUE, title: `+${c.xp}% XP`, text: 'Sali di livello più in fretta, in chat e in vocale' },
      { icon: 'coin', colors: GOLD, title: `+${c.daily}% stelle`, text: 'Dal /giornaliero, ogni giorno' },
      { icon: 'mic', colors: GREEN, title: 'Vocale riservata', text: voice ? `La stanza ${voice.name.replace(/^[^\w]+/, '').trim()} solo per i booster` : 'Una stanza vocale solo per i booster' },
      { icon: 'sparkle', colors: SKY, title: 'Distintivo Booster', text: 'Sulla tua scheda nel canale il mio account' },
    ],
    footer: `Endless ha ${fmt(boosts)} boost · a ${VANITY_BOOSTS} arriva l'invito discord.gg/${cfg().vanity}${member?.premiumSince ? ' · grazie per il tuo boost!' : ''}`,
  });
}

export async function levelsCard(guild, member, make = verticalInfo) {
  const { levelRoles } = await import('./levels.js');
  const { getLevelRow } = await import('./levels.js');
  const lv = getSettings('levels');
  const roles = levelRoles(guild);
  const top = roles.at(-1)?.level ?? 100;
  const mine = member ? (await getLevelRow(member.id)).level : null;
  const w = getSettings('weekly');
  return make({
    colors: BLUE, heading: 'VANTAGGI DEI LIVELLI',
    facts: [
      { icon: 'chat', colors: BLUE, title: 'Come si sale', text: `Scrivendo in chat (${lv.xpMin}-${lv.xpMax} XP al minuto) e in vocale con altri (${lv.voiceXp} XP al minuto)` },
      { icon: 'link', colors: GREEN, title: `Livello ${lv.mediaLevel}`, text: 'Puoi mandare immagini, GIF, file e link' },
      { icon: 'coin', colors: GOLD, title: 'Livello 10 · livello 50', text: 'Giornaliero +10%, poi giornaliero doppio' },
      { icon: 'users', colors: PINK, title: `${roles.length || 11} ruoli colorati`, text: `Uno nuovo a ogni traguardo, fino al livello ${top}` },
      { icon: 'flag', colors: SKY, title: 'Classifica settimanale', text: `Ogni domenica i primi tre vincono stelle e fino a +${w.boost1 ?? 50}% XP` },
    ],
    footer: mine !== null ? `Tu sei al livello ${mine} · usa /rank per vedere i tuoi XP` : 'Usa /rank per vedere il tuo livello',
  });
}

// Livello per livello: cosa dà ogni traguardo (due immagini).
const SPECIAL = {
  5: 'Immagini, GIF, file, link e reazioni',
  10: 'Giornaliero +10% · stanza 10+',
  30: 'Il tuo club privato · stanza 30+',
  50: 'Giornaliero doppio · stanza 50+',
};
const darker = (hex, f = 0.65) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')}`;

export async function levelDetailCards(guild, make = verticalInfo) {
  const { levelRoles } = await import('./levels.js');
  const bonus = getSettings('economy').levelUpBonus;
  const clubLevel = getSettings('clubs').minLevel;
  const found = levelRoles(guild).filter((r) => r.level > 0);
  const list = found.length ? found : [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((level) => ({ level, role: null }));
  const special = { ...SPECIAL, [clubLevel]: `Il tuo club privato · stanza ${clubLevel}+` };
  if (clubLevel !== 30) delete special[30];
  const facts = list.map(({ level, role }) => {
    const hex = role?.color ? `#${role.color.toString(16).padStart(6, '0')}` : '#6f7bff';
    const c = [hex, darker(hex)];
    return {
      icon: level === 5 ? 'link' : special[level]?.startsWith('Giornaliero') ? 'coin' : level === clubLevel ? 'lock' : 'star',
      colors: c, title: `Livello ${level}`, tag: { text: `+${fmt(level * bonus)} ⭐`.replace(' ⭐', ' STELLE'), colors: c },
      text: special[level] ?? `Nuovo ruolo e stanza vocale ${level}+`,
    };
  });
  const first = facts.slice(0, 6), rest = facts.slice(6, 12);
  const pages = [
    { colors: BLUE, heading: 'LIVELLO PER LIVELLO', factsHeading: 'OGNI TRAGUARDO: RUOLO COLORATO E STELLE', facts: first },
  ];
  if (rest.length) pages.push({ colors: BLUE, heading: 'LIVELLO PER LIVELLO', factsHeading: 'FINO AL 100', facts: rest, footer: 'Usa /rank per vedere a che livello sei' });
  return Promise.all(pages.map((p) => make(p)));
}

export async function freeCard(guild, member, make = verticalInfo) {
  const s = statusPerk(guild);
  const c = cfg().supporter;
  const role = supporterRole(guild);
  const has = member && role && member.roles.cache.has(role.id);
  const boosts = guild.premiumSubscriptionCount ?? 0;
  const facts = [
    { icon: 'star', colors: SKY, title: `Ruolo ${role?.name.replace(/^\S+・/, '') ?? 'supporter'}`, text: 'In evidenza nella lista dei membri' },
    { icon: 'link', colors: GREEN, title: 'Immagini e link in general', text: 'Anche prima del livello 5' },
    { icon: 'bars', colors: BLUE, title: `+${c.xp}% XP e +${c.daily}% stelle`, text: 'Sui livelli e sul /giornaliero' },
  ];
  if (!s.hasVanity) {
    facts.push({ icon: 'clock', colors: GOLD, title: 'In arrivo', text: `Si attiva quando Endless avrà ${VANITY_BOOSTS} boost e l'invito discord.gg/${s.code} (ora ${fmt(boosts)})` });
  }
  return make({
    colors: SKY, heading: 'VANTAGGI GRATIS',
    factsHeading: `METTI DISCORD.GG/${String(s.code).toUpperCase()} NEL TUO STATO`,
    facts,
    steps: ['Apri il tuo profilo', 'Stato personalizzato', `discord.gg/${s.code}`],
    stepsHeading: 'COME SI FA',
    footer: has ? 'Hai già il ruolo: grazie!' : s.ready ? 'Il bot se ne accorge da solo in pochi secondi' : 'Puoi già metterlo: appena si attiva, il ruolo arriva da solo',
  });
}

// ─── La guida ai perks ────────────────────────────────────────────────────

const EMOJI = {
  boost: { id: '1205287177164947556', name: 'ES_rotatingboost', animated: true, fallback: '🚀' },
  livelli: { id: '1205290166810574958', name: 'ES_Livelli', fallback: '📈' },
  gratis: { id: '1205290004990132244', name: 'ES_Free', fallback: '🎁' },
  guida: { id: '1205198900261289984', name: 'ES_Guida', fallback: '🔙' },
};
const emojiFor = (guild, key) => {
  const em = EMOJI[key];
  return guild.emojis?.cache?.has(em.id) ? { id: em.id, name: em.name, animated: Boolean(em.animated) } : em.fallback;
};

export const perksChannel = (guild) => {
  const id = cfg().guideChannel;
  return (id && guild.channels.cache.get(id)) || findText(guild, (n) => /・perks$/i.test(n)) || null;
};

const imageOf = (m) => [...(m.attachments?.values?.() ?? [])].find((a) => /^image\//.test(a.contentType ?? '') || /\.(png|jpe?g|webp)(\?|$)/i.test(a.url ?? a.name ?? ''));

// Una volta sola: salva le due grafiche del messaggio di prima.
export async function captureGuide(channel, botId) {
  const saved = JSON.parse((await loadFile('meta/perks-originali'))?.toString() ?? 'null');
  if (saved) return saved;
  const page = await channel.messages.fetch({ limit: 50 });
  const list = [...page.values()].filter((m) => m.author?.id !== botId && imageOf(m)).sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const one = list.find((m) => /perks_generali_1/i.test(imageOf(m).name ?? '')) ?? list[0];
  const two = list.find((m) => /perks_generali_2/i.test(imageOf(m).name ?? '')) ?? list.find((m) => m !== one);
  if (!one || !two) return { error: `nel canale ho trovato ${list.length} grafiche (ne servono 2)` };
  const out = { files: [], messages: [one.id, two.id] };
  for (const [k, m] of [one, two].entries()) {
    const res = await fetch(imageOf(m).url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { error: `grafica ${k + 1}: ${res.status}` };
    const file = `perks/guida-${k + 1}.png`;
    await saveFile(file, Buffer.from(await res.arrayBuffer()));
    out.files.push(file);
  }
  await saveFile('meta/perks-originali', Buffer.from(JSON.stringify(out)));
  return out;
}

// I thread di sempre (Boost, Livelli, Gratis): dentro ci vanno i vantaggi nuovi.
const THREAD_KEYS = ['boost', 'livelli', 'gratis'];
const LABELS = { boost: 'Boost', livelli: 'Livelli', gratis: 'Gratis' };
const THREAD_IDS = { boost: '1205286672368009298', livelli: '1205286616160280646', gratis: '1205286432780976239' };
const THREAD_NAMES = { boost: '🚀・vantaggi boost', livelli: '📈・vantaggi livelli', gratis: '🎁・vantaggi gratis' };
const CARDS = { boost: boostCard, livelli: async (g, m, make) => [await levelsCard(g, m, make), ...(await levelDetailCards(g, make))], gratis: freeCard };

async function findThread(guild, channel, key) {
  const id = cfg().threads?.[key] ?? THREAD_IDS[key];
  const t = id ? await guild.channels.fetch(id).catch(() => null) : null;
  if (t?.isThread?.()) return t;
  // se il thread non c'è più se ne crea uno nuovo nel canale perks
  return channel.threads.create({ name: THREAD_NAMES[key], autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: 'Guida perks: vantaggi' });
}

// Mette (o aggiorna) i vantaggi in ogni thread. La prima volta toglie i messaggi di prima.
export async function publishPerkThreads(guild, channel, backUrl) {
  const saved = cfg().threadPosts ?? {};
  const out = {};
  const ids = {};
  for (const key of THREAD_KEYS) {
    const thread = await findThread(guild, channel, key);
    ids[key] = thread.id;
    // prima solo i testi: le immagini si disegnano se qualcosa è cambiato
    const specs = [await CARDS[key](guild, null, (spec) => spec)].flat();
    const names = specs.map((_, k) => `vantaggi-${key}${k ? `-${k}` : ''}.png`);
    const components = [
      ...names.map((name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`))),
      ...(backUrl ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(backUrl).setLabel('Torna alla guida perks').setEmoji(emojiFor(guild, 'guida')))] : []),
    ];
    const version = createHash('sha1').update(seasonTag()).update('v2' + JSON.stringify([specs, components.map((c) => c.toJSON())])).digest('hex');
    const prev = saved[key];
    if (prev?.thread === thread.id && prev.version === version) {
      out[key] = prev;
      await backToTop(`perks-${key}`, thread, [prev.message]).catch(() => {});
      continue;
    }
    const pngs = [await CARDS[key](guild, null)].flat();
    if (thread.archived) await thread.setArchived(false).catch(() => {});
    const payload = { flags: MessageFlags.IsComponentsV2, components, files: pngs.map((b, k) => new AttachmentBuilder(b, { name: names[k] })) };
    let msg = prev?.thread === thread.id && prev.message ? await thread.messages.fetch(prev.message).catch((err) => { if (err.code === 10008) return null; throw err; }) : null;
    if (msg) msg = await msg.edit({ ...payload, attachments: [] });
    else {
      // i messaggi vecchi del bot lasciano il posto a quelli nuovi; quelli degli altri non si toccano
      const old = await thread.messages.fetch({ limit: 50 }).catch(() => null);
      for (const m of old?.values() ?? []) if (!m.system && m.author?.id === guild.client.user.id) await m.delete().catch(() => {});
      msg = await thread.send(payload);
    }
    await backToTop(`perks-${key}`, thread, [msg.id]).catch(() => {});
    await thread.setLocked(true).catch(() => {}); // si legge e basta
    out[key] = { thread: thread.id, message: msg.id, version };
  }
  updateSettings('freePerks', (v) => { v.threadPosts = out; v.threads = ids; });
  return ids;
}

export async function guidePayload(guild, originals, threads = {}) {
  const { guideLink } = await import('./colors.js');
  const back = await guideLink(guild);
  const buffers = await Promise.all(originals.files.map((f) => loadFile(f)));
  const names = ['perks.png', 'perks-vantaggi.png'];
  const galleries = names.map((n) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${n}`)));
  // i pulsanti portano ai thread di sempre, dove ci sono i vantaggi
  const url = (key) => `https://discord.com/channels/${guild.id}/${threads[key]}`;
  const row = new ActionRowBuilder().addComponents(
    ...THREAD_KEYS.filter((k) => threads[k]).map((k) => new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url(k)).setLabel(LABELS[k]).setEmoji(emojiFor(guild, k))),
    ...(back ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back.url).setLabel('Torna alla guida').setEmoji(back.emoji ?? emojiFor(guild, 'guida'))] : []),
  );
  const components = [...galleries, row];
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: buffers.map((b, k) => new AttachmentBuilder(b, { name: names[k] })),
    version: createHash('sha1').update(seasonTag()).update('v2' + JSON.stringify(components.map((x) => x.toJSON())) + buffers.map((b) => createHash('sha1').update(b).digest('hex')).join()).digest('hex'),
  };
}

export async function publishPerksGuide(guild, { force = false } = {}) {
  const channel = perksChannel(guild);
  if (!channel) return { skipped: 'canale ・perks non trovato' };
  const originals = await captureGuide(channel, guild.members.me.id);
  if (originals.error) return { skipped: `grafiche di prima non trovate: ${originals.error}` };
  const meta = JSON.parse((await loadFile('meta/perks-guida'))?.toString() ?? 'null');
  const known = (meta?.channel ?? cfg().guideChannel) === channel.id ? meta?.message ?? cfg().guideMessageId : null;
  // la guida è una sola: le copie in più se ne vanno
  const found = known || meta ? await findPanel(channel, known, 'perks.png') : { message: null, removed: 0 };
  const id = found.message?.id ?? null;
  const back = id ? `https://discord.com/channels/${guild.id}/${channel.id}/${id}` : null;
  const threads = await publishPerkThreads(guild, channel, back);
  const { version, ...payload } = await guidePayload(guild, originals, threads);
  const old = found.message;
  if (!force && old && meta?.version === version) {
    await backToTop('perks', channel, [old.id]);
    return { skipped: 'già aggiornata', channel: channel.name };
  }
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  let removed = 0;
  if (!old) {
    // la guida nuova c'è: via i due messaggi di prima (con i pulsanti ai thread)
    for (const mid of originals.messages) if (await channel.messages.delete(mid).then(() => true, () => false)) removed++;
  }
  updateSettings('freePerks', (v) => { v.guideChannel = channel.id; v.guideMessageId = msg.id; });
  // la prima volta il "Torna alla guida" dei thread non sapeva ancora dove puntare
  if (!back) await publishPerkThreads(guild, channel, `https://discord.com/channels/${guild.id}/${channel.id}/${msg.id}`);
  await saveFile('meta/perks-guida', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  await backToTop('perks', channel, [msg.id]);
  return { published: true, channel: channel.name, removed };
}
