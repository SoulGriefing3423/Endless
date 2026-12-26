// Dashboard web di Endless: un piccolo server dentro il bot.
// Si entra con /dashboard su Discord (link personale valido 10 minuti) o con
// "Continua con Discord". Tutti i membri vedono la loro parte, lo staff anche le impostazioni.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { all, get, run } from '../lib/db.js';
import { DEFAULTS, getSettings, updateSettings } from '../lib/settings.js';
import { listJail, release, setupJail } from '../lib/jail.js';
import { captureTemplate, welcomeChannel } from '../lib/welcome.js';
import { logChannel } from '../lib/security.js';
import { config } from '../config.js';
import { e } from '../lib/theme.js';
import { safeRole } from '../lib/roles.js';
import { loadTranscript } from '../lib/transcript.js';
import { memberRoute } from './member.js';

// Render (e simili) decidono la porta con PORT.
const PORT = Number(process.env.PORT || process.env.DASHBOARD_PORT || 3000);
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const SESSION_DAYS = 7;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

// Indirizzo pubblico: su Codespaces lo calcoliamo da solo.
export function dashboardUrl() {
  if (process.env.DASHBOARD_URL) return process.env.DASHBOARD_URL.replace(/\/$/, '');
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '');
  const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;
  if (CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN) return `https://${CODESPACE_NAME}-${PORT}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`;
  return `http://localhost:${PORT}`;
}

// ─── Accesso ──────────────────────────────────────────────────────────────

const loginTokens = new Map(); // token → { userId, expires }

export function createLoginLink(userId) {
  for (const [t, v] of loginTokens) if (v.expires < Date.now()) loginTokens.delete(t); // via quelli scaduti
  const token = randomBytes(24).toString('base64url');
  loginTokens.set(token, { userId, expires: Date.now() + 10 * 60_000 });
  return `${dashboardUrl()}/login?t=${token}`;
}

// Accesso con Discord (OAuth2): serve DISCORD_CLIENT_SECRET su Render e
// <indirizzo>/auth/callback tra i Redirects del Developer Portal.
export const oauthReady = () => Boolean(process.env.DISCORD_CLIENT_SECRET && config.clientId);
const oauthStates = new Map(); // state → scadenza
const redirectUri = () => `${dashboardUrl()}/auth/callback`;

async function oauthUser(code) {
  const token = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirectUri() }),
    signal: AbortSignal.timeout(10_000),
  }).then((r) => r.json());
  if (!token.access_token) throw new Error(token.error_description ?? token.error ?? 'accesso rifiutato');
  const user = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10_000) }).then((r) => r.json());
  if (!user.id) throw new Error('utente non trovato');
  return user.id;
}

async function startSession(res, userId) {
  const id = randomBytes(32).toString('base64url');
  await run('DELETE FROM sessions WHERE expires_at < ?', Date.now()); // via gli accessi scaduti
  await run('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', id, userId, Date.now(), Date.now() + SESSION_DAYS * 86_400_000);
  const secure = dashboardUrl().startsWith('https') ? '; Secure' : '';
  return send(res, 302, '', { Location: '/', 'Set-Cookie': `endless_session=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}` });
}

// Link "Entra nel server": l'indirizzo personalizzato se c'è, altrimenti un
// invito permanente creato una volta dal bot (Discord riusa quello esistente).
let inviteUrl = null;
async function serverInvite(guild) {
  if (!guild) return null;
  if (guild.vanityURLCode) return `https://discord.gg/${guild.vanityURLCode}`;
  if (!inviteUrl) {
    try {
      const channel = welcomeChannel(guild) ?? guild.systemChannel;
      inviteUrl = (await channel?.createInvite({ maxAge: 0, unique: false, reason: 'Pulsante "Entra nel server" della dashboard' }))?.url ?? null;
    } catch { /* senza permesso di creare inviti usiamo il link al server */ }
  }
  return inviteUrl ?? `https://discord.com/channels/${config.guildId}`;
}

function cookies(req) {
  return Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2));
}

async function sessionUser(req) {
  const id = cookies(req).endless_session;
  if (!id) return null;
  const row = await get('SELECT user_id, expires_at FROM sessions WHERE id = ?', id);
  if (!row || row.expires_at < Date.now()) return null;
  return row.user_id;
}

