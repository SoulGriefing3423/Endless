// Dashboard di Endless: tutto in una pagina, senza librerie.

// ─── Utilità ──────────────────────────────────────────────────────────────

const $ = (sel) => document.querySelector(sel);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Endless': '1', ...(options.headers ?? {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Errore ${res.status}`), { status: res.status });
  return data;
}

let toastTimer;
function toast(text, error = false) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.toggle('error', error);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = value;
}

const fmtDate = (ms) => new Date(ms).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
function fmtLeft(ms) {
  if (ms <= 0) return 'in uscita…';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return d ? `${d}g ${hh}h ${mm}m` : hh ? `${hh}h ${mm}m ${ss}s` : `${mm}m ${ss}s`;
}
function fmtDuration(ms) {
  if (!ms) return null;
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} g`;
}

// ─── Stato ────────────────────────────────────────────────────────────────

const state = { me: null, level: null, guild: null, saved: {}, draft: {}, page: 'home' };

const dirtyKeys = () => Object.keys(state.draft).filter((k) => JSON.stringify(state.draft[k]) !== JSON.stringify(state.saved[k]));
function refreshSavebar() {
  $('#savebar').hidden = dirtyKeys().length === 0;
}

// ─── Campi dei moduli ─────────────────────────────────────────────────────

const AUTO = '— automatico —';
const channelsOf = (type) => state.guild.channels.filter((c) => (type === 'text' ? c.type === 'text' : true));
const channelLabel = (c) => (c.parent ? `#${c.name}  ·  ${c.parent}` : `#${c.name}`);
const roleById = (id) => state.guild.roles.find((r) => r.id === id);
const channelById = (id) => state.guild.channels.find((c) => c.id === id);

function control(section, f) {
  const value = getPath(state.draft[section], f.path);
  const update = (v) => { setPath(state.draft[section], f.path, v); refreshSavebar(); };

  if (f.type === 'toggle') {
    return h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!value, onchange: (ev) => update(ev.target.checked) }), h('span'));
  }
  if (f.type === 'number') {
    return h('input', { type: 'number', min: f.min ?? 0, max: f.max ?? 100000, step: 1, value: value ?? 0, oninput: (ev) => update(Number(ev.target.value)) });
  }
  if (f.type === 'channel' || f.type === 'role') {
    const options = f.type === 'channel' ? channelsOf('text').map((c) => [c.id, channelLabel(c)]) : state.guild.roles.filter((r) => !r.managed).map((r) => [r.id, r.name]);
    return h('select', { onchange: (ev) => update(ev.target.value || null) },
      h('option', { value: '' }, f.auto === false ? '— nessuno —' : AUTO),
      options.map(([id, label]) => h('option', { value: id, selected: id === value }, label)));
  }
  if (f.type === 'roles' || f.type === 'channels' || f.type === 'users') {
    const list = Array.isArray(value) ? value : [];
    const wrap = h('div', { class: 'chips' });
    const redraw = () => {
      wrap.replaceChildren(
        ...list.map((id) => {
          const role = f.type === 'roles' ? roleById(id) : null;
          const ch = f.type === 'channels' ? channelById(id) : null;
          const label = role?.name ?? (ch ? `#${ch.name}` : id);
          return h('span', { class: 'chip' }, role ? h('i', { style: `background:${role.color === '#000000' ? '#99aab5' : role.color}` }) : null, label,
            h('button', { title: 'Togli', onclick: () => { list.splice(list.indexOf(id), 1); update([...list]); redraw(); } }, '✕'));
        }),
        f.type === 'users'
          ? h('input', { type: 'text', inputMode: 'numeric', placeholder: 'ID utente + Invio', onkeydown: (ev) => {
            if (ev.key !== 'Enter') return;
            const id = ev.target.value.replace(/\D/g, '');
            if (id.length < 5) return toast('ID non valido', true);
            if (!list.includes(id)) { list.push(id); update([...list]); }
            redraw();
          } })
          : h('select', { onchange: (ev) => { if (ev.target.value && !list.includes(ev.target.value)) { list.push(ev.target.value); update([...list]); } redraw(); } },
            h('option', { value: '' }, '+ aggiungi'),
            (f.type === 'roles' ? state.guild.roles.filter((r) => !r.managed).map((r) => [r.id, r.name]) : channelsOf('text').map((c) => [c.id, channelLabel(c)]))
              .filter(([id]) => !list.includes(id)).map(([id, label]) => h('option', { value: id }, label))),
      );
    };
    redraw();
    return wrap;
  }
  return h('span', {}, String(value));
}

function card(section, { title, desc, fields, ownerOnly }) {
  const locked = ownerOnly && state.level !== 'owner';
  return h('div', { class: 'card' },
    h('h2', {}, title, locked ? h('span', { class: 'badge yellow' }, 'solo proprietario') : null),
    desc ? h('p', {}, desc) : null,
    fields.map((f) => h('div', { class: `field${locked ? ' disabled' : ''}` },
      h('label', {}, h('b', {}, f.label), f.hint ? h('span', {}, f.hint) : null),
      control(section, f))));
}

// ─── Pagine ───────────────────────────────────────────────────────────────

