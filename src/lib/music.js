// Musica da YouTube nelle vocali.
// - /play cerca su YouTube (nome della canzone o link, anche playlist) e
//   mette in coda; il bot entra nella tua vocale.
// - Nella chat della vocale c'è la scheda "In riproduzione" (immagine) con i
//   pulsanti: pausa, salta, stop, ripeti, mescola, coda.
// - L'audio arriva da yt-dlp già in Opus e passa a Discord senza essere
//   ricodificato: pochissima CPU, va bene anche sul piano gratuito di Render.
// - Il bot esce da solo dopo 3 minuti senza musica o 1 minuto da solo.
import {
  AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus,
  createAudioPlayer, createAudioResource, entersState, joinVoiceChannel,
} from '@discordjs/voice';
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, PermissionFlagsBits as P,
} from 'discord.js';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { musicCard, musicClock, verticalInfo } from './cards.js';
import { hasTier } from './shop.js';
import { isTester } from './testmode.js';
import ffmpegPath from 'ffmpeg-static';

const FFMPEG = process.env.FFMPEG_PATH || ffmpegPath || 'ffmpeg';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BIN_DIR = path.join(ROOT, 'data', 'bin');
const BIN = path.join(BIN_DIR, 'yt-dlp');
const COOKIES = path.join(ROOT, 'data', 'yt-cookies.txt');
const MUSIC = ['#ff5f6d', '#c2185b'];

// Errore con un testo da mostrare all'utente così com'è (detail: il motivo tecnico, solo per l'owner).
export class Oops extends Error {
  constructor(message, detail = null) { super(message); this.detail = detail; }
}
// Niente attese infinite: se qualcosa non finisce entro ms, si va avanti con un errore.
export const withTimeout = (promise, ms, what) => Promise.race([
  promise, new Promise((_, reject) => { setTimeout(() => reject(new Error(`${what}: timed out`)), ms); }),
]);
// La riga utile di un errore di yt-dlp (quella con ERROR, se c'è).
export const errLine = (text = '') => {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  return (lines.find((l) => /ERROR/.test(l)) ?? lines.at(-1) ?? '').slice(0, 300);
};

const MAX_QUEUE = 100;
const MAX_PLAYLIST = 50;
const MAX_SECONDS = 3 * 3600;
const IDLE_MS = 3 * 60_000; // coda finita: esce dopo 3 minuti
const ALONE_MS = 60_000; // nessuno in vocale: esce dopo 1 minuto

// ─── yt-dlp: lo scarichiamo da solo (sempre l'ultima versione) ────────────

