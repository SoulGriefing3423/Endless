// Trascrizione di un ticket: una pagina HTML in stile Discord scuro, salvata
// nel database e aperta dal sito del bot con un link segreto (/t/<codice>).
import { randomBytes } from 'node:crypto';
import { loadFile, saveFile } from './db.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Markdown di Discord, quello che serve per leggere un ticket.
function md(text, guild) {
  let h = esc(text);
  h = h.replace(/```(?:\w+\n)?([\s\S]*?)```/g, (_, c) => `<pre>${c}</pre>`);
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  h = h.replace(/^### (.+)$/gm, '<h4>$1</h4>').replace(/^## (.+)$/gm, '<h3>$1</h3>').replace(/^# (.+)$/gm, '<h2>$1</h2>');
  h = h.replace(/^-# (.+)$/gm, '<small>$1</small>');
  h = h.replace(/^&gt; ?(.*)$/gm, '<blockquote>$1</blockquote>');
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<u>$1</u>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/~~(.+?)~~/g, '<s>$1</s>');
  h = h.replace(/&lt;a?:(\w+):(\d+)&gt;/g, (_, n, id) => `<img class="emoji" alt=":${n}:" title=":${n}:" src="https://cdn.discordapp.com/emojis/${id}.webp?size=48">`);
  h = h.replace(/&lt;@!?(\d+)&gt;/g, (_, id) => `<span class="mention">@${esc(guild?.members.cache.get(id)?.displayName ?? guild?.client.users.cache.get(id)?.username ?? id)}</span>`);
  h = h.replace(/&lt;@&amp;(\d+)&gt;/g, (_, id) => `<span class="mention">@${esc(guild?.roles.cache.get(id)?.name ?? id)}</span>`);
  h = h.replace(/&lt;#(\d+)&gt;/g, (_, id) => `<span class="mention">#${esc(guild?.channels.cache.get(id)?.name ?? id)}</span>`);
  h = h.replace(/&lt;t:(\d+)(?::\w)?&gt;/g, (_, t) => `<span class="time">${new Date(Number(t) * 1000).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })}</span>`);
  h = h.replace(/\bhttps?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  return h.replace(/\n/g, '<br>');
}

// Testo dei messaggi a componenti (quelli nuovi del bot).
function componentText(components = []) {
  const out = [];
  const walk = (list) => {
    for (const c of list ?? []) {
      const d = c.data ?? c;
      if (d.type === 10 && d.content) out.push(d.content);
      if (c.components) walk(c.components);
      if (c.component) walk([c.component]);
    }
  };
  walk(components);
  return out.join('\n\n');
}

function messageHtml(m, guild) {
  const name = m.member?.displayName ?? m.author.displayName ?? m.author.username;
  const color = m.member?.displayHexColor && m.member.displayHexColor !== '#000000' ? m.member.displayHexColor : '#f2f3f5';
  const time = new Date(m.createdTimestamp).toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const parts = [];
  if (m.content) parts.push(`<div class="text">${md(m.content, guild)}</div>`);
  const comp = componentText(m.components);
  if (comp) parts.push(`<div class="card">${md(comp, guild)}</div>`);
  for (const em of m.embeds ?? []) {
    const bar = em.hexColor ?? '#5865f2';
    const fields = (em.fields ?? []).map((f) => `<div class="field"><b>${md(f.name, guild)}</b><div>${md(f.value, guild)}</div></div>`).join('');
    parts.push(`<div class="embed" style="border-color:${esc(bar)}">${em.author?.name ? `<div class="eauthor">${esc(em.author.name)}</div>` : ''}${em.title ? `<div class="etitle">${md(em.title, guild)}</div>` : ''}${em.description ? `<div>${md(em.description, guild)}</div>` : ''}${fields}</div>`);
  }
  for (const a of m.attachments?.values?.() ?? []) {
    const isImg = /^image\//.test(a.contentType ?? '') || /\.(png|jpe?g|gif|webp)$/i.test(a.name ?? '');
    parts.push(isImg
      ? `<a class="att" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(a.url)}" alt="${esc(a.name)}"></a>`
      : `<a class="file" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">📎 ${esc(a.name)}</a>`);
  }
  if (!parts.length) return '';
  const bot = m.author.bot ? '<span class="bot">BOT</span>' : '';
  return `<div class="msg"><img class="av" src="${esc(m.author.displayAvatarURL({ size: 64 }))}" alt=""><div class="body"><div class="head"><span class="name" style="color:${esc(color)}">${esc(name)}</span>${bot}<span class="when">${time}</span></div>${parts.join('')}</div></div>`;
}

// Tutti i messaggi del canale, dal primo all'ultimo (al massimo 2000).
export async function fetchAll(channel, max = 2000) {
  const out = [];
  let before;
  while (out.length < max) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    out.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return out.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
}

export function transcriptHtml({ guild, title, subtitle, info, messages }) {
  const rows = info.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#07070b;color:#dbdee1;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{padding:32px 20px 24px;text-align:center;background:radial-gradient(ellipse at 50% 120%,rgba(88,101,242,.28),transparent 70%)}
header img{width:64px;height:64px;border-radius:18px;box-shadow:0 0 40px #5865f2}
h1{margin:14px 0 4px;font-size:28px;color:#fff}header p{margin:0;color:#949ba4}
.info{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:900px;margin:18px auto 0}
.info div{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:8px 14px;display:flex;flex-direction:column;min-width:120px}
.info span{font-size:12px;color:#949ba4;text-transform:uppercase;letter-spacing:.04em}.info b{color:#fff;font-weight:600}
main{max-width:900px;margin:0 auto;padding:10px 16px 60px}
.msg{display:flex;gap:14px;padding:10px 8px;border-radius:8px}.msg:hover{background:rgba(255,255,255,.03)}
.av{width:40px;height:40px;border-radius:50%;flex:none}.body{min-width:0;flex:1}
.head{display:flex;align-items:baseline;gap:8px}.name{font-weight:600}.when{font-size:12px;color:#949ba4}
.bot{background:#5865f2;color:#fff;font-size:10px;font-weight:700;border-radius:4px;padding:1px 5px}
.text{word-wrap:break-word}.card,.embed{background:#111118;border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:10px 14px;margin-top:6px}
.embed{border-left:4px solid}.etitle{font-weight:700;color:#fff}.eauthor{font-size:13px;color:#fff;font-weight:600}.field{margin-top:6px}
blockquote{margin:2px 0;padding-left:10px;border-left:4px solid #4e5058}pre{background:#0b0b10;border-radius:6px;padding:8px;white-space:pre-wrap}
code{background:#0b0b10;border-radius:4px;padding:1px 4px}small{color:#949ba4}h2,h3,h4{margin:6px 0;color:#fff}
a{color:#00a8fc}.mention{background:rgba(88,101,242,.3);color:#c9cdfb;border-radius:3px;padding:0 2px}
.emoji{width:22px;height:22px;vertical-align:-5px}.att img{max-width:min(420px,100%);border-radius:8px;margin-top:6px;display:block}
.file{display:inline-block;margin-top:6px;background:#111118;border:1px solid rgba(255,255,255,.07);border-radius:8px;padding:8px 12px}
footer{text-align:center;color:#4e5058;font-size:12px;padding-bottom:30px}
</style></head><body><header>${guild?.iconURL() ? `<img src="${esc(guild.iconURL({ size: 128 }))}" alt="">` : ''}
<h1>${esc(title)}</h1><p>${esc(subtitle)}</p><div class="info">${rows}</div></header>
<main>${messages.map((m) => messageHtml(m, guild)).join('')}</main><footer>Endless · trascrizione salvata dal bot</footer></body></html>`;
}

export async function saveTranscript(html) {
  const token = randomBytes(24).toString('base64url');
  await saveFile(`transcripts/${token}.html`, Buffer.from(html));
  return token;
}

export const loadTranscript = (token) => (/^[\w-]{20,64}$/.test(token) ? loadFile(`transcripts/${token}.html`) : null);
