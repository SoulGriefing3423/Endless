// Annuncio del grande aggiornamento: tutto a immagini, con i pulsanti ai canali.
// Prima va in anteprima nel canale di prova ("haru-nero-lol"); quando l'owner
// dice ok si cambia `announce.channel` (e il ping) e il bot lo manda lì.
// Una volta mandato non si rimanda: se il testo cambia, si modifica sul posto.
import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, ThreadAutoArchiveDuration } from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText, channelUrl } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('announce');
const BLUE = ['#6f7bff', '#4752e0'];
const GREEN = ['#5ef0b0', '#1fae74'];
const GOLD = ['#ffe08a', '#e09a1f'];
const PINK = ['#ff8ad8', '#c42fa0'];
const RED = ['#ff6b8a', '#d9346a'];
const PURPLE = ['#a77bff', '#7344e0'];
const SKY = ['#7fd0ff', '#3498db'];
const ORANGE = ['#ffb547', '#e2821b'];

export function announceChannel(guild) {
  const id = cfg().channel;
  return (id && guild.channels.cache.get(id)) || findText(guild, (n) => /haru-nero/i.test(n)) || null;
}

export function pages() {
  const s = getSettings('streak').rewards;
  const days = Object.keys(s).slice(0, 4).join(', ');
  return [
    {
      colors: BLUE, heading: 'CRESCI IN ENDLESS',
      facts: [
        { icon: 'bars', colors: BLUE, title: 'Livelli', text: 'XP in chat e in vocale, ruoli fino al 100' },
        { icon: 'coin', colors: GOLD, title: 'Stelle', text: 'La moneta di Endless · /giornaliero' },
        { icon: 'flame', colors: ORANGE, title: 'Streak', text: `Premi a ${days} giorni di fila` },
        { icon: 'flag', colors: PINK, title: 'Classifica settimanale', text: 'Domenica alle 12 premi ai primi tre' },
        { icon: 'users', colors: SKY, title: 'Il mio account', text: 'La tua scheda con tutti i tuoi numeri' },
        { icon: 'drop', colors: PURPLE, title: 'Colori', text: '36 colori per il tuo nome' },
      ],
    },
    {
      colors: GREEN, heading: 'DIVERTITI',
      facts: [
        { icon: 'slot', colors: GREEN, title: 'Minigiochi', text: 'Slot, blackjack, dadi e altri · /gioca' },
        { icon: 'dice', colors: BLUE, title: 'Sfide', text: 'Sasso carta forbici e tris · /sfida' },
        { icon: 'check', colors: SKY, title: 'Counting', text: 'Contiamo insieme, con premi' },
        { icon: 'music', colors: PINK, title: 'Musica', text: 'YouTube in vocale · /play' },
        { icon: 'mic', colors: ORANGE, title: 'Vocali temporanee', text: 'Entra e crei la tua stanza' },
        { icon: 'lock', colors: PURPLE, title: 'Club privati', text: 'Una vocale privata tutta tua' },
      ],
    },
    {
      colors: GOLD, heading: 'VANTAGGI',
      facts: [
        { icon: 'star', colors: GOLD, title: 'Shop', text: 'Plus+, Premium e Titanium' },
        { icon: 'sparkle', colors: PURPLE, title: 'Comandi esclusivi', text: '/afk, /tema, /playlist, /badge…' },
        { icon: 'gift', colors: PINK, title: 'Boost', text: 'Più XP, più stelle e vocale riservata' },
        { icon: 'link', colors: SKY, title: 'Gratis', text: 'discord.gg/EndlessIT nello stato · presto' },
        { icon: 'book', colors: BLUE, title: 'Guida ai perks', text: 'Tutti i vantaggi nel canale perks' },
      ],
    },
    {
      colors: RED, heading: 'PIÙ ORDINE E SICUREZZA',
      facts: [
        { icon: 'ticket', colors: ORANGE, title: 'Ticket nuovi', text: 'Se sbagli tipo, lo cambi al volo' },
        { icon: 'link', colors: GREEN, title: 'Partnership automatiche', text: 'Il bot controlla invito e requisiti' },
        { icon: 'shield', colors: RED, title: 'Chat protetta', text: 'Anti-spam, filtro parole e truffe' },
        { icon: 'users', colors: BLUE, title: 'Candidature staff', text: 'Scegli il ruolo e candidati' },
        { icon: 'radar', colors: SKY, title: 'Dashboard', text: 'Profilo e colori anche dal sito' },
        { icon: 'doc', colors: PURPLE, title: 'Changelog', text: 'Ogni novità spiegata nel canale' },
      ],
    },
  ];
}