let binReady = null;
export function ensureYtDlp() {
  binReady ??= (async () => {
    if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
    const fresh = existsSync(BIN) && Date.now() - statSync(BIN).mtimeMs < 3 * 86_400_000;
    if (fresh) return BIN;
    const file = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
    const res = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${file}`, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) { if (existsSync(BIN)) return BIN; throw new Error(`download yt-dlp: HTTP ${res.status}`); }
    mkdirSync(BIN_DIR, { recursive: true });
    writeFileSync(`${BIN}.tmp`, Buffer.from(await res.arrayBuffer()));
    chmodSync(`${BIN}.tmp`, 0o755);
    renameSync(`${BIN}.tmp`, BIN);
    return BIN;
  })().catch((err) => { binReady = null; throw err; });
  return binReady;
}

// Se YouTube blocca il server ("conferma di non essere un bot") si possono
// mettere i cookie di un account YouTube in YTDLP_COOKIES (formato Netscape).
function baseArgs() {
  // tempi corti: se YouTube non risponde si sa subito, invece di aspettare in silenzio
  const args = ['--ignore-config', '--js-runtimes', `node:${process.execPath}`, '--socket-timeout', '10', '--retries', '2', '--extractor-retries', '1'];
  const source = cookieSource();
  if (source) {
    // copia scrivibile: yt-dlp ci salva i cookie aggiornati da YouTube
    if (!existsSync(COOKIES)) { mkdirSync(path.dirname(COOKIES), { recursive: true }); writeFileSync(COOKIES, source, { mode: 0o600 }); }
    args.push('--cookies', COOKIES);
  }
  args.push('--extractor-args', `youtube:player_client=${CLIENTS[clientSet]}`);
  return args;
}

// Da Render il client "tv_samsung" di YouTube a volte non risponde: si parte senza,
// e se YouTube non risponde si passa al gruppo di client successivo (e ci si resta).
const CLIENTS = ['default,-tv_samsung', 'web_safari,mweb', 'default'];
let clientSet = 0;
const nextClients = () => { clientSet = (clientSet + 1) % CLIENTS.length; };

// Stato dei cookie, per il dettaglio tecnico: yt-dlp li usa solo se c'è il login (LOGIN_INFO).
// I cookie arrivano dalla variabile YTDLP_COOKIES oppure da un "Secret File" di Render
// (/etc/secrets/cookies.txt o yt-cookies.txt), che è più comodo per un testo lungo.
const SECRET_FILES = ['/etc/secrets/cookies.txt', '/etc/secrets/yt-cookies.txt', '/etc/secrets/youtube-cookies.txt'];
function cookieSource() {
  if (process.env.YTDLP_COOKIES?.trim()) return process.env.YTDLP_COOKIES.replace(/\\n/g, '\n');
  for (const f of SECRET_FILES) { try { const t = readFileSync(f, 'utf8'); if (t.trim()) return t; } catch { /* non c'è */ } }
  return null;
}
export function cookieStatus() {
  const source = cookieSource();
  if (!source) return 'cookie: non impostati';
  const has = (text) => /\tLOGIN_INFO\t/.test(text) && /\t(SAPISID|__Secure-[13]PAPISID)\t/.test(text);
  if (!has(source)) return 'cookie: senza login (manca LOGIN_INFO)';
  let now = '';
  try { now = readFileSync(COOKIES, 'utf8'); } catch { return 'cookie: ok'; }
  return has(now) ? 'cookie: ok' : 'cookie: login scaduto (YouTube li ha cambiati)';
}
export const clientsInUse = () => CLIENTS[clientSet];

// Traduce gli errori di yt-dlp in qualcosa di comprensibile.
export function explain(full = '') {
  // conta la riga con ERROR (i tentativi falliti prima possono parlare di "timed out")
  const text = errLine(full) || full;
  if (/failed to extract any player response|sign in to confirm/i.test(text)) return 'YouTube sta bloccando il server del bot: serve accedere con i cookie di un account (lo sistema lo staff).';
  if (/confirm you.?re not a bot/i.test(text)) return 'YouTube sta bloccando il server del bot. Riprova tra un po\'.';
  if (/private video|video is private/i.test(text)) return 'Il video è privato.';
  if (/requested format is not available/i.test(text)) return 'Questo video non ha un audio che posso riprodurre.';
  if (/age.restrict|confirm your age|inappropriate/i.test(text)) return 'Il video è vietato ai minori: non si può riprodurre.';
  if (/video (is )?(not available|unavailable)|has been removed|terminated/i.test(text)) return 'Il video non è disponibile.';
  if (/timed out|timeout/i.test(text)) return 'YouTube non ha risposto in tempo. Riprova.';
  return 'Qualcosa non va con YouTube: riprova tra poco o prova un altro video.';
}

async function ytdlp(args, timeout = 40_000) {
  const bin = await ensureYtDlp();
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, [...baseArgs(), ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    // a tempo scaduto si dice anche dove si era fermato (l'ultima riga di yt-dlp)
    const timer = setTimeout(() => { proc.kill('SIGKILL'); nextClients(); reject(new Error(`timed out${err.trim() ? ` · ${err.trim().split('\n').at(-1).slice(0, 200)}` : ''}`)); }, timeout);
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
    proc.on('close', (code) => { clearTimeout(timer); if (code === 0) resolve({ out, err }); else reject(new Error(err.trim() || `yt-dlp: codice ${code}`)); });
  });
}

// ─── Cercare ──────────────────────────────────────────────────────────────

const YT = /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i;
const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const toTrack = (v, member) => ({
  id: v.id, title: v.title ?? 'Senza titolo', author: v.channel ?? v.uploader ?? '', duration: Number(v.duration) || 0,
  url: `https://www.youtube.com/watch?v=${v.id}`, thumb: thumb(v.id), by: member.displayName, byId: member.id,
});

// Restituisce { tracks, skipped } oppure lancia un errore con un testo leggibile.
// Se YouTube blocca il server, la canzone si cerca su SoundCloud.
export async function resolve(query, member) {
  const q = query.trim();
  const isUrl = /^https?:\/\//i.test(q);
  if (isUrl && SC.test(q)) return resolveSoundCloud(q, member, { direct: true });
  if (isUrl && !YT.test(q)) throw new Oops('Incolla un link di YouTube o SoundCloud, oppure scrivi il nome della canzone.');
  if (!youtubeBlocked()) {
    try { return await resolveYoutube(q, member, isUrl); } catch (err) { if (!err.blocked) throw err; markBlocked(); }
  }
  return resolveSoundCloud(q, member, { isUrl });
}

async function resolveYoutube(q, member, isUrl) {
  const playlist = isUrl && /[?&]list=/.test(q) && !/[?&]v=|youtu\.be\//.test(q);
  const args = ['-J', '--flat-playlist', '--playlist-end', String(MAX_PLAYLIST)];
  if (isUrl && !playlist) args.push('--no-playlist');
  args.push('--verbose'); // se si blocca, l'ultima riga dice dove
  args.push(isUrl ? q : `ytsearch5:${q}`);
  let info; let warn = '';
  const tech = (text) => `${errLine(text)} · ${cookieStatus()} · client: ${clientsInUse()}`;
  const fail = (text) => {
    console.error('Musica (ricerca):', tech(text));
    return Object.assign(new Oops(explain(text), tech(text)), { blocked: BLOCK_RE.test(errLine(text) || text) });
  };
  try {
    const r = await ytdlp(args, 30_000);
    warn = r.err; info = JSON.parse(r.out);
  } catch (err) { throw fail(err.message); }
  let list = info.entries ? info.entries.filter(Boolean) : [info];
  if (!isUrl) list = list.slice(0, 5); // la ricerca: il primo risultato adatto
  const ok = (v) => v?.id && v.live_status !== 'is_live' && v.live_status !== 'is_upcoming' && !(Number(v.duration) > MAX_SECONDS);
  const good = list.filter(ok);
  // la ricerca può "riuscire" vuota quando YouTube risponde con un errore
  if (!good.length && /ERROR/.test(warn)) throw fail(warn);
  const tracks = (isUrl ? good : good.slice(0, 1)).map((v) => toTrack(v, member));
  return { tracks, skipped: isUrl ? list.length - good.length : 0, playlist: playlist ? info.title ?? 'Playlist' : null };
}

// ─── Ripiego su SoundCloud ────────────────────────────────────────────────
// Da Render YouTube a volte blocca il server (anche con i cookie). Quando succede
// il bot lo ricorda per 30 minuti e nel frattempo cerca le canzoni su SoundCloud.

const SC = /^https?:\/\/(www\.|m\.|on\.)?soundcloud\.com\//i;
const BLOCK_RE = /failed to extract any player response|confirm you.?re not a bot|sign in to confirm|timed out|HTTP Error 403|HTTP Error 429/i;
let ytBlockedUntil = 0;
export const youtubeBlocked = () => Date.now() < ytBlockedUntil;
const markBlocked = () => { ytBlockedUntil = Date.now() + 30 * 60_000; };
export const isSoundCloud = (t) => t?.source === 'sc' || SC.test(t?.url ?? '');

// Il titolo di un video di YouTube senza passare dal lettore (che è quello bloccato).
async function youtubeTitle(url) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return null;
  const j = await res.json().catch(() => null);
  return j?.title ? { title: j.title, author: j.author_name ?? '' } : null;
}

