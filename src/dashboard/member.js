// La parte della dashboard per tutti i membri: il proprio profilo, i colori,
// le classifiche e le preferenze (messaggi della streak, la vocale temporanea).
import { get, run } from '../lib/db.js';
import { accountData } from '../lib/account.js';
import { accountCard } from '../lib/cards.js';
import { FAMILIES, colorsChannel, familyRoles, setColor } from '../lib/colors.js';
import { getJail } from '../lib/jail.js';
import { topLevels, levelFromXp } from '../lib/levels.js';
import { topStars } from '../lib/economy.js';
import { standings } from '../lib/weekly.js';
import { getStreak } from '../lib/streak.js';
import { logDmChange } from '../lib/dmlog.js';
import { savePrefs } from '../lib/tempvoice.js';

const hex = (role) => `#${role.color.toString(16).padStart(6, '0')}`;
const cards = new Map(); // utente → { at, png }: la scheda si rifà al massimo ogni 30 secondi
const lastColor = new Map();

function colorState(member) {
  const families = FAMILIES.map((f) => ({
    key: f.key, name: f.name,
    roles: familyRoles(member.guild, f).map((r, i) => ({ id: r.id, n: i + 1, hex: hex(r) })),
  })).filter((f) => f.roles.length);
  const ids = new Set(families.flatMap((f) => f.roles.map((r) => r.id)));
  const current = member.roles.cache.find((r) => ids.has(r.id))?.id ?? null;
  return { families, current, channel: colorsChannel(member.guild)?.name ?? null };
}

async function voicePrefs(userId) {
  const p = await get('SELECT name, locked, hidden FROM voice_prefs WHERE user_id = ?', userId);
  return { name: p?.name ?? '', locked: Boolean(p?.locked), hidden: Boolean(p?.hidden) };
}

// Chi c'è in classifica, con nome e avatar di adesso.
function person(guild, id) {
  const m = guild.members.cache.get(id);
  if (!m || m.user.bot) return null;
  return { id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), color: m.displayHexColor !== '#000000' ? m.displayHexColor : null };
}
// I primi 10 (solo chi è ancora nel server, niente bot) e la tua posizione se sei più giù.
function board(guild, rows, value, me, limit = 10) {
  const top = []; let mine = null; let pos = 0;
  for (const r of rows) {
    const p = person(guild, r.user_id);
    if (!p) continue;
    pos++;
    const entry = { ...p, pos, ...value(r) };
    if (pos <= limit) top.push(entry);
    if (r.user_id === me) mine = entry;
    if (pos > limit && mine) break;
  }
  return { top, me: mine && mine.pos > limit ? mine : null };
}

// Le rotte: risponde true se la richiesta era sua.
export async function memberRoute({ req, res, url, guild, userId, send, readJson }) {
  const route = `${req.method} ${url.pathname}`;
  if (!/^\/api\/(profile|colors|leaderboard|prefs)(\/|$)/.test(url.pathname)) return false;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) { send(res, 403, { error: 'Non sei nel server' }); return true; }

  if (route === 'GET /api/profile') {
    const d = await accountData(member);
    send(res, 200, { ...d, color: colorState(member).current, prefs: { streakDm: !d.dmOff, voice: await voicePrefs(userId) } });
    return true;
  }

  if (route === 'GET /api/profile/card.png') {
    let c = cards.get(userId);
    if (!c || Date.now() - c.at > 30_000) {
      c = { at: Date.now(), png: await accountCard(await accountData(member)) };
      for (const [k, x] of cards) if (Date.now() - x.at > 30_000) cards.delete(k); // le schede vecchie non restano in memoria
      cards.set(userId, c);
    }
    send(res, 200, c.png, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=30' });
    return true;
  }

  if (route === 'GET /api/colors') { send(res, 200, colorState(member)); return true; }

  if (route === 'POST /api/colors') {
    const body = await readJson(req).catch(() => null);
    if (!body || typeof body !== 'object') { send(res, 400, { error: 'Richiesta non valida' }); return true; }
    const roleId = body.role ?? null;
    if (roleId !== null && typeof roleId !== 'string') { send(res, 400, { error: 'Colore non valido' }); return true; }
    if (Date.now() - (lastColor.get(userId) ?? 0) < 2000) { send(res, 429, { error: 'Piano: un cambio ogni 2 secondi' }); return true; }
    if (await getJail(userId)) { send(res, 403, { error: 'Mentre sei in prigione non puoi cambiare colore' }); return true; }
    lastColor.set(userId, Date.now());
    try {
      await setColor(member, roleId);
    } catch (err) {
      if (err.code === 50013) { send(res, 500, { error: 'Il ruolo del bot deve stare sopra i colori: avvisa lo staff' }); return true; }
      if (/sconosciuto/.test(err.message)) { send(res, 400, { error: 'Colore non valido' }); return true; }
      throw err;
    }
    cards.delete(userId);
    send(res, 200, { current: roleId });
    return true;
  }

  if (route === 'GET /api/leaderboard') {
    const [lv, st, wk] = await Promise.all([topLevels(500), topStars(500), standings(guild, 500, { cacheOnly: true })]);
    const levels = board(guild, lv, (r) => ({ value: Number(r.xp), level: levelFromXp(Number(r.xp)).level }), userId);
    const stars = board(guild, st, (r) => ({ value: Number(r.stars) }), userId);
    const week = board(guild, wk.map((t) => ({ user_id: t.member.id, xp: t.xp })), (r) => ({ value: r.xp }), userId);
    send(res, 200, { levels, stars, week });
    return true;
  }

  if (route === 'POST /api/prefs') {
    const body = await readJson(req).catch(() => null);
    if (!body || typeof body !== 'object') { send(res, 400, { error: 'Richiesta non valida' }); return true; }
    if (typeof body.streakDm === 'boolean') {
      const before = Boolean((await getStreak(userId)).dm_off);
      await run('UPDATE streaks SET dm_off = ? WHERE user_id = ?', body.streakDm ? 0 : 1, userId);
      if (before === body.streakDm) logDmChange(guild, userId, !body.streakDm, 'il sito');
    }
    if (body.voice && typeof body.voice === 'object') {
      const v = body.voice; const patch = {};
      if (typeof v.name === 'string') patch.name = v.name.replace(/[@#`*_~|<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) || null;
      if (typeof v.locked === 'boolean') patch.locked = v.locked ? 1 : 0;
      if (typeof v.hidden === 'boolean') patch.hidden = v.hidden ? 1 : 0;
      await savePrefs(userId, patch);
    }
    const row = await getStreak(userId);
    send(res, 200, { streakDm: !row.dm_off, voice: await voicePrefs(userId) });
    return true;
  }

  return false;
}
