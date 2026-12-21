// Banner sotto ogni embed del bot, come i banner della Guida Turistica.
// Ogni messaggio con un embed riceve da solo l'immagine in fondo: chi scrive
// il codice può scegliere l'argomento con tag(embed, 'ban'), altrimenti esce
// il banner "Endless". Un embed che ha già un'immagine sua resta com'è; un
// messaggio con { banner: false } non ne riceve.
import { MessageFlags, MessageFlagsBitField, MessagePayload } from 'discord.js';
import { banner, loadLogo } from './cards.js';
import { seasonTag } from './season.js';

const BLUE = ['#6f7bff', '#4752e0'];
const RED = ['#ff6b8a', '#d9346a'];
const ORANGE = ['#ffb547', '#e2821b'];
const GREEN = ['#2fd5a0', '#159b74'];
const PURPLE = ['#a77bff', '#7344e0'];
const GREY = ['#8a90b8', '#3a3f5c'];
const GOLD = ['#ffdc73', '#e09a1f'];
const FIRE = ['#ffb03a', '#ff3d6e'];

export const TOPICS = {
  endless: { title: 'Endless', icon: 'sparkle', colors: BLUE, logo: true },
  ban: { title: 'Ban', icon: 'hammer', colors: RED },
  kick: { title: 'Espulsione', icon: 'door', colors: ORANGE },
  mute: { title: 'Mute', icon: 'micoff', colors: ORANGE },
  warn: { title: 'Avvertimento', icon: 'alert', colors: ORANGE },
  revoca: { title: 'Sanzione rimossa', icon: 'check', colors: GREEN },
  sicurezza: { title: 'Sicurezza', icon: 'shield', colors: GREEN },
  allarme: { title: 'Sicurezza', icon: 'shield', colors: RED },
  pulizia: { title: 'Pulizia', icon: 'chat', colors: BLUE },
  appelli: { title: 'Appelli', icon: 'mail', colors: BLUE },
  prigione: { title: 'Prigione', icon: 'lock', colors: PURPLE },
  regolamento: { title: 'Regolamento', icon: 'book', colors: BLUE },
  log: { title: 'Log', icon: 'doc', colors: GREY },
  stile: { title: 'Stile', icon: 'sparkle', colors: PURPLE },
  errore: { title: 'Attenzione', icon: 'alert', colors: RED },
  livelli: { title: 'Livelli', icon: 'bars', colors: ORANGE },
  stelle: { title: 'Stelle', icon: 'star', colors: GOLD },
  colori: { title: 'Colori', icon: 'drop', colors: PURPLE },
  test: { title: 'Modalità test', icon: 'sparkle', colors: GREY },
  ticket: { title: 'Ticket', icon: 'ticket', colors: ORANGE },
  supporto: { title: 'Supporto', icon: 'chat', colors: BLUE },
  segnalazione: { title: 'Segnalazione', icon: 'flag', colors: RED },
  partnership: { title: 'Partnership', icon: 'link', colors: GREEN },
  premi: { title: 'Premi', icon: 'gift', colors: GOLD },
  partner: { title: 'Partnership', icon: 'link', colors: GREEN },
  'partner-rimossa': { title: 'Partnership tolta', icon: 'link', colors: RED },
  streak: { title: 'Streak', icon: 'flame', colors: FIRE },
  vocale: { title: 'Vocale temporanea', icon: 'mic', colors: BLUE },
  account: { title: 'Il mio account', icon: 'card', colors: BLUE },
};

const PREFIX = 'attachment://banner-';
const cache = new Map();
let logo = null;

// Il logo del server nel banner "Endless" (si carica all'avvio).
export async function setBannerLogo(url) {
  const img = await loadLogo(url);
  if (img) { logo = img; for (const k of cache.keys()) if (k.startsWith('endless:')) cache.delete(k); }
}

function render(topic) {
  const key = `${topic}:${seasonTag()}`; // a Natale il banner ha la neve
  if (!cache.has(key)) {
    const t = TOPICS[topic] ?? TOPICS.endless;
    cache.set(key, banner({ ...t, logo: t.logo ? logo : null }));
  }
  return cache.get(key);
}

// Sceglie l'argomento del banner di un embed.
export function tag(embed, topic) {
  return embed.setImage(`${PREFIX}${TOPICS[topic] ? topic : 'endless'}.png`);
}

const imageOf = (embed) => (embed?.data ?? embed)?.image?.url ?? null;

function addBanner(options) {
  if (!options || options.banner === false || !Array.isArray(options.embeds) || !options.embeds.length) return;
  try { if (options.flags && new MessageFlagsBitField(options.flags).has(MessageFlags.IsComponentsV2)) return; } catch { /* flag strani: avanti */ }
  const last = options.embeds[options.embeds.length - 1];
  let url = imageOf(last);
  if (!url) {
    url = `${PREFIX}endless.png`;
    if (typeof last.setImage === 'function') last.setImage(url);
    else options.embeds[options.embeds.length - 1] = { ...last, image: { url } };
  }
  if (!url.startsWith(PREFIX)) return; // immagine sua: niente banner
  const name = url.slice('attachment://'.length);
  const files = options.files ?? [];
  if (files.some((f) => (f?.name ?? f?.data?.name) === name)) return;
  const topic = name.slice('banner-'.length, -'.png'.length);
  options.files = [...files, { attachment: render(topic), name }];
}

// Una volta sola, all'avvio: tutti i messaggi passano da qui prima di partire.
export function installBanners() {
  if (MessagePayload.prototype.__banners) return;
  const original = MessagePayload.prototype.resolveBody;
  MessagePayload.prototype.resolveBody = function resolveBody() {
    if (!this.body) {
      try { addBanner(this.options); } catch (err) { console.error('Banner:', err.message); }
    }
    return original.call(this);
  };
  MessagePayload.prototype.__banners = true;
}

// Il banner come file, per i messaggi a componenti (lì il gancio non passa).
export function bannerFile(topic) {
  const t = TOPICS[topic] ? topic : 'endless';
  return { attachment: render(t), name: `banner-${t}.png` };
}