// Toglie dal titolo le parti che su SoundCloud non ci sono ("(Official Video)", "[Lyrics]"…).
const cleanTitle = (t) => String(t ?? '')
  .replace(/[([][^)\]]*(official|video|lyric|testo|audio|visuali[sz]er|clip|hd|4k|mv)[^)\]]*[)\]]/gi, '')
  .replace(/\s*[|｜].*$/, '').replace(/\s{2,}/g, ' ').trim();

const scTrack = (v, member) => ({
  id: `sc-${v.id}`, title: v.title ?? 'Senza titolo', author: `${v.uploader ?? 'SoundCloud'} · SoundCloud`, duration: Number(v.duration) || 0,
  url: v.webpage_url ?? v.original_url ?? v.url, thumb: v.thumbnail ?? null, by: member?.displayName, byId: member?.id, source: 'sc',
});

// Il primo risultato adatto su SoundCloud (niente anteprime da 30 secondi né tracce troppo lunghe).
async function soundcloudSearch(text, member) {
  const r = await ytdlp(['-J', `scsearch3:${text}`], 40_000);
  const info = JSON.parse(r.out);
  const list = (info.entries ?? [info]).filter(Boolean);
  const v = list.find((x) => Number(x.duration) > 35 && Number(x.duration) <= MAX_SECONDS) ?? null;
  return v ? scTrack(v, member) : null;
}