const ICONS = {
  lock: "<rect x=\"5\" y=\"11\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8 11V7a4 4 0 0 1 8 0v4\"/>",
  check: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8.5 12 2.5 2.5 4.5-5\"/>",
  discord: "<path fill=\"currentColor\" stroke=\"none\" d=\"M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.011c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z\"/>",
  logout: "<path d=\"M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3\"/><path d=\"M10 17l-5-5 5-5M5 12h11\"/>",
  home: "<path d=\"M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z\"/>",
  security: "<path d=\"M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z\"/><path d=\"m9 12 2 2 4-4\"/>",
  jail: "<rect x=\"4\" y=\"10\" width=\"16\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3\"/><path d=\"M12 14v3\"/>",
  welcome: "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M19 8v6M22 11h-6\"/>",
  activity: "<path d=\"M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-4 2.5-5 .3 1.6 1 2.6 2 3 0-3 .2-5.6.5-8z\"/>",
  cases: "<path d=\"M4 4h6l2 2h8a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1z\"/>",
  profile: "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/>",
  palette: "<path d=\"M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.3-4-7.7-9-7.7z\"/><circle cx=\"7.5\" cy=\"11.5\" r=\"1\"/><circle cx=\"10.5\" cy=\"7.5\" r=\"1\"/><circle cx=\"15.5\" cy=\"8.5\" r=\"1\"/>",
  trophy: "<path d=\"M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z\"/><path d=\"M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3\"/>",
  sliders: "<path d=\"M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0\"/><circle cx=\"16\" cy=\"6\" r=\"2\"/><circle cx=\"10\" cy=\"12\" r=\"2\"/><circle cx=\"18\" cy=\"18\" r=\"2\"/>",
};
const icon = (name) => { const span = document.createElement('span'); span.className = 'ic'; span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`; return span; };

// Le pagine di tutti e quelle dello staff (raccolte sotto "Staff" nella barra).
const MEMBER_PAGES = {
  profile: { icon: 'profile', title: 'Il mio profilo', sub: 'Le tue statistiche, la streak e la tua scheda', render: renderProfile },
  colors: { icon: 'palette', title: 'Colori', sub: 'Scegli il colore del tuo nome nel server', render: renderColors },
  boards: { icon: 'trophy', title: 'Classifiche', sub: 'Livelli, stelle e la classifica della settimana', render: renderBoards },
  prefs: { icon: 'sliders', title: 'Preferenze', sub: 'I messaggi della streak e la tua vocale temporanea', render: renderPrefs },
};
const STAFF_PAGES = {
  home: { icon: 'home', title: 'Panoramica', sub: 'Lo stato di Endless a colpo d\'occhio', render: renderHome },
  security: { icon: 'security', title: 'Sicurezza', sub: 'Anti-nuke, anti-raid, anti-spam e log', render: renderSecurity },
  jail: { icon: 'jail', title: 'Prigione', sub: 'Chi è bannato, per quanto, e gli appelli', render: renderJail },
  welcome: { icon: 'welcome', title: 'Benvenuti', sub: 'Messaggio di benvenuto e log di entrata/uscita', render: renderWelcome },
  activity: { icon: 'activity', title: 'Attività', sub: 'Classifica settimanale, streak e "il mio account"', render: renderActivity },
  cases: { icon: 'cases', title: 'Casi', sub: 'Tutte le azioni di moderazione, manuali e automatiche', render: renderCases },
};
const PAGES = { ...MEMBER_PAGES, ...STAFF_PAGES };
const isStaff = () => state.level === 'owner' || state.level === 'staff';
const allowed = (page) => page in MEMBER_PAGES || (isStaff() && page in STAFF_PAGES);

let pageTimers = [];
async function go(page) {
  pageTimers.forEach(clearInterval);
  pageTimers = [];
  state.page = page;
  location.hash = page;
  const staffPage = page in STAFF_PAGES;
  for (const b of document.querySelectorAll('#nav button')) {
    const on = b.dataset.page === page || (b.dataset.page === 'staff' && staffPage);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('#page-title').textContent = PAGES[page].title;
  $('#page-sub').textContent = PAGES[page].sub;
  $('#kicker-text').textContent = staffPage ? 'Staff' : 'Il tuo account';
  document.querySelector('.topbar .kicker .ic')?.replaceWith(icon(staffPage ? 'lock' : 'profile'));
  // dentro "Staff": le sue pagine come schede sotto il titolo
  const sub = $('#subnav');
  sub.hidden = !staffPage;
  if (staffPage) {
    sub.replaceChildren(...Object.entries(STAFF_PAGES).map(([id, p]) =>
      h('button', { 'aria-pressed': String(id === page), onclick: () => go(id) }, p.title)));
  }
  const root = $('#page');
  root.replaceChildren(h('p', { class: 'muted' }, 'Caricamento…'));
  try {
    root.replaceChildren(...[await PAGES[page].render()].flat());
  } catch (err) {
    root.replaceChildren(h('div', { class: 'card' }, h('p', {}, `❌ ${err.message}`)));
  }
}

async function renderHome() {
  const [jail, cases] = await Promise.all([api('/jail'), api('/cases')]);
  const week = Date.now() - 7 * 86400_000;
  const s = state.saved;
  const on = [s.security.antinuke.enabled, s.security.antiraid.enabled, s.security.antispam.enabled, s.welcome.enabled].filter(Boolean).length;
  return [
    h('div', { class: 'hero' }, h('div', {}, h('span', { class: 'eyebrow' }, state.guild.name), h('h2', {}, `Ciao ${state.me.name}`), h('p', {}, 'Da qui gestisci tutte le impostazioni del bot.'))),
    h('div', { class: 'grid' },
      h('div', { class: 'stat' }, h('small', {}, 'Membri'), h('b', {}, state.guild.memberCount)),
      h('div', { class: 'stat' }, h('small', {}, 'In prigione'), h('b', {}, jail.length)),
      h('div', { class: 'stat' }, h('small', {}, 'Casi ultimi 7 giorni'), h('b', {}, cases.filter((c) => c.created_at > week).length)),
      h('div', { class: 'stat' }, h('small', {}, 'Protezioni attive'), h('b', {}, `${on}/4`))),
    h('div', { class: 'card' }, h('h2', {}, 'Ultimi casi'), caseList(cases.slice(0, 6))),
  ];
}

function renderSecurity() {
  const lim = (k, label) => ({ path: `antinuke.limits.${k}`, type: 'number', label, min: 1, max: 50 });
  return [
    card('security', { title: 'Generale', ownerOnly: true, fields: [
      { path: 'logChannel', type: 'channel', label: 'Canale dei log', hint: 'Automatico: il canale "modlogs"' },
      { path: 'quarantineRole', type: 'role', label: 'Ruolo quarantena', hint: 'Automatico: il ruolo "Quarantine"' },
      { path: 'whitelistUsers', type: 'users', label: 'Utenti fidati', hint: 'Mai puniti dai sistemi automatici' },
      { path: 'whitelistRoles', type: 'roles', label: 'Ruoli fidati' },
      { path: 'ignoreBots', type: 'toggle', label: 'Ignora gli altri bot', hint: 'Da spegnere quando avrai tolto i vecchi bot' },
    ] }),
    card('security', { title: 'Anti-nuke', desc: 'Chi fa troppe azioni distruttive in poco tempo finisce in quarantena.', ownerOnly: true, fields: [
      { path: 'antinuke.enabled', type: 'toggle', label: 'Attivo' },
      { path: 'antinuke.windowSeconds', type: 'number', label: 'Finestra di tempo', hint: 'In secondi', min: 5, max: 600 },
      lim('channelDelete', 'Canali eliminati'), lim('channelCreate', 'Canali creati'),
      lim('roleDelete', 'Ruoli eliminati'), lim('roleCreate', 'Ruoli creati'),
      lim('ban', 'Ban'), lim('kick', 'Espulsioni'), lim('webhookCreate', 'Webhook creati'), lim('emojiDelete', 'Emoji eliminate'),
      { path: 'antinuke.blockBotAdd', type: 'toggle', label: 'Blocca bot aggiunti', hint: 'Se non li aggiunge qualcuno di fidato' },
      { path: 'antinuke.blockDangerousPerms', type: 'toggle', label: 'Blocca permessi pericolosi', hint: 'Amministratore dato a un ruolo viene annullato' },
    ] }),
    card('security', { title: 'Anti-raid', desc: 'Ondata di ingressi → lockdown e inviti in pausa.', ownerOnly: true, fields: [
      { path: 'antiraid.enabled', type: 'toggle', label: 'Attivo' },
      { path: 'antiraid.joins', type: 'number', label: 'Ingressi', min: 2, max: 200 },
      { path: 'antiraid.seconds', type: 'number', label: '…in quanti secondi', min: 5, max: 600 },
      { path: 'antiraid.lockdownMinutes', type: 'number', label: 'Durata lockdown', hint: 'In minuti', min: 1, max: 1440 },
      { path: 'antiraid.minAccountAgeDays', type: 'number', label: 'Età minima account', hint: 'In giorni (0 = spento)', max: 365 },
    ] }),
    card('security', { title: 'Calore (anti-spam)', ownerOnly: true, fields: [
      { path: 'antispam.enabled', type: 'toggle', label: 'Attivo' },
      { path: 'heat.max', type: 'number', label: 'Calore per il mute', min: 30, max: 500 },
      { path: 'heat.decay', type: 'number', label: 'Raffreddamento', hint: 'Punti persi ogni secondo', min: 1, max: 30 },
      { path: 'heat.warnAt', type: 'number', label: 'Avviso "rallenta"', min: 10, max: 500 },
      { path: 'heat.add.message', type: 'number', label: 'Calore per messaggio', min: 1, max: 100 },
      { path: 'heat.add.duplicate', type: 'number', label: 'Calore per messaggio ripetuto', min: 0, max: 100 },
      { path: 'heat.add.mention', type: 'number', label: 'Calore per menzione', min: 0, max: 100 },
      { path: 'chat.wordFilter', type: 'toggle', label: 'Filtro parole' },
      { path: 'chat.scam', type: 'toggle', label: 'Anti-truffe' },
      { path: 'chat.autoSlowmode.enabled', type: 'toggle', label: 'Slowmode automatico' },
      { path: 'antispam.maxMentions', type: 'number', label: 'Menzioni massime', min: 1, max: 50 },
      { path: 'antispam.maxLines', type: 'number', label: 'Righe massime', min: 2, max: 200 },
      { path: 'antispam.maxLength', type: 'number', label: 'Caratteri massimi', min: 100, max: 4000 },
      { path: 'antispam.blockInvites', type: 'toggle', label: 'Blocca inviti ad altri server' },
      { path: 'antispam.ignoredChannels', type: 'channels', label: 'Canali ignorati' },
    ] }),
    card('security', { title: 'Log messaggi', ownerOnly: true, fields: [
      { path: 'logs.messageDelete', type: 'toggle', label: 'Messaggi eliminati' },
      { path: 'logs.dmOff', type: 'toggle', label: 'Messaggi privati disattivati' },
      { path: 'logs.messageEdit', type: 'toggle', label: 'Messaggi modificati' },
    ] }),
  ];
}

async function renderJail() {
  const jailed = await api('/jail');
  const list = h('div', { class: 'list' });
  if (!jailed.length) list.append(h('div', { class: 'empty' }, 'La prigione è vuota, tutti bravi! 🤍'));
  for (const j of jailed) {
    const left = h('span', { class: 'badge red' }, j.expires_at ? fmtLeft(j.expires_at - Date.now()) : 'Permanente');
    if (j.expires_at) pageTimers.push(setInterval(() => { left.textContent = fmtLeft(j.expires_at - Date.now()); }, 1000));
    list.append(h('div', { class: 'row' },
      h('img', { src: j.user?.avatar ?? 'logo.png', alt: '' }),
      h('div', { class: 'grow' },
        h('b', {}, j.user?.name ?? j.user_id),
        h('small', {}, `${j.reason ?? 'Nessun motivo'} · da ${j.mod?.name ?? '?'} · ${fmtDate(j.created_at)}`)),
      j.appeal_status === 'pending' ? h('span', { class: 'badge yellow' }, 'appello in attesa') : null,
      left,
      h('button', { class: 'btn danger', onclick: async (ev) => {
        if (!confirm(`Liberare ${j.user?.name ?? j.user_id}?`)) return;
        ev.target.disabled = true;
        try { await api(`/jail/${j.user_id}/release`, { method: 'POST' }); toast('Liberato/a! I ruoli sono stati restituiti.'); go('jail'); } catch (err) { toast(err.message, true); ev.target.disabled = false; }
      } }, 'Libera')));
  }
  const setup = h('button', { class: 'btn', onclick: async (ev) => {
    ev.target.disabled = true;
    try { const r = await api('/jail/setup', { method: 'POST' }); toast(`Fatto: pannello aggiornato e ${r.changed} canali sistemati.`); } catch (err) { toast(err.message, true); }
    ev.target.disabled = false;
  } }, 'Sistema permessi e pannello');

  return [
    h('div', { class: 'card' }, h('h2', {}, 'Detenuti', h('span', { class: 'count' }, jailed.length)), h('p', {}, 'Il timer scorre in tempo reale. Gli appelli arrivano in staff-chat con i pulsanti Accetta/Rifiuta.'), list),
    card('jail', { title: 'Impostazioni', fields: [
      { path: 'role', type: 'role', label: 'Ruolo prigione', hint: 'Automatico: "・bannato"' },
      { path: 'channel', type: 'channel', label: 'Canale prigione', hint: 'Automatico: "🔨・bannato"' },
      { path: 'appealChannel', type: 'channel', label: 'Canale appelli', hint: 'Automatico: "appelli" o "staff-chat"' },
      { path: 'appealCooldownHours', type: 'number', label: 'Attesa dopo un rifiuto', hint: 'In ore', max: 720 },
    ] }),
    h('div', { class: 'card' }, h('h2', {}, 'Strumenti'), h('p', {}, 'Nasconde tutti i canali al ruolo prigione e aggiorna il pannello in 🔨・bannato.'), h('div', { class: 'actions' }, setup)),
  ];
}

function renderWelcome() {
  const t = state.saved.welcome.template;
  const capture = h('button', { class: 'btn', onclick: async (ev) => {
    ev.target.disabled = true;
    try { const r = await api('/welcome/capture', { method: 'POST' }); toast(`Benvenuto copiato dal messaggio di ${r.author}.`); await loadSettings(); go('welcome'); } catch (err) { toast(err.message, true); ev.target.disabled = false; }
  } }, 'Ricopia il benvenuto');
  return [
    h('div', { class: 'card' },
      h('h2', {}, 'Messaggio'),
      h('p', {}, t ? `È identico a quello che c'era già: copiato dal messaggio di ${t.author} del ${fmtDate(t.at)}. Su Discord puoi vederlo con /benvenuto prova.` : 'Non ho ancora trovato il benvenuto da copiare.'),
      h('div', { class: 'actions' }, capture)),
    card('welcome', { title: 'Impostazioni', fields: [
      { path: 'enabled', type: 'toggle', label: 'Benvenuto attivo' },
      { path: 'channel', type: 'channel', label: 'Canale del benvenuto', hint: 'Automatico: "📖・general"' },
      { path: 'ping', type: 'toggle', label: 'Tagga il nuovo membro' },
      { path: 'dm', type: 'toggle', label: 'Mandalo anche in privato' },
      { path: 'autoRoles', type: 'roles', label: 'Ruoli automatici', hint: 'Dati a chi entra' },
    ] }),
    card('welcome', { title: 'Entrate e uscite', fields: [
      { path: 'log', type: 'toggle', label: 'Log attivo', hint: 'Chi entra, chi esce e chi l\'ha invitato' },
      { path: 'logChannel', type: 'channel', label: 'Canale', hint: 'Automatico: "📁・join-leave"' },
    ] }),
  ];
}