// ─── Il thread con tutte le novità, scritte per bene ───────────────────────

export function details() {
  const lv = getSettings('levels');
  const ec = getSettings('economy');
  const st = getSettings('streak');
  const w = getSettings('weekly');
  const g = getSettings('games');
  const shop = getSettings('shop').items;
  const fp = getSettings('freePerks');
  const cl = getSettings('clubs');
  const ct = getSettings('counting');
  const n = (x) => Number(x).toLocaleString('it-IT');
  const rewards = Object.entries(st.rewards).map(([d, s]) => `${d} giorni → ${n(s)} ⭐`).join(' · ');
  const tier = (k) => shop.find((t) => t.key === k) ?? {};
  return [
    { color: 0x6f7bff, title: '📈 Livelli', text: [
      `Ogni minuto in cui scrivi guadagni **${lv.xpMin}-${lv.xpMax} XP** (scrivere di più nello stesso minuto non serve). In vocale, con almeno un'altra persona e senza essere mutato, prendi **${lv.voiceXp} XP al minuto**.`,
      `Salendo arrivano i ruoli colorati di sempre, fino al livello 100:`,
      `> **Livello ${lv.mediaLevel}**: immagini, GIF, file e link in chat`,
      `> **Livello 10**: giornaliero +10%`,
      `> **Livello 50**: giornaliero doppio`,
      `A ogni livello nuovo ricevi anche stelle in regalo. Con **/rank** vedi i tuoi XP e la classifica.`,
    ] },
    { color: 0xffc94a, title: '⭐ Stelle', text: [
      `Le stelle sono la moneta di Endless. Ne prendi un po' con ogni messaggio che dà XP (${ec.perMessage.join('-')}) e ${ec.perVoiceMinute} al minuto in vocale.`,
      `> **/giornaliero**: ${ec.dailyMin}-${ec.dailyMax} stelle al giorno, che diventano il doppio dopo ${ec.streakDays} giorni di fila`,
      `> **/paga**: regala stelle a qualcuno (fino a ${n(ec.payDailyLimit)} al giorno)`,
      `> **/stelle**: il tuo saldo e la classifica`,
      `Le stelle servono per i giochi e per comprare i gradi nello shop.`,
    ] },
    { color: 0xff7a3d, title: '🔥 Streak', text: [
      `Scrivi almeno un messaggio al giorno e la tua fiamma cresce. Ogni giorno ricevi stelle (da ${st.dailyBase} fino a ${st.dailyMax}) e ai traguardi arrivano premi grandi:`,
      `> ${rewards}`,
      `Hai fino a ${st.freezeMax} **protezioni**: salvano la streak se salti un giorno. Da ${st.fireDays} giorni ricevi il ruolo **Streak di Fuoco**, da ${st.legendDays} **Streak Leggendaria**. Se te ne dimentichi, la sera arriva un promemoria. Tutto con **/streak**.`,
    ] },
    { color: 0xff8ad8, title: '🏆 Classifica settimanale', text: [
      `Ogni **domenica alle 12** il bot premia chi è stato più attivo nella settimana (lo staff non partecipa):`,
      `> 🥇 ${n(w.prize1)} ⭐ e +${w.boost1}% XP per una settimana`,
      `> 🥈 ${n(w.prize2)} ⭐ e +${w.boost2}% XP`,
      `> 🥉 ${n(w.prize3)} ⭐ e +${w.boost3}% XP`,
      `I tre vincitori ricevono anche il ruolo della settimana.`,
    ] },
    { color: 0x2fd5a0, title: '🎰 Minigiochi e sfide', text: [
      `Nel canale dei giochi premi un pulsante e si apre un **tavolo tutto tuo** (un thread privato). Si gioca con le stelle, da ${n(g.minBet)} a ${n(g.maxBet)} a partita:`,
      `> 🪙 **Moneta**: testa o croce, se indovini raddoppi`,
      `> 🎲 **Dadi**: due dadi a testa contro il banco`,
      `> 🎰 **Slot**: tre simboli uguali, fino a 100 volte la puntata`,
      `> 🃏 **Blackjack**: arriva più vicino a 21 del banco`,
      `Con **/sfida** giochi a sasso carta forbici o a tris contro un amico, anche puntando stelle. E ogni tanto in general compare un **forziere**: chi lo apre per primo vince fino a ${g.drop.max} stelle.`,
    ] },
    { color: 0x3498db, title: '💯 Counting', text: [
      `Nel canale counting si conta insieme: ognuno scrive il numero dopo, mai due volte di fila. Valgono anche i calcoli (per 100: \`5*20\` o \`200:2\`).`,
      `Se qualcuno sbaglia si riparte da 1, a meno che il server abbia un **salvataggio**: se ne guadagna uno ogni ${ct.saveEvery} numeri (massimo ${ct.maxSaves}). Chi scrive ogni ${ct.milestone} riceve **${ct.milestoneStars} ⭐**, chi batte il record del server **${ct.recordStars} ⭐**. Statistiche e classifica con i pulsanti nel canale o con **/counting**.`,
    ] },
    { color: 0xa77bff, title: '🎧 Musica, vocali e club', text: [
      `> 🎵 **/play**: musica da YouTube nella tua vocale, con la coda e i pulsanti per saltare e fermare`,
      `> 🔊 **Vocali temporanee**: entra in una vocale "Crea…" e il bot ti fa una stanza tutta tua, che sparisce quando si svuota`,
      `> 🔐 **Club privati**: una vocale privata che resta anche vuota, con nome, inviti e limite decisi da te (dal livello ${cl.minLevel} o con Endless Titanium)`,
    ] },
    { color: 0xffe08a, title: '💎 Shop e gradi', text: [
      `Nel canale shop si comprano i gradi con le stelle. I gradi si sommano: chi ha Titanium ha anche tutto quello di Premium e Plus+.`,
      `> **Endless Plus+** · ${n(tier('plus').price)} ⭐: +${tier('plus').xp}% XP e stelle, **/nick**, **/afk**, **/promemoria**, **/playnext**`,
      `> **Endless Premium** · ${n(tier('premium').price)} ⭐: +${tier('premium').xp}%, colori esclusivi con **/colore**, **/tema**, **/playlist**, **/salvastreak**, soundboard in vocale`,
      `> **Endless Titanium** · ${n(tier('titanium').price)} ⭐: +${tier('titanium').xp}%, ruolo personale con **/ruolo**, **/giveaway**, **/badge**, **/dj**, club potenziato e un salotto riservato`,
      `I gradi danno anche puntate più alte nei giochi e protezioni in più per la streak.`,
    ] },
    { color: 0xf47fff, title: '🧼 Perks: boost e vantaggi gratis', text: [
      `Nel canale perks i pulsanti **Boost**, **Livelli** e **Gratis** portano ai thread con tutti i vantaggi, aggiornati.`,
      `> 🚀 **Boost**: chi boosta riceve da solo il ruolo booster, +${fp.booster.xp}% XP, +${fp.booster.daily}% stelle e la vocale riservata`,
      `> 💠 **Gratis** (in arrivo): metti **discord.gg/${fp.vanity}** nel tuo stato e ricevi il ruolo supporter, immagini e link in general, +${fp.supporter.xp}% XP e +${fp.supporter.daily}% stelle. Si attiva quando Endless avrà l'invito personalizzato`,
    ] },
    { color: 0xffb547, title: '🎫 Ticket e partnership', text: [
      `I ticket ora sono di quattro tipi: **supporto**, **segnalazione**, **partnership** e **premi**. Se scrivi nel tipo sbagliato il bot se ne accorge e ti propone di cambiarlo, e puoi farlo anche tu con un tasto. Alla fine puoi votare com'è andata.`,
      `Per le **partnership** basta mandare la descrizione con l'invito: il bot ti manda subito la nostra, controlla da solo invito e requisiti, e lo staff pubblica con un tasto. Gli @everyone e @here diventano il ping giusto per il livello.`,
    ] },
    { color: 0xff6b8a, title: '🛡️ Chat più sicura', text: [
      `Il bot tiene d'occhio la chat al posto vostro: chi fa flood, manda messaggi uguali o tagga troppo prima viene avvisato, poi mutato per un tempo che cresce. Toglie i link truffa e gli inviti di altri server, filtra le parole vietate e, se la chat esplode, mette da solo un po' di slowmode.`,
      `Chi è nuovo e non può ancora mandare immagini riceve un avviso con quanto manca al livello ${lv.mediaLevel}.`,
    ] },
    { color: 0x8a90b8, title: '✨ E poi', text: [
      `> 👤 **Il mio account**: la tua scheda con livello, stelle, streak, giochi e distintivi`,
      `> 🎨 **Colori**: 36 colori per il tuo nome, da un menu`,
      `> 📜 **Candidature staff**: scegli il ruolo e compila il modulo`,
      `> 🌐 **Dashboard**: profilo, colori e classifiche anche dal sito`,
      `> 📬 **Changelog**: ogni novità del bot spiegata nel canale changelog`,
    ] },
  ];
}