async function resolveSoundCloud(q, member, { isUrl = false, direct = false } = {}) {
  const tech = (text) => `SoundCloud: ${errLine(text)}`;
  try {
    if (direct) {
      const r = await ytdlp(['-J', '--no-playlist', q], 40_000);
      const v = JSON.parse(r.out);
      return { tracks: [scTrack(v, member)], skipped: 0, playlist: null, via: 'soundcloud' };
    }
    let text = q;
    if (isUrl) {
      if (/[?&]list=/.test(q) && !/[?&]v=|youtu\.be\//.test(q)) throw new Oops('YouTube in questo momento blocca il bot e le playlist di YouTube non vanno: scrivi il nome della canzone.');
      const yt = await youtubeTitle(q);
      if (!yt) throw new Oops('YouTube in questo momento blocca il bot e non riesco a leggere quel link: scrivi il nome della canzone.');
      text = yt.title;
    }
    const t = await soundcloudSearch(cleanTitle(text) || text, member);
    if (!t) throw new Oops('YouTube in questo momento blocca il bot e su SoundCloud non ho trovato questa canzone.');
    return { tracks: [t], skipped: 0, playlist: null, via: 'soundcloud' };
  } catch (err) {
    if (err instanceof Oops) throw err;
    console.error('Musica (SoundCloud):', tech(err.message));
    throw new Oops('Non riesco a trovare la canzone né su YouTube né su SoundCloud. Riprova tra poco.', tech(err.message));
  }
}

// ─── Le sessioni (una per server) ─────────────────────────────────────────

const sessions = new Map();
const connecting = new Map();
export const sessionOf = (guildId) => sessions.get(guildId) ?? null;

const humans = (channel) => channel?.members.filter((m) => !m.user.bot).size ?? 0;
const elapsedOf = (s) => (s.startedAt ? (((s.pausedAt ?? Date.now()) - s.startedAt - s.pausedTotal) / 1000) : 0);

function canUse(vc) {
  const me = vc.guild.members.me;
  const perms = vc.permissionsFor(me);
  if (!perms?.has(P.ViewChannel) || !perms.has(P.Connect)) return 'Non posso entrare nella tua vocale.';
  if (!perms.has(P.Speak)) return 'Nella tua vocale non ho il permesso di parlare.';
  if (vc.userLimit && vc.members.size >= vc.userLimit && !perms.has(P.MoveMembers)) return 'La tua vocale è piena.';
  return null;
}

async function connect(vc, fallbackText) {
  const guild = vc.guild;
  const conn = joinVoiceChannel({ channelId: vc.id, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
  try { await entersState(conn, VoiceConnectionStatus.Ready, 20_000); } catch {
    conn.destroy(); throw new Oops('Non riesco a collegarmi alla vocale. Riprova tra poco.');
  }
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
  conn.subscribe(player);
  const s = {
    guild, conn, player, channel: vc, fallbackText, queue: [], current: null, loop: 'off', panel: null, panelChannel: null,
    proc: null, startedAt: null, pausedAt: null, pausedTotal: 0, skipped: false, failures: 0, idleTimer: null, aloneSince: null,
    chain: Promise.resolve(), ended: false,
  };
  sessions.set(guild.id, s);
  player.on(AudioPlayerStatus.Idle, () => { onEnd(s).catch((err) => console.error('Musica:', err.message)); });
  player.on('error', (err) => { s.lastError = err.message; });
  conn.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([entersState(conn, VoiceConnectionStatus.Signalling, 5_000), entersState(conn, VoiceConnectionStatus.Connecting, 5_000)]);
    } catch { await destroy(s, 'Il bot è stato scollegato dalla vocale.'); }
  });
  conn.on(VoiceConnectionStatus.Destroyed, () => { if (!s.ended) destroy(s).catch(() => {}); });
  s.watch = setInterval(() => {
    const now = guild.members.me?.voice.channel;
    if (now && now.id !== s.channel.id) s.channel = now; // spostato da qualcuno
    if (humans(s.channel) === 0) {
      s.aloneSince ??= Date.now();
      if (Date.now() - s.aloneSince > ALONE_MS) destroy(s, 'Sono rimasto da solo in vocale, quindi sono uscito.').catch(() => {});
    } else s.aloneSince = null;
  }, 15_000);
  s.watch.unref?.();
  return s;
}