function renderActivity() {
  const prize = (k, label) => ({ path: k, type: 'number', label, max: 1000000 });
  const days = (d) => ({ path: `rewards.${d}`, type: 'number', label: `Traguardo ${d} giorni`, hint: 'Stelle', max: 1000000 });
  return [
    card('weekly', { title: 'Classifica settimanale', desc: 'Ogni domenica i tre più attivi della settimana (XP di chat e vocale) prendono un ruolo per sette giorni, stelle e XP in più.', fields: [
      { path: 'enabled', type: 'toggle', label: 'Classifica attiva' },
      { path: 'channel', type: 'channel', label: 'Canale', hint: 'Automatico: "🏅・classifica"' },
      { path: 'hour', type: 'number', label: 'Ora di pubblicazione', hint: 'Domenica, ora italiana', max: 23 },
      { path: 'firstRole', type: 'role', label: 'Ruolo del 1°', hint: 'Automatico: "Member Of The Week"' },
      { path: 'secondRole', type: 'role', label: 'Ruolo del 2°', hint: 'Automatico: "Argento della Settimana"' },
      { path: 'thirdRole', type: 'role', label: 'Ruolo del 3°', hint: 'Automatico: "Bronzo della Settimana"' },
      prize('prize1', 'Stelle al 1°'), prize('prize2', 'Stelle al 2°'), prize('prize3', 'Stelle al 3°'),
      { path: 'boost1', type: 'number', label: 'XP in più al 1°', hint: 'In %', max: 500 },
      { path: 'boost2', type: 'number', label: 'XP in più al 2°', hint: 'In %', max: 500 },
      { path: 'boost3', type: 'number', label: 'XP in più al 3°', hint: 'In %', max: 500 },
    ] }),
    card('streak', { title: 'Streak', desc: 'Un messaggio in chat al giorno (giorno italiano) e la streak sale. Stelle ogni giorno, premi ai traguardi, protezioni e ruoli per le streak lunghe.', fields: [
      { path: 'enabled', type: 'toggle', label: 'Streak attiva' },
      { path: 'dm', type: 'toggle', label: 'Messaggio privato ogni giorno', hint: 'Ognuno può disattivarlo per sé' },
      { path: 'remind', type: 'toggle', label: 'Promemoria la sera' },
      { path: 'remindHour', type: 'number', label: 'Ora del promemoria', hint: 'Ora italiana', max: 23 },
      { path: 'remindFrom', type: 'number', label: 'Promemoria da', hint: 'Giorni di streak', max: 1000 },
      { path: 'dailyBase', type: 'number', label: 'Stelle il primo giorno', max: 100000 },
      { path: 'dailyStep', type: 'number', label: 'Stelle in più per ogni giorno', max: 100000 },
      { path: 'dailyMax', type: 'number', label: 'Stelle al giorno, massimo', max: 100000 },
      { path: 'freezeMax', type: 'number', label: 'Protezioni massime', max: 20 },
      days(3), days(7), days(14), days(30), days(60), days(100), days(200), days(365),
      { path: 'everyDays', type: 'number', label: 'Dopo i 365: ogni quanti giorni', max: 1000 },
      { path: 'everyStars', type: 'number', label: 'Dopo i 365: stelle', max: 1000000 },
      { path: 'fireDays', type: 'number', label: 'Ruolo "Streak di Fuoco" da', hint: 'Giorni (0 = mai)', max: 10000 },
      { path: 'fireRole', type: 'role', label: 'Ruolo "Streak di Fuoco"', hint: 'Automatico: lo crea il bot' },
      { path: 'legendDays', type: 'number', label: 'Ruolo "Streak Leggendaria" da', hint: 'Giorni (0 = mai)', max: 10000 },
      { path: 'legendRole', type: 'role', label: 'Ruolo "Streak Leggendaria"', hint: 'Automatico: lo crea il bot' },
    ] }),
    card('account', { title: 'Il mio account', fields: [
      { path: 'channel', type: 'channel', label: 'Canale', hint: 'Automatico: "👤・il-mio-account" (lo crea il bot)' },
    ] }),
  ];
}

