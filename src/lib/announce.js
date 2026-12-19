// Annuncio del grande aggiornamento: tutto a immagini, con i pulsanti ai canali.
// Prima va in anteprima nel canale di prova ("haru-nero-lol"); quando l'owner
// dice ok si cambia `announce.channel` (e il ping) e il bot lo manda lì.
// Una volta mandato non si rimanda: se il testo cambia, si modifica sul posto.
import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText, channelUrl } from './channels.js';
import { verticalCover, verticalInfo } from './cards.js';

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
        { icon: 'lock', colors: PURPLE, title: 'Club privati', text: 'Chat e vocale solo per voi' },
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

export async function announcePayload(guild) {
  const cover = { logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Aggiornamento', icon: 'sparkle', colors: BLUE, lines: ['Il bot di Endless è tutto nuovo:', 'ecco cosa puoi fare da oggi'] };
  const list = pages();
  const images = await Promise.all([verticalCover(cover), ...list.map((p) => verticalInfo(p))]);
  const names = images.map((_, k) => (k === 0 ? 'aggiornamento.png' : `aggiornamento-${k}.png`));
  const buttons = links(guild);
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
    version: createHash('sha1').update('v1' + JSON.stringify([stable, list, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishAnnouncement(guild) {
  const c = cfg();
  if (!c.enabled) return { skipped: 'spento' };
  const channel = announceChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const key = `meta/annuncio-${c.id}-${channel.id}`;
  const meta = JSON.parse((await loadFile(key))?.toString() ?? 'null');
  const { version, ping, ...payload } = await announcePayload(guild);
  const old = meta?.message ? await channel.messages.fetch(meta.message).catch(() => null) : null;
  if (old && meta.version === version) return { skipped: 'già mandato', channel: channel.name };
  let msg;
  if (old) msg = await old.edit({ ...payload, attachments: [] });
  else {
    // il ping va in un messaggio a parte, sopra (nei Components V2 non c'è testo libero)
    if (ping) await channel.send({ content: '@everyone', allowedMentions: { parse: ['everyone'] } });
    msg = await channel.send(payload);
  }
  await saveFile(key, Buffer.from(JSON.stringify({ version, message: msg.id })));
  return { published: true, edited: Boolean(old), channel: channel.name };
}