// Avvia yt-dlp per una canzone: da YouTube l'audio esce già in Opus (WebM);
// da SoundCloud passa da ffmpeg, che lo trasforma in Opus (Ogg) per Discord.
async function startStream(s, track) {
  if (!isSoundCloud(track) && youtubeBlocked()) {
    // YouTube blocca il server: la stessa canzone da SoundCloud
    const alt = await soundcloudSearch(cleanTitle(track.title) || track.title, null);
    if (!alt) throw new Error('YouTube blocca il server e su SoundCloud non ho trovato questa canzone');
    Object.assign(track, { url: alt.url, title: alt.title, author: alt.author, thumb: alt.thumb ?? track.thumb, duration: alt.duration || track.duration, source: 'sc' });
  }
  if (isSoundCloud(track)) return startSoundCloud(track);
  return ensureYtDlp().then((bin) => {
    const proc = spawn(bin, [...baseArgs(), '-f', 'bestaudio[ext=webm][acodec=opus]/bestaudio[acodec=opus]', '--no-part', '--quiet',
      '--http-chunk-size', '2M', '--retries', '5', '-o', '-', track.url], { stdio: ['ignore', 'pipe', 'pipe'] });
    const buffer = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
    proc.stdout.pipe(buffer);
    proc.stdout.on('error', () => {});
    buffer.on('error', () => {});
    proc.err = '';
    proc.stderr.on('data', (d) => { proc.err = (proc.err + d).slice(-4000); });
    proc.done = new Promise((r) => proc.on('close', (code) => r(code)));
    proc.on('error', (err) => { proc.err += err.message; buffer.end(); });
    proc.inputType = StreamType.WebmOpus;
    return { proc, stream: buffer };
  });
}

async function startSoundCloud(track) {
  const bin = await ensureYtDlp();
  const yt = spawn(bin, ['--ignore-config', '--socket-timeout', '10', '-f', 'bestaudio[protocol=http]/bestaudio', '--no-part', '--quiet', '-o', '-', track.url],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-vn', '-c:a', 'libopus', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-f', 'ogg', 'pipe:1'],
    { stdio: ['pipe', 'pipe', 'pipe'] });
  yt.stdout.pipe(ff.stdin);
  for (const st of [yt.stdout, ff.stdin, ff.stdout]) st.on('error', () => {});
  const buffer = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
  buffer.on('error', () => {});
  ff.stdout.pipe(buffer);
  ff.err = '';
  const add = (d) => { ff.err = (ff.err + d).slice(-4000); };
  yt.stderr.on('data', add); ff.stderr.on('data', add);
  const ytDone = new Promise((r) => yt.on('close', (code) => r(code)));
  const ffDone = new Promise((r) => ff.on('close', (code) => r(code)));
  ff.done = Promise.all([ytDone, ffDone]).then(([a, b]) => a || b);
  for (const p of [yt, ff]) p.on('error', (err) => { add(err.message); buffer.end(); });
  const kill = ff.kill.bind(ff);
  ff.kill = (sig) => { if (yt.exitCode === null) yt.kill(sig); return kill(sig); };
  ff.inputType = StreamType.OggOpus;
  return { proc: ff, stream: buffer };
}

function killProc(s) {
  if (s.proc && s.proc.exitCode === null) s.proc.kill('SIGKILL');
  s.proc = null;
}

async function playNext(s) {
  killProc(s);
  const prev = s.current;
  if (prev && !s.dropCurrent) {
    if (!s.skipped && s.loop === 'one') s.queue.unshift(prev);
    else if (s.loop === 'all') s.queue.push(prev);
  }
  s.skipped = false; s.dropCurrent = false;
  s.current = s.queue.shift() ?? null;
  s.startedAt = null; s.pausedAt = null; s.pausedTotal = 0;
  if (!s.current) {
    await refreshPanel(s);
    if (s.current || s.ended) return; // intanto qualcuno ha messo un'altra canzone
    clearTimeout(s.idleTimer);
    s.idleTimer = setTimeout(() => { if (!s.current) destroy(s, 'La coda è finita da 3 minuti, quindi sono uscito.').catch(() => {}); }, IDLE_MS);
    return;
  }
  clearTimeout(s.idleTimer);
  const track = s.current;
  try {
    const { proc, stream } = await startStream(s, track);
    if (s.ended || s.current !== track) { proc.kill('SIGKILL'); return; }
    s.proc = proc;
    s.player.play(createAudioResource(stream, { inputType: proc.inputType ?? StreamType.WebmOpus, metadata: track }));
    s.startedAt = Date.now();
  } catch (err) {
    if (s.ended || s.current !== track) return; // saltata mentre si caricava
    // yt-dlp non è partito: niente evento di fine, passiamo noi alla prossima
    console.error('Musica (avvio):', err.message);
    s.failures += 1; s.dropCurrent = true;
    await notify(s, `⚠️ **${track.title}**: ${explain(err.message)}`);
    if (s.failures >= 3) return destroy(s, 'Non riesco a riprodurre niente al momento: riprova più tardi.');
    return playNext(s);
  }
  await refreshPanel(s, { fresh: true });
}