// ─── Pagine di tutti ──────────────────────────────────────────────────────

const num = (x) => Number(x ?? 0).toLocaleString('it-IT');
const giorni = (k) => `${num(k)} ${Number(k) === 1 ? 'giorno' : 'giorni'}`;
const WEEKDAY = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
const MEDALS = ['🥇', '🥈', '🥉'];
// Testo scuro sui colori chiari, chiaro su quelli scuri.
function inkFor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.85)';
}
const stat = (label, value, sub, extra = null) => h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, value), sub ? h('span', { class: 'sub' }, sub) : null, extra);

async function renderProfile() {
  const d = await api('/profile');
  const pct = d.need ? Math.min(100, Math.round((d.into / d.need) * 100)) : 0;
  const status = !d.current ? 'Nessuna streak attiva: scrivi un messaggio in chat per accenderla.'
    : d.doneToday ? 'Oggi è già segnata. Torna domani per farla salire.'
      : 'Oggi non hai ancora scritto: si spegne a mezzanotte.';
  const head = h('div', { class: 'profile-head', style: `--u:${d.accent}` },
    h('img', { class: 'avatar', src: d.avatar ?? 'logo.png', alt: '' }),
    h('div', { class: 'who' },
      h('span', { class: 'eyebrow' }, state.guild.name),
      h('h2', {}, d.name),
      h('p', {}, `@${d.username}${d.since ? ` · nel server da ${d.since}` : ''}`),
      d.badges.length ? h('div', { class: 'tags' }, d.badges.map((b) => h('span', { class: 'tag', style: `--c:${b.color}` }, b.text))) : null),
    h('div', { class: 'head-streak', title: 'Streak' }, h('span', { class: `flame${d.current ? '' : ' off'}` }, '🔥'), h('b', {}, num(d.current))));
  const streak = h('div', { class: 'card' },
    h('h2', {}, 'Streak', d.atRisk ? h('span', { class: 'badge yellow' }, 'da salvare oggi') : d.doneToday ? h('span', { class: 'badge green' }, 'segnata oggi') : null),
    h('p', {}, status),
    h('div', { class: 'week' }, d.week.map((w) => h('div', { class: `day ${w.state}`, title: w.day },
      h('small', {}, WEEKDAY[new Date(`${w.day}T12:00:00Z`).getUTCDay()]), h('i', {}, w.state === 'frozen' ? '❄️' : w.state === 'done' ? '🔥' : '')))),
    h('div', { class: 'streak-foot' },
      h('span', { class: 'badge' }, `Record: ${giorni(d.best)}`),
      h('span', { class: 'badge' }, `Protezioni: ${d.freezes}`),
      d.next ? h('span', { class: 'badge yellow' }, `Prossimo traguardo: ${giorni(d.next.days)} · ${d.next.label}`) : h('span', { class: 'badge green' }, 'Tutti i traguardi raggiunti!')));
  const src = `/api/profile/card.png?v=${Date.now()}`;
  return [
    head,
    h('div', { class: 'grid four' },
      stat('Livello', num(d.level), `#${num(d.rank)} in classifica`, h('div', { class: 'bar', title: `${pct}%` }, h('i', { style: `width:${pct}%` }))),
      stat('XP per il prossimo', `${num(d.into)} / ${num(d.need)}`, `${num(d.xp)} XP in tutto`),
      stat('Stelle', num(d.stars), d.starsRank ? `#${num(d.starsRank)} in classifica` : null),
      stat('Questa settimana', `${num(d.weekXp)} XP`, d.weekPos ? `#${d.weekPos} nella classifica settimanale` : 'Non ancora in classifica'),
      stat('Messaggi', num(d.messages), 'Da quando c\'è la streak'),
      stat('In vocale', d.voice, 'Tempo totale'),
      stat('Inviti', num(d.invites), 'Ancora nel server'),
      stat('Giornaliero', giorni(d.daily), 'Di fila con /giornaliero')),
    streak,
    h('div', { class: 'card' },
      h('h2', {}, 'La tua scheda'),
      h('p', {}, 'La stessa che vedi su Discord in "il mio account". Si aggiorna ogni 30 secondi.'),
      h('img', { class: 'account-img', src, alt: 'La tua scheda di Endless', loading: 'lazy' }),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: src, download: 'endless-account.png' }, 'Scarica l\'immagine'))),
  ];
}