// Gli embed, divisi in messaggi da al massimo 6000 caratteri (e 10 embed).
export function detailPayloads() {
  const out = [];
  let cur = [], size = 0;
  for (const d of details()) {
    const desc = d.text.join('\n');
    const len = d.title.length + desc.length;
    if (cur.length && (size + len > 5500 || cur.length >= 10)) { out.push(cur); cur = []; size = 0; }
    cur.push(new EmbedBuilder().setColor(d.color).setTitle(d.title).setDescription(desc.slice(0, 4000)));
    size += len;
  }
  if (cur.length) out.push(cur);
  return out.map((embeds) => ({ embeds, allowedMentions: { parse: [] } }));
}

// I canali da raggiungere con un tasto (solo quelli che ci sono).
function links(guild) {
  const want = [
    ['Giochi', '🎰', (n) => /・giochi$/i.test(n)],
    ['Shop', '⭐', (n) => /・shop$/i.test(n)],
    ['Perks', '🧼', (n) => /・perks$/i.test(n)],
    ['Counting', '💯', (n) => /counting$/i.test(n)],
    ['Ticket', '🎫', (n) => /・ticket$/i.test(n)],
  ];
  return want.map(([label, emoji, test]) => [label, emoji, findText(guild, test)]).filter(([, , ch]) => ch)
    .map(([label, emoji, ch]) => new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, ch)).setLabel(label).setEmoji(emoji));
}