// Fine di una canzone (o errore): se è finita subito, era un errore di YouTube.
async function onEnd(s) {
  if (s.ended) return;
  const track = s.current; const proc = s.proc;
  const played = s.startedAt ? Date.now() - s.startedAt : 0;
  if (track && !s.skipped && played < 5000) {
    const code = proc ? await Promise.race([proc.done, new Promise((r) => setTimeout(() => r(null), 3000))]) : 1;
    if (s.ended || s.current !== track) return; // saltata mentre si controllava
    const text = proc?.err || s.lastError || '';
    if (code !== 0 && !isSoundCloud(track) && !track.triedSc && BLOCK_RE.test(errLine(text) || text)) {
      // YouTube blocca il server: si riprova subito la stessa canzone da SoundCloud
      markBlocked(); track.triedSc = true;
      s.queue.unshift(track); s.dropCurrent = true; s.lastError = null;
      await playNext(s);
      return;
    }
    if (code !== 0) {
      s.failures += 1;
      const why = explain(proc?.err || s.lastError || '');
      console.error('Musica:', (proc?.err || s.lastError || '').split('\n').slice(-2).join(' ').slice(0, 300));
      await notify(s, `⚠️ **${track.title}**: ${why}`);
      s.dropCurrent = true; // una canzone che non va non si ripete
      if (s.failures >= 3) { await destroy(s, 'YouTube non mi lascia riprodurre niente al momento: riprova più tardi.'); return; }
    } else s.failures = 0;
  } else s.failures = 0;
  s.lastError = null;
  await playNext(s);
}

export async function destroy(s, reason = null) {
  if (s.ended) return;
  s.ended = true;
  sessions.delete(s.guild.id);
  clearTimeout(s.idleTimer); clearInterval(s.watch);
  killProc(s);
  s.queue = [];
  try { s.player.stop(true); } catch { /* già fermo */ }
  try { s.conn.destroy(); } catch { /* già distrutta */ }
  await finalPanel(s);
  if (reason) await notify(s, reason);
}

// ─── Comandi ──────────────────────────────────────────────────────────────

// Aggiunge in coda (ed entra in vocale se serve). Restituisce cosa è successo.
// front: in cima alla coda (/playnext, Endless Plus+).
// /play risponde sempre: se dopo 2 minuti e mezzo non ha finito, lo dice.
const guard = (promise) => withTimeout(promise, 150_000, 'play').catch((err) => {
  if (err instanceof Oops) throw err;
  if (/^play: timed out/.test(err.message)) throw new Oops('YouTube ci sta mettendo troppo a rispondere. Riprova tra poco.', `${err.message} · ${cookieStatus()} · client: ${clientsInUse()}`);
  throw err;
});
export function play(member, query, textChannel, opts = {}) { return guard(playInner(member, query, textChannel, opts)); }
async function playInner(member, query, textChannel, { front = false } = {}) {
  const s0 = await checkJoin(member);
  const { tracks, skipped, playlist } = await withTimeout(resolve(query, member), 100_000, 'ricerca');
  if (!tracks.length) throw new Oops(skipped ? 'Ho trovato solo dirette o video troppo lunghi: non li posso suonare.' : 'Non ho trovato niente con questo nome.');
  const r = await enqueue(member, s0, tracks, textChannel, { front });
  return { ...r, skipped: skipped + r.skipped, playlist };
}

// Una playlist salvata (/playlist suona): le canzoni sono già pronte, niente ricerca.
export function playSaved(member, saved, textChannel) { return guard(playSavedInner(member, saved, textChannel)); }
async function playSavedInner(member, saved, textChannel) {
  const s0 = await checkJoin(member);
  const tracks = saved.map((t) => ({ ...t, by: member.displayName, byId: member.id }));
  return enqueue(member, s0, tracks, textChannel);
}

async function checkJoin(member) {
  const vc = member.voice?.channel;
  if (!vc) throw new Oops('Entra in una vocale, poi riprova.');
  const s = sessionOf(member.guild.id);
  if (s && s.channel.id !== vc.id && (s.current || s.queue.length) && humans(s.channel) > 0) {
    throw new Oops(`Sto già suonando in <#${s.channel.id}>: vieni lì oppure aspetta che finisca.`);
  }
  const problem = canUse(vc);
  if (problem) throw new Oops(problem);
  return s;
}