async function renderColors() {
  const c = await api('/colors');
  let current = c.current;
  const all = c.families.flatMap((f) => f.roles.map((r) => ({ ...r, family: f.name })));
  const label = h('span', { class: 'muted' });
  const name = h('b', {}, state.me.name);
  const swatches = [];
  const clear = h('button', { class: 'btn', onclick: () => choose(null) }, 'Togli il colore');
  const redraw = () => {
    const r = all.find((x) => x.id === current);
    name.style.color = r?.hex ?? '';
    label.textContent = r ? `${r.family} #${r.n}` : 'Colore normale';
    clear.disabled = !r;
    for (const b of swatches) b.setAttribute('aria-pressed', String(b.dataset.id === current));
  };
  let busy = false;
  async function choose(id) {
    if (busy || id === current) return;
    busy = true;
    try {
      await api('/colors', { method: 'POST', body: { role: id } });
      current = id;
      redraw();
      toast(id ? 'Colore cambiato! Su Discord lo vedi subito.' : 'Colore tolto.');
    } catch (err) { toast(err.message, true); }
    busy = false;
  }
  const families = c.families.map((f) => h('div', { class: 'card' },
    h('h2', {}, f.name),
    h('div', { class: 'swatches' }, f.roles.map((r) => {
      const b = h('button', { class: 'swatch', dataset: { id: r.id }, title: `${f.name} #${r.n}`, 'aria-label': `${f.name} ${r.n}`, style: `--c:${r.hex};color:${inkFor(r.hex)}`, onclick: () => choose(r.id) }, r.n);
      swatches.push(b);
      return b;
    }))));
  redraw();
  if (!all.length) return h('div', { class: 'card' }, h('div', { class: 'empty' }, 'Non ho trovato i ruoli dei colori nel server.'));
  return [
    h('div', { class: 'card' },
      h('h2', {}, 'Anteprima'),
      h('p', {}, `Così ti vedono gli altri in chat. Puoi cambiarlo anche dal canale ${c.channel ? `#${c.channel}` : 'colori'} su Discord.`),
      h('div', { class: 'preview' }, h('img', { src: state.me.avatar ?? 'logo.png', alt: '' }),
        h('div', {}, h('div', {}, name, h('small', {}, 'oggi')), h('p', {}, 'Ciao a tutti! 👋'))),
      h('div', { class: 'actions' }, label, clear)),
    h('div', { class: 'families' }, families),
  ];
}

async function renderBoards() {
  const data = await api('/leaderboard');
  const TABS = { levels: ['Livelli', (x) => `Lv ${num(x.level)} · ${num(x.value)} XP`], stars: ['Stelle', (x) => `${num(x.value)} ⭐`], week: ['Settimana', (x) => `${num(x.value)} XP`] };
  const box = h('div');
  const filters = h('div', { class: 'filters' });
  const row = (x, fmt) => h('div', { class: `row${x.id === state.me.id ? ' mine' : ''}` },
    h('span', { class: 'pos' }, MEDALS[x.pos - 1] ?? `#${x.pos}`),
    h('img', { src: x.avatar ?? 'logo.png', alt: '' }),
    h('div', { class: 'grow' }, h('b', { style: x.color ? `color:${x.color}` : null }, x.name)),
    h('span', { class: 'value' }, fmt(x)));
  const show = (key) => {
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.key === key));
    const { top, me } = data[key]; const [, fmt] = TABS[key];
    box.replaceChildren(top.length
      ? h('div', { class: 'list' }, top.map((x) => row(x, fmt)), me ? [h('div', { class: 'gap-row' }, '⋯'), row(me, fmt)] : null)
      : h('div', { class: 'empty' }, key === 'week' ? 'Questa settimana nessuno ha ancora fatto XP.' : 'Ancora nessuno in classifica.'));
  };
  filters.append(...Object.entries(TABS).map(([k, [t]]) => h('button', { dataset: { key: k }, onclick: () => show(k) }, t)));
  show('levels');
  return h('div', { class: 'card' }, h('h2', {}, 'Classifiche'), h('p', {}, 'I primi 10. La settimanale si chiude ogni domenica: i primi tre vincono ruoli e stelle.'), filters, box);
}