// Livelli: "owner" (proprietario e whitelist) può tutto, "staff" (Gestire server)
// le impostazioni del bot, "member" solo la sua parte (profilo, colori, classifiche).
async function accessLevel(guild, userId) {
  if (userId === guild.ownerId || getSettings('security').whitelistUsers.includes(userId)) return 'owner';
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return null;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return 'staff';
  return 'member';
}

// ─── Impostazioni: accettiamo solo campi che esistono, del tipo giusto ─────

const ID = /^\d{5,25}$/;
const LOCKED = new Set(['panelMessageId', 'template', 'messages', 'counter', 'requirementsMessageId', 'descriptionMessageId', 'description']); // gestiti dal bot
const OWNER_ONLY = new Set(['security']);

function sanitize(shape, input, where = '') {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(`Formato non valido ${where}`);
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (!(k in shape) || LOCKED.has(k)) continue;
    const base = shape[k];
    const at = `${where}.${k}`;
    if (base && typeof base === 'object' && !Array.isArray(base)) out[k] = sanitize(base, v, at);
    else if (Array.isArray(base)) {
      if (!Array.isArray(v) || v.some((x) => !ID.test(String(x)))) throw new Error(`Lista non valida in ${at}`);
      out[k] = [...new Set(v.map(String))];
    } else if (typeof base === 'boolean') {
      if (typeof v !== 'boolean') throw new Error(`${at} deve essere sì/no`);
      out[k] = v;
    } else if (typeof base === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1_000_000) throw new Error(`${at} deve essere un numero`);
      out[k] = v;
    } else {
      // null nei valori predefiniti = ID di un canale o ruolo (o vuoto = automatico)
      if (v !== null && !ID.test(String(v))) throw new Error(`${at} non valido`);
      out[k] = v === null ? null : String(v);
    }
  }
  return out;
}

// Tutti gli ID dentro una modifica, anche nelle liste.
const roleIds = (v) => (v && typeof v === 'object' ? Object.values(v).flatMap(roleIds) : typeof v === 'string' ? [v] : []);

function deepAssign(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) deepAssign((target[k] ??= {}), v);
    else target[k] = v;
  }
}

// ─── Dati per la pagina ───────────────────────────────────────────────────

function guildInfo(guild) {
  const kind = { [ChannelType.GuildText]: 'text', [ChannelType.GuildAnnouncement]: 'text', [ChannelType.GuildVoice]: 'voice', [ChannelType.GuildCategory]: 'category', [ChannelType.GuildForum]: 'forum', [ChannelType.GuildStageVoice]: 'voice' };
  return {
    id: guild.id,
    name: guild.name,
    icon: guild.iconURL({ size: 128 }),
    memberCount: guild.memberCount,
    channels: guild.channels.cache
      .filter((c) => kind[c.type])
      .sort((a, b) => (a.rawPosition ?? 0) - (b.rawPosition ?? 0))
      .map((c) => ({ id: c.id, name: c.name, type: kind[c.type], parent: c.parent?.name ?? null })),
    roles: guild.roles.cache
      .filter((r) => r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: r.id, name: r.name, color: r.hexColor, managed: r.managed })),
  };
}

const userCache = new Map();
async function userInfo(client, id) {
  if (!id) return null;
  const hit = userCache.get(id);
  if (hit && hit.until > Date.now()) return hit.user;
  const u = await client.users.fetch(id).catch(() => null);
  const user = u ? { id, name: u.globalName ?? u.username, username: u.username, avatar: u.displayAvatarURL({ size: 64 }) } : { id, name: id };
  // i nomi cambiano: si rileggono ogni 10 minuti (dopo un errore, tra un minuto)
  userCache.set(id, { user, until: Date.now() + (u ? 600_000 : 60_000) });
  return user;
}

async function notify(guild, userId, text) {
  // Un log che non parte non deve bloccare il salvataggio.
  try {
    await logChannel(guild)?.send({ embeds: [new EmbedBuilder().setColor(0x5a63e1).setDescription(`${e.sparkle} **Dashboard** ・ <@${userId}> ${text}`).setTimestamp()], allowedMentions: { parse: [] } });
  } catch (err) { console.error('Log dashboard:', err.message); }
}