async function enqueue(member, s, tracks, textChannel, { front = false } = {}) {
  const vc = member.voice.channel;
  if (s && s.channel.id !== vc.id) { await destroy(s); s = null; }
  if (!s || s.ended) {
    // due /play insieme: una sola connessione
    let pending = connecting.get(vc.guild.id);
    if (!pending) { pending = connect(vc, textChannel).finally(() => connecting.delete(vc.guild.id)); connecting.set(vc.guild.id, pending); }
    s = await pending;
  }
  if (s.ended) throw new Oops('Riprova tra un attimo.');
  const room = Math.max(0, MAX_QUEUE - s.queue.length);
  const added = tracks.slice(0, room);
  if (!added.length) throw new Oops(`La coda è piena (${MAX_QUEUE} canzoni).`);
  const position = front ? (s.current ? 1 : 0) : s.queue.length + (s.current ? 1 : 0);
  if (front) s.queue.unshift(...added); else s.queue.push(...added);
  // la scheda e l'avvio della canzone non devono mai lasciare /play senza risposta
  if (!s.current) await withTimeout(playNext(s), 45_000, 'avvio canzone').catch((err) => console.error('Musica:', err.message));
  else await withTimeout(refreshPanel(s), 35_000, 'scheda musica').catch(() => {});
  return { first: added[0], added: added.length, skipped: tracks.length - added.length, now: position === 0, position };
}

// Il DJ (Endless Titanium) controlla la musica da qualsiasi canale.
const isDj = (member) => hasTier(member, 'titanium') || isTester(member);

// Chi può usare i pulsanti: chi è nella stessa vocale del bot, il DJ o lo staff.
export function controlError(member, s) {
  if (!s) return 'Al momento non sto suonando niente.';
  if (member.permissions.has(P.MoveMembers) || isDj(member)) return null;
  if (member.voice?.channelId !== s.channel.id) return `Per usarlo devi essere in <#${s.channel.id}>.`;
  return null;
}

// Le canzoni di un DJ non le salta (né le ferma) chi non è DJ, staff o chi l'ha chiesta.
export function protectedBy(member, s) {
  const t = s?.current;
  if (!t || t.byId === member.id || member.permissions.has(P.MoveMembers) || isDj(member)) return null;
  const owner = s.guild.members.cache.get(t.byId);
  return owner && hasTier(owner, 'titanium') ? `**${t.title}** l'ha messa un DJ Titanium (${owner.displayName}): non si può saltare.` : null;
}

// /dj: sposta, togli e svuota la coda (le posizioni partono da 1 = la prossima).
export function moveTrack(s, from, to) {
  if (from < 1 || from > s.queue.length) return null;
  const [t] = s.queue.splice(from - 1, 1);
  s.queue.splice(Math.max(0, Math.min(s.queue.length, to - 1)), 0, t);
  refreshPanel(s);
  return t;
}
export function removeTrack(s, at) {
  if (at < 1 || at > s.queue.length) return null;
  const [t] = s.queue.splice(at - 1, 1);
  refreshPanel(s);
  return t;
}
export function clearQueue(s) { const n = s.queue.length; s.queue = []; refreshPanel(s); return n; }

// Cosa salvare in una playlist (/playlist salva): la canzone di adesso e la coda.
export const savable = (s) => [s.current, ...s.queue].filter(Boolean).slice(0, MAX_QUEUE)
  .map(({ id, title, author, duration, url, thumb }) => ({ id, title, author, duration, url, thumb }));

export function togglePause(s) {
  if (!s.current) return false;
  if (s.player.state.status === AudioPlayerStatus.Paused) {
    s.player.unpause(); if (s.pausedAt) s.pausedTotal += Date.now() - s.pausedAt; s.pausedAt = null;
  } else { s.player.pause(); s.pausedAt = Date.now(); }
  return refreshPanel(s);
}
export function skip(s) {
  if (!s.current) return false;
  s.skipped = true;
  // la canzone si sta ancora caricando: non c'è niente da fermare, si passa subito alla prossima
  if (s.player.state.status === AudioPlayerStatus.Idle) playNext(s).catch((err) => console.error('Musica:', err.message));
  else s.player.stop(true);
  return true;
}
export function cycleLoop(s) { s.loop = { off: 'one', one: 'all', all: 'off' }[s.loop]; return refreshPanel(s); }
export function shuffle(s) {
  for (let i = s.queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s.queue[i], s.queue[j]] = [s.queue[j], s.queue[i]]; }
  return refreshPanel(s);
}
export const stop = (s, who) => destroy(s, `⏹️ Musica fermata da **${who}**.`);