async function renderPrefs() {
  const d = await api('/profile');
  const p = d.prefs;
  const save = async (body, ok) => {
    try {
      const r = await api('/prefs', { method: 'POST', body });
      Object.assign(p, r);
      if (body.voice) vname.value = r.voice.name; // com'è stato salvato davvero
      toast(ok);
    } catch (err) { toast(err.message, true); }
  };
  const field = (label, hint, control) => h('div', { class: 'field' }, h('label', {}, h('b', {}, label), hint ? h('span', {}, hint) : null), control);
  const sw = (checked, onchange) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (ev) => onchange(ev.target.checked) }), h('span'));
  const v = { ...p.voice };
  const vname = h('input', { type: 'text', maxLength: 90, value: v.name, placeholder: `🔊・${d.name}` });
  return [
    h('div', { class: 'card' },
      h('h2', {}, 'Streak'),
      field('Messaggi privati della streak', 'Ogni giorno la scheda e, la sera, un promemoria se non hai ancora scritto. La streak continua anche se li spegni.',
        sw(p.streakDm, (on) => save({ streakDm: on }, on ? 'Messaggi della streak attivi.' : 'Messaggi della streak spenti.')))),
    h('div', { class: 'card' },
      h('h2', {}, 'La tua vocale temporanea'),
      h('p', {}, 'Quando entri in "Crea una Max 2, 3 o 4" il bot crea la tua vocale con queste impostazioni. Dentro la vocale trovi il pannello per cambiarle al volo.'),
      field('Nome', 'Vuoto: il tuo nome nel server', vname),
      field('Bloccata', 'Entra solo chi permetti tu', sw(v.locked, (on) => { v.locked = on; })),
      field('Nascosta', 'La vede solo chi è dentro o chi permetti tu', sw(v.hidden, (on) => { v.hidden = on; })),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => save({ voice: { ...v, name: vname.value } }, 'Salvato: la prossima vocale sarà così.') }, 'Salva'))),
  ];
}