// ─── Server HTTP ──────────────────────────────────────────────────────────

function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': json ? 'application/json; charset=utf-8' : headers['Content-Type'] ?? 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  res.end(json ? JSON.stringify(body) : body);
}

const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function paypalPage(title, text, back, good) {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Endless</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#5a63e1;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
main{background:#fff;border-radius:28px;padding:44px 36px;max-width:420px;margin:24px;text-align:center;box-shadow:0 20px 60px rgba(20,24,80,.25)}
.i{width:72px;height:72px;border-radius:50%;margin:0 auto 18px;display:grid;place-items:center;font-size:36px;color:#fff;background:${good ? '#21b35a' : '#8188e7'}}
h1{color:#5a63e1;margin:0 0 10px;font-size:26px}p{color:#6b70a8;line-height:1.5;margin:0 0 26px}
a{display:inline-block;background:#5a63e1;color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:999px}</style></head>
<body><main><div class="i">${good ? '✓' : 'i'}</div><h1>${esc(title)}</h1><p>${esc(text)}</p><a href="${esc(back)}">Torna su Discord</a></main></body></html>`;
}

async function readJson(req) {
  req.setEncoding('utf8'); // una lettera accentata può arrivare spezzata in due
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new Error('Richiesta troppo grande');
  }
  return raw ? JSON.parse(raw) : {};
}

export function startDashboard(client) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      // Per UptimeRobot: tiene sveglio l'hosting e controlla che il bot sia online.
      // Le immagini della descrizione partnership: link fissi da mettere nel testo.
      if (url.pathname === '/partner/1.png' || url.pathname === '/partner/2.png') {
        const { partnerArtImages } = await import('../lib/partnerart.js');
        const images = await partnerArtImages();
        return send(res, 200, images[url.pathname === '/partner/1.png' ? 0 : 1], { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
      }
      // Cosa il bot ha preso da Sputnik Ticket (dati pubblici del suo profilo) e com'è andata.
      if (url.pathname === '/sputnik' || url.pathname === '/sputnik/avatar' || url.pathname === '/sputnik/banner') {
        const { sputnikReport, sputnikImage } = await import('../lib/profile.js');
        if (url.pathname === '/sputnik') return send(res, 200, await sputnikReport(), { 'Cache-Control': 'no-store' });
        const kind = url.pathname.split('/').pop();
        const img = await sputnikImage(kind);
        const type = (await sputnikReport()).sputnik?.[`${kind}Type`] ?? 'image/png';
        return img ? send(res, 200, img, { 'Content-Type': type, 'Cache-Control': 'no-store' }) : send(res, 404, 'Non trovato');
      }
      // Ritorno da PayPal: si incassa e si dà il grado, poi una pagina semplice.
      if (url.pathname === '/paypal/ok' || url.pathname === '/paypal/annullato') {
        const { captureOrder, cancelOrder } = await import('../lib/paypal.js');
        const id = url.searchParams.get('token') ?? '';
        const back = `https://discord.com/channels/${config.guildId}/${getSettings('shop').channel ?? ''}`;
        if (url.pathname === '/paypal/annullato') {
          await cancelOrder(id);
          return send(res, 200, paypalPage('Pagamento annullato', 'Non ti è stato tolto niente. Puoi riprovare quando vuoi dallo shop.', back, false), HTML);
        }
        const r = await captureOrder(client, config.guildId, id);
        const name = r.item?.name ?? 'il grado';
        const pages = {
          done: ['Pagamento riuscito!', `Ora sei ${name}. Il ruolo è già nel tuo profilo su Discord.`, true],
          working: ['Ci siamo quasi', 'Sto ancora confermando il pagamento: tra qualche secondo ricarica la pagina.', true],
          pending: ['Pagamento in attesa', `PayPal sta ancora confermando il pagamento. Quando arriva, lo staff ti dà ${name}: se non arriva apri un ticket.`, false],
          paid: ['Pagamento riuscito', `Il pagamento è arrivato, ma non sono riuscito a darti ${name}. Apri un ticket: lo staff lo sistema subito.`, false],
          check: ['Controllo in corso', 'Il pagamento va controllato dallo staff. Apri un ticket e ti rispondiamo presto.', false],
          not_paid: ['Pagamento non completato', 'PayPal non ha confermato il pagamento: non ti è stato tolto niente. Puoi riprovare dallo shop.', false],
          unknown: ['Link non valido', 'Questo pagamento non esiste o è già stato chiuso.', false],
          cancelled: ['Pagamento annullato', 'Questo pagamento era stato annullato. Puoi rifarlo dallo shop.', false],
        };
        const [title, text, good] = pages[r.state] ?? pages.unknown;
        return send(res, 200, paypalPage(title, text, back, good), HTML);
      }
      // Quale versione è online (Render mette il commit nelle variabili d'ambiente).
      if (url.pathname === '/version') {
        return send(res, 200, `${(process.env.RENDER_GIT_COMMIT ?? 'locale').slice(0, 7)} · ${client.isReady?.() ? 'online' : 'avvio in corso'}`, { 'Cache-Control': 'no-store' });
      }
      // Quali ruoli base trova il bot (per controllare i nomi).
      if (url.pathname === '/stato/ruoli') {
        const { baseRoles } = await import('../lib/joinroles.js');
        const { getSettings } = await import('../lib/settings.js');
        const guild = client.guilds?.cache?.get(config.guildId);
        if (!guild) return send(res, 503, 'avvio in corso');
        const found = baseRoles(guild);
        return send(res, 200, JSON.stringify({ cercati: getSettings('joinRoles').names, trovati: found.map((r) => ({ nome: r.name.trim(), membri: r.members.size, puoDarlo: r.editable })) }, null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Foglio con le emoji del server (per scegliere quali togliere).
      if (url.pathname === '/stato/emoji.png') {
        const { emojiSheet } = await import('../lib/emojimove.js');
        const guild = client.guilds?.cache?.get(config.guildId);
        if (!guild) return send(res, 503, 'avvio in corso');
        return send(res, 200, await emojiSheet(guild), { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      }
      // A che punto è la pulizia delle emoji (solo numeri e nomi delle emoji).
      if (url.pathname === '/stato/emoji') {
        const { emojiProgress } = await import('../lib/emojimove.js');
        const { getSettings } = await import('../lib/settings.js');
        const guild = client.guilds?.cache?.get(config.guildId);
        const { delete: daTogliere, lastDeleted } = getSettings('emojiMove');
        return send(res, 200, JSON.stringify({ ...emojiProgress, nelServer: guild?.emojis.cache.size ?? null, daTogliere, ultimaPulizia: lastDeleted ?? null }, null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Il pannello di ・atterra: dov'è, quanti embed di descrizione, quanti vecchi messaggi salvati.
      if (url.pathname === '/stato/atterra') {
        const { loadFile, listFiles } = await import('../lib/db.js');
        const meta = JSON.parse((await loadFile('meta/atterra'))?.toString() ?? 'null');
        const desc = JSON.parse((await loadFile('atterra/descrizione.json'))?.toString() ?? 'null');
        const backup = (await listFiles('backup/atterra/')).length;
        return send(res, 200, JSON.stringify({ pannello: meta, embedDescrizione: desc?.length ?? null, titoli: desc?.map((x) => x.title ?? null) ?? null, fileSalvati: backup }, null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Comandi vecchi tolti all'avvio (solo i nomi dei comandi).
      if (url.pathname === '/stato/comandi') {
        const { ghostLog } = await import('../lib/registerCommands.js');
        const guild = client.guilds?.cache?.get(config.guildId);
        return send(res, 200, JSON.stringify({ ...ghostLog, nelServer: guild ? [...guild.commands.cache.values()].map((c) => c.name).sort() : null }, null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Stato della classifica settimanale (solo numeri, niente nomi).
      if (url.pathname === '/stato/classifica') {
        const { weeklyStatus } = await import('../lib/weekly.js');
        const guild = client.guilds?.cache?.get(config.guildId) ?? null;
        return send(res, 200, JSON.stringify(await weeklyStatus(guild), null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Il regalo di Natale: a che punto è (solo numeri, nessun nome).
      if (url.pathname === '/stato/regalo') {
        const { giftStatus } = await import('../lib/gift.js');
        return send(res, 200, JSON.stringify(await giftStatus(), null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      // Il gioco delle astronavi: in prova o aperto, quante navi e la stazione (solo numeri).
      if (url.pathname === '/stato/astronavi') {
        const { shipsStatus } = await import('../lib/shipviews.js');
        return send(res, 200, JSON.stringify(await shipsStatus(), null, 2), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      if (url.pathname === '/health') {
        const online = client.isReady?.();
        return send(res, 200, online ? 'ok' : 'avvio in corso', { 'Cache-Control': 'no-store' });
      }

      // Link personale da /dashboard → cookie di sessione.
      if (url.pathname === '/login') {
        const t = loginTokens.get(url.searchParams.get('t') ?? '');
        loginTokens.delete(url.searchParams.get('t') ?? '');
        if (!t || t.expires < Date.now()) return send(res, 302, '', { Location: '/?errore=link' });
        return startSession(res, t.userId);
      }

      // "Continua con Discord"
      if (url.pathname === '/auth/discord') {
        if (!oauthReady()) return send(res, 302, '', { Location: '/?errore=oauth' });
        const state = randomBytes(16).toString('base64url');
        for (const [k, until] of oauthStates) if (until < Date.now()) oauthStates.delete(k);
        oauthStates.set(state, Date.now() + 10 * 60_000);
        const q = new URLSearchParams({ client_id: config.clientId, redirect_uri: redirectUri(), response_type: 'code', scope: 'identify', state, prompt: 'none' });
        return send(res, 302, '', { Location: `https://discord.com/oauth2/authorize?${q}`, 'Set-Cookie': `endless_oauth=${state}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=600` });
      }
      if (url.pathname === '/auth/callback') {
        const state = url.searchParams.get('state') ?? '';
        const valid = (oauthStates.get(state) ?? 0) > Date.now() && cookies(req).endless_oauth === state;
        oauthStates.delete(state);
        const code = url.searchParams.get('code');
        if (!valid || !code) return send(res, 302, '', { Location: '/?errore=annullato' });
        try {
          return await startSession(res, await oauthUser(code));
        } catch (err) {
          console.error('Accesso Discord:', err.message);
          return send(res, 302, '', { Location: '/?errore=discord' });
        }
      }

      // Info pubbliche per la pagina di accesso (nome, icona, invito).
      if (url.pathname === '/public') {
        const guild = client.guilds.cache.get(config.guildId);
        const invite = await serverInvite(guild);
        return send(res, 200, { name: guild?.name ?? 'Endless', icon: guild?.iconURL({ size: 256 }) ?? null, oauth: oauthReady(), invite }, { 'Cache-Control': 'no-store' });
      }

      // Trascrizioni dei ticket: link segreto mandato a chi ha aperto il ticket e allo staff.
      const transcript = url.pathname.match(/^\/t\/([\w-]+)$/);
      if (transcript) {
        const data = await loadTranscript(transcript[1]);
        if (!data) return send(res, 404, 'Trascrizione non trovata');
        return send(res, 200, data, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
      }

      if (url.pathname.startsWith('/api/')) return await api(req, res, url, client);

      // File della pagina.
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^[\w.-]+$/.test(file)) return send(res, 404, 'Non trovato');
      const data = await readFile(path.join(PUBLIC, file)).catch(() => null);
      if (!data) return send(res, 404, 'Non trovato');
      return send(res, 200, data, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    } catch (err) {
      console.error('Dashboard:', err);
      return send(res, 500, { error: 'Errore interno' });
    }
  });
  server.on('error', (err) => console.error(`Dashboard non avviata (porta ${PORT}):`, err.message));
  server.listen(PORT, () => console.log(`🌐 Dashboard su ${dashboardUrl()} (entra con /dashboard su Discord)`));
  return server;
}

async function api(req, res, url, client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) return send(res, 503, { error: 'Il bot non è ancora pronto' });
  const userId = await sessionUser(req);
  if (!userId) return send(res, 401, { error: 'Non hai fatto l\'accesso' });
  const level = await accessLevel(guild, userId);
  if (!level) return send(res, 403, { error: 'Non sei nel server', reason: 'guild' });

  // Le modifiche arrivano solo dalla pagina stessa.
  if (req.method !== 'GET' && req.headers['x-endless'] !== '1') return send(res, 403, { error: 'Richiesta non valida' });

  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /api/me') return send(res, 200, { user: await userInfo(client, userId), level, guild: { name: guild.name, icon: guild.iconURL({ size: 128 }), memberCount: guild.memberCount } });

  if (route === 'POST /api/logout') {
    await run('DELETE FROM sessions WHERE id = ?', cookies(req).endless_session);
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'endless_session=; Path=/; Max-Age=0' });
  }

  // La parte di tutti: profilo, colori, classifiche, preferenze.
  if (await memberRoute({ req, res, url, guild, userId, send, readJson })) return;

  // Da qui in giù solo lo staff.
  if (level === 'member') return send(res, 403, { error: 'Questa parte è solo per lo staff' });

  if (route === 'GET /api/guild') return send(res, 200, guildInfo(guild));

  if (route === 'GET /api/settings') {
    const out = {};
    for (const key of Object.keys(DEFAULTS)) out[key] = getSettings(key);
    const t = out.welcome.template;
    out.welcome = { ...out.welcome, template: t ? { author: t.source.author, at: t.source.at, channelId: t.source.channelId } : null };
    return send(res, 200, out);
  }

  const settingsMatch = url.pathname.match(/^\/api\/settings\/(\w+)$/);
  if (req.method === 'PATCH' && settingsMatch) {
    const key = settingsMatch[1];
    if (!(key in DEFAULTS)) return send(res, 404, { error: 'Sezione sconosciuta' });
    if (OWNER_ONLY.has(key) && level !== 'owner') return send(res, 403, { error: 'Solo il proprietario può cambiare la sicurezza' });
    let patch;
    try { patch = sanitize(DEFAULTS[key], await readJson(req)); } catch (err) { return send(res, 400, { error: err.message }); }
    // niente ruoli da staff a chi entra, e nessuno può mettere un ruolo più alto del suo
    const before = JSON.stringify(getSettings(key));
    const added = roleIds(patch).filter((id) => !before.includes(`"${id}"`)).map((id) => guild.roles.cache.get(id)).filter(Boolean);
    if (key === 'welcome' && added.some((r) => !safeRole(guild, r))) return send(res, 400, { error: 'Quel ruolo non si può dare in automatico a chi entra: ha permessi da staff o sta sopra il bot' });
    if (level !== 'owner' && added.length) {
      const me = await guild.members.fetch(userId);
      if (added.some((r) => r.comparePositionTo(me.roles.highest) >= 0)) return send(res, 403, { error: 'Puoi scegliere solo ruoli più bassi del tuo' });
    }
    const value = updateSettings(key, (v) => deepAssign(v, patch));
    await notify(guild, userId, `ha modificato **${key}**`);
    return send(res, 200, value);
  }

  if (route === 'GET /api/cases') {
    const rows = await all('SELECT * FROM cases ORDER BY id DESC LIMIT 100');
    // ogni persona si cerca una volta sola, tutte insieme
    const people = new Map(await Promise.all([...new Set(rows.flatMap((r) => [r.user_id, r.mod_id]))].map(async (id) => [id, await userInfo(client, id)])));
    return send(res, 200, rows.map((r) => ({ ...r, user: people.get(r.user_id), mod: people.get(r.mod_id) })));
  }

  if (route === 'GET /api/jail') {
    const out = [];
    for (const r of await listJail()) out.push({ ...r, roles: undefined, user: await userInfo(client, r.user_id), mod: await userInfo(client, r.mod_id) });
    return send(res, 200, out);
  }

  const releaseMatch = url.pathname.match(/^\/api\/jail\/(\d+)\/release$/);
  if (req.method === 'POST' && releaseMatch) {
    const mod = await client.users.fetch(userId);
    const ok = await release(guild, releaseMatch[1], { mod, reason: 'Liberato dalla dashboard' });
    return send(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Non è in prigione' });
  }

  if (route === 'POST /api/jail/setup') {
    try {
      const r = await setupJail(guild);
      return send(res, 200, { changed: r.changed });
    } catch (err) { return send(res, 400, { error: err.message }); }
  }

  if (route === 'POST /api/welcome/capture') {
    const t = await captureTemplate(guild);
    return send(res, t ? 200 : 404, t ? { author: t.source.author } : { error: 'Nessun benvenuto trovato nelle chat general' });
  }

  return send(res, 404, { error: 'Non trovato' });
}