// ─── La scheda "In riproduzione" ──────────────────────────────────────────

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const btn = (id, label, emoji, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`music:${id}`).setLabel(label).setEmoji(emoji).setStyle(style);
const LOOP = { off: 'Ripeti: no', one: 'Ripeti: canzone', all: 'Ripeti: coda' };

async function panelPayload(s, { final = false } = {}) {
  const paused = s.player.state.status === AudioPlayerStatus.Paused;
  const status = final || !s.current ? 'end' : paused ? 'pause' : 'play';
  const img = await musicCard({
    track: s.current ?? s.lastTrack ?? null, status, loop: s.loop, elapsed: final ? 0 : elapsedOf(s),
    next: final ? [] : s.queue.slice(0, 3), more: final ? 0 : Math.max(0, s.queue.length - 3), channel: `🔊 ${s.channel.name}`,
  });
  const components = [gallery('musica.png')];
  if (!final) {
    components.push(
      new ActionRowBuilder().addComponents(
        btn('pause', paused ? 'Riprendi' : 'Pausa', paused ? '▶️' : '⏸️', ButtonStyle.Primary),
        btn('skip', 'Salta', '⏭️'), btn('stop', 'Stop', '⏹️', ButtonStyle.Danger),
      ),
      new ActionRowBuilder().addComponents(
        btn('loop', LOOP[s.loop], '🔁', s.loop === 'off' ? ButtonStyle.Secondary : ButtonStyle.Success),
        btn('shuffle', 'Mescola', '🔀'), btn('queue', `Coda (${s.queue.length})`, '📜'),
      ),
    );
  }
  return { flags: MessageFlags.IsComponentsV2, components, files: [new AttachmentBuilder(img, { name: 'musica.png' })], allowedMentions: { parse: [] } };
}

// Dove scrivere: la chat della vocale, se posso; altrimenti dove è stato usato /play.
function textOf(s) {
  const me = s.guild.members.me;
  const can = (ch) => ch?.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.AttachFiles]);
  return can(s.channel) ? s.channel : can(s.fallbackText) ? s.fallbackText : null;
}

// Aggiorna la scheda sul posto; a canzone nuova, se nel frattempo sono
// arrivati altri messaggi, ne manda una nuova e quella vecchia resta senza pulsanti.
function refreshPanel(s, { fresh = false } = {}) {
  s.chain = s.chain.then(() => withTimeout(updatePanel(s, fresh), 30_000, 'scheda musica'))
    .catch((err) => console.error('Musica (scheda):', err.message));
  return s.chain;
}
async function updatePanel(s, fresh) {
  if (s.ended) return;
  if (s.current) s.lastTrack = s.current;
  const where = textOf(s);
  if (!where) return;
  const payload = await panelPayload(s);
  const buried = s.panel && (s.panel.channelId !== where.id || (fresh && where.lastMessageId && where.lastMessageId !== s.panel.id));
  if (s.panel && !buried) {
    const ok = await s.panel.edit({ ...payload, attachments: [] }).then(() => true).catch(() => false);
    if (ok) return;
  }
  if (buried) await s.panel.edit({ components: [gallery('musica.png')] }).catch(() => {});
  s.panel = await where.send(payload).catch(() => null);
}

function finalPanel(s) {
  s.chain = s.chain.then(async () => {
    if (!s.panel) return;
    const payload = await panelPayload(s, { final: true });
    await s.panel.edit({ ...payload, attachments: [] }).catch(() => {});
  }).catch(() => {});
  return s.chain;
}

async function notify(s, text) {
  const where = textOf(s);
  if (where) await where.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {});
}

// La coda, come immagine (la vede solo chi preme).
export async function queueCard(s) {
  const list = s.queue.slice(0, 6);
  return verticalInfo({
    colors: MUSIC, heading: 'IN CODA',
    facts: list.length
      ? list.map((t, i) => ({ icon: 'music', colors: MUSIC, title: `${i + 1}. ${t.title}`, text: `${musicClock(t.duration)} · chiesta da ${t.by}` }))
      : [{ icon: 'music', colors: MUSIC, title: 'La coda è vuota', text: 'Aggiungi canzoni con /play: nome o link di YouTube.' }],
    footer: s.queue.length > 6 ? `e altre ${s.queue.length - 6} canzoni` : null,
  });
}