const CASE = {
  ban: ['Prigione', 'red'], unban: ['Liberato', 'green'], kick: ['Espulso', 'red'], timeout: ['Mute', 'yellow'], untimeout: ['Mute tolto', 'green'],
  warn: ['Warn', 'yellow'], quarantine: ['Quarantena', 'red'], unquarantine: ['Quarantena tolta', 'green'], lockdown: ['Lockdown', 'red'], unlock: ['Sblocco', 'green'],
  antinuke: ['Anti-nuke', 'red'], antiraid: ['Anti-raid', 'red'], antispam: ['Anti-spam', 'yellow'], clear: ['Pulizia', ''], info: ['Info', ''],
};

function caseList(cases) {
  if (!cases.length) return h('div', { class: 'empty' }, 'Nessun caso, per ora.');
  return h('div', { class: 'list' }, cases.map((c) => {
    const [label, color] = CASE[c.type] ?? [c.type, ''];
    return h('div', { class: 'row' },
      h('img', { src: c.user?.avatar ?? 'logo.png', alt: '' }),
      h('div', { class: 'grow' },
        h('b', {}, `${c.user?.name ?? c.user_id}`),
        h('small', {}, [`#${c.id}`, c.reason, fmtDuration(c.duration), `da ${c.mod?.name ?? '?'}`, fmtDate(c.created_at)].filter(Boolean).join(' · '))),
      h('span', { class: `badge ${color}` }, label));
  }));
}