export async function announcePayload(guild, threadUrl = null, { draw = true } = {}) {
  const cover = { logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Aggiornamento', icon: 'sparkle', mascot: 'annuncio', look: COVER_LOOK, colors: BLUE, lines: ['Il bot di Endless è tutto nuovo:', 'ecco cosa puoi fare da oggi'] };
  const list = pages();
  const images = await drawAll(draw, () => [verticalCover(cover), ...list.map((p) => verticalInfo(p))], list.length + 1);
  const names = images.map((_, k) => (k === 0 ? 'aggiornamento.png' : `aggiornamento-${k}.png`));
  const buttons = links(guild);
  if (threadUrl) buttons.unshift(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(threadUrl).setLabel('Tutte le novità').setEmoji('📋'));
  const ping = cfg().ping;
  const components = [
    ...names.map((n) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${n}`))),
    ...(buttons.length ? [new ActionRowBuilder().addComponents(buttons.slice(0, 5))] : []),
  ];
  const { logo, ...stable } = cover;
  return {
    flags: MessageFlags.IsComponentsV2,
    components,
    files: images.map((b, k) => new AttachmentBuilder(b, { name: names[k] })),
    allowedMentions: { parse: ping ? ['everyone'] : [] },
    ping,
    version: createHash('sha1').update(seasonTag()).update('v2' + JSON.stringify([stable, list, details(), components.map((c) => c.toJSON())])).digest('hex'),
  };
}

// Il thread sotto l'annuncio: lo crea la prima volta, poi aggiorna i messaggi.
async function ensureThread(guild, msg, meta) {
  let thread = meta?.thread ? await guild.channels.fetch(meta.thread).catch(() => null) : null;
  if (!thread) {
    thread = msg.hasThread ? msg.thread : await msg.startThread({ name: '📋・Tutte le novità', autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: 'Annuncio: le novità per bene' });
  }
  if (thread.archived) await thread.setArchived(false).catch(() => {});
  const payloads = detailPayloads();
  const old = (await Promise.all((meta?.details ?? []).map((id) => thread.messages.fetch(id).catch(() => null))));
  const ids = [];
  if (old.length === payloads.length && old.every(Boolean)) {
    for (const [k, m] of old.entries()) ids.push((await m.edit(payloads[k])).id);
  } else {
    for (const m of old.filter(Boolean)) await m.delete().catch(() => {});
    for (const p of payloads) ids.push((await thread.send(p)).id);
  }
  await thread.setLocked(true).catch(() => {}); // si legge e basta
  return { thread, ids };
}

export async function publishAnnouncement(guild) {
  const c = cfg();
  if (!c.enabled) return { skipped: 'spento' };
  const channel = announceChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const key = `meta/annuncio-${c.id}-${channel.id}`;
  const meta = JSON.parse((await loadFile(key))?.toString() ?? 'null');
  const old = meta?.message ? await channel.messages.fetch(meta.message).catch(() => null) : null;
  const known = old && meta.thread ? `https://discord.com/channels/${guild.id}/${meta.thread}` : null;
  const { version } = await announcePayload(guild, known ?? 'https://discord.com', { draw: false });
  const top = `annuncio-${c.id}-${channel.id}`;
  if (old && meta.version === version && meta.thread) {
    await backToTop(top, channel, [old.id]);
    return { skipped: 'già mandato', channel: channel.name };
  }

  let msg = old;
  if (!msg) {
    const { version: _v, ping, ...first } = await announcePayload(guild);
    // il ping va in un messaggio a parte, sopra (nei Components V2 non c'è testo libero)
    if (ping) await channel.send({ content: '@everyone', allowedMentions: { parse: ['everyone'] } });
    msg = await channel.send(first);
  }
  const { thread, ids } = await ensureThread(guild, msg, old ? meta : null);
  const { version: v, ping: _p, ...payload } = await announcePayload(guild, `https://discord.com/channels/${guild.id}/${thread.id}`);
  await msg.edit({ ...payload, attachments: [] });
  await saveFile(key, Buffer.from(JSON.stringify({ version: v, message: msg.id, thread: thread.id, details: ids })));
  await backToTop(top, channel, [msg.id]);
  return { published: true, edited: Boolean(old), channel: channel.name, details: ids.length };
}