async function renderCases() {
  const cases = await api('/cases');
  const types = [...new Set(cases.map((c) => c.type))];
  const box = h('div');
  const filters = h('div', { class: 'filters' });
  const show = (type) => {
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.type === type));
    box.replaceChildren(caseList(type === 'all' ? cases : cases.filter((c) => c.type === type)));
  };
  filters.append(h('button', { dataset: { type: 'all' }, onclick: () => show('all') }, 'Tutti'),
    ...types.map((t) => h('button', { dataset: { type: t }, onclick: () => show(t) }, CASE[t]?.[0] ?? t)));
  show('all');
  return h('div', { class: 'card' }, h('h2', {}, 'Ultimi casi', h('span', { class: 'count' }, cases.length)), filters, box);
}

// ─── Avvio ────────────────────────────────────────────────────────────────

async function loadSettings() {
  state.saved = await api('/settings');
  state.draft = structuredClone(state.saved);
  refreshSavebar();
}

$('#save').addEventListener('click', async () => {
  const btn = $('#save');
  btn.disabled = true;
  try {
    for (const key of dirtyKeys()) {
      const { template, panelMessageId, ...rest } = state.draft[key];
      state.saved[key] = { ...(await api(`/settings/${key}`, { method: 'PATCH', body: rest })), template: state.saved[key].template };
      state.draft[key] = structuredClone(state.saved[key]);
    }
    toast('Salvato! ✨');
  } catch (err) {
    toast(err.message, true);
  }
  btn.disabled = false;
  refreshSavebar();
});
$('#discard').addEventListener('click', () => { state.draft = structuredClone(state.saved); refreshSavebar(); go(state.page); });
window.addEventListener('beforeunload', (ev) => { if (dirtyKeys().length) ev.preventDefault(); });

// Le icone scritte nella pagina (data-icon="...").
function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) el.replaceWith(icon(el.dataset.icon));
}

const LOGIN_ERRORS = {
  link: 'Il link è scaduto o è già stato usato: scrivi di nuovo /dashboard su Discord.',
  annullato: 'Accesso annullato. Riprova quando vuoi.',
  discord: 'Discord non ha risposto: riprova tra poco.',
  oauth: 'L\'accesso con Discord non è ancora attivo: per ora scrivi /dashboard su Discord e premi “Apri la dashboard”.',
};

async function showGate(message) {
  const info = await fetch('/public').then((r) => r.json()).catch(() => ({}));
  if (info.icon) $('#gate-icon').src = info.icon;
  if (info.invite) for (const a of document.querySelectorAll('.join')) a.href = info.invite;
  if (!info.oauth) {
    $('#gate-login').removeAttribute('href');
    $('#gate-login').classList.add('soft');
    $('#gate-login').lastChild.textContent = 'Scrivi /dashboard su Discord';
  }
  if (message) $('#gate-msg').replaceChildren(message);
  document.body.classList.add('gated');
  $('#gate').hidden = false;
}

async function start() {
  hydrateIcons();
  const params = new URLSearchParams(location.search);
  const error = LOGIN_ERRORS[params.get('errore')];
  if (params.has('errore')) history.replaceState(null, '', location.pathname + location.hash);
  try {
    const me = await api('/me');
    state.me = me.user;
    state.level = me.level;
    state.guild = me.guild;
    if (isStaff()) [state.guild] = await Promise.all([api('/guild'), loadSettings()]);
  } catch (err) {
    return showGate(err.status === 403 ? 'Non sei nel server Endless: entra con il pulsante in alto, poi torna qui.' : error);
  }

  fetch('/public').then((r) => r.json()).then((info) => { for (const a of document.querySelectorAll('.join')) a.href = info.invite; }).catch(() => {});
  if (state.guild.icon) document.querySelector('.brand img').src = state.guild.icon;
  $('#app').hidden = false;
  $('#nav').replaceChildren(
    ...Object.entries(MEMBER_PAGES).map(([id, p]) => h('button', { dataset: { page: id }, onclick: () => go(id) }, h('span', {}, p.title))),
    ...(isStaff() ? [h('span', { class: 'nav-sep' }), h('button', { dataset: { page: 'staff' }, onclick: () => go('home') }, icon('lock'), h('span', {}, 'Staff'))] : []),
  );
  document.querySelector('.brand').href = '#profile';
  $('#me').replaceChildren(
    h('img', { src: state.me.avatar ?? 'logo.png', alt: '', title: `${state.me.name} ・ ${{ owner: 'Proprietario', staff: 'Staff' }[state.level] ?? 'Membro'}` }),
    h('button', { title: 'Esci', onclick: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.reload(); } }, icon('logout')));
  window.addEventListener('hashchange', () => {
    const next = location.hash.slice(1);
    if (allowed(next) && next !== state.page) go(next);
  });
  const page = location.hash.slice(1);
  go(allowed(page) ? page : 'profile');
}

start();
