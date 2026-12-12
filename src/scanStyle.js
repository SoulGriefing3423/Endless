import { writeFileSync, mkdirSync } from 'node:fs';
import { Client, GatewayIntentBits, ChannelType } from 'discord.js';
import { config } from './config.js';

// Uso: npm run stile
// Salva per intero i messaggi "di presentazione" del server: quelli inviati da
// webhook (Endless | Info, Colori, Perks…) e dai bot Endless già presenti.
// Servono a copiare stile di scrittura, impaginazione e grafiche.
const MESSAGES_PER_CHANNEL = 100;

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

const isStyleSource = (msg) =>
  Boolean(msg.webhookId) || (msg.author.bot && msg.author.username.toLowerCase().includes('endless'));

function serialize(msg, channel) {
  return {
    channel: channel.name,
    sender: msg.author.username,
    viaWebhook: Boolean(msg.webhookId),
    date: msg.createdAt.toISOString(),
    content: msg.content,
    embeds: msg.embeds.map((em) => em.toJSON()),
    components: msg.components.map((row) => row.toJSON()),
    attachments: msg.attachments.map((a) => ({ name: a.name, url: a.url, type: a.contentType })),
  };
}

function toMarkdown(items) {
  const out = ['# Stile dei messaggi di Endless', `_${items.length} messaggi da webhook e bot Endless_`, ''];
  let lastChannel = null;
  for (const m of items) {
    if (m.channel !== lastChannel) {
      out.push(`\n## #${m.channel}`);
      lastChannel = m.channel;
    }
    out.push(`\n### ${m.sender}${m.viaWebhook ? ' (webhook)' : ''} · ${m.date.slice(0, 10)}`);
    if (m.content) out.push('**Testo:**', '```', m.content, '```');
    m.embeds.forEach((em, i) => {
      out.push(`**Embed ${i + 1}**${em.color != null ? ` · colore #${em.color.toString(16).padStart(6, '0')}` : ''}`);
      if (em.author?.name) out.push(`- Autore: ${em.author.name}${em.author.icon_url ? ' (con icona)' : ''}`);
      if (em.title) out.push(`- Titolo: ${em.title}`);
      if (em.description) out.push('- Descrizione:', '```', em.description, '```');
      for (const f of em.fields ?? []) out.push(`- Campo${f.inline ? ' (inline)' : ''}: **${f.name}**`, '```', f.value, '```');
      if (em.image?.url) out.push(`- Immagine: ${em.image.url}`);
      if (em.thumbnail?.url) out.push(`- Miniatura: ${em.thumbnail.url}`);
      if (em.footer?.text) out.push(`- Footer: ${em.footer.text}`);
    });
    for (const row of m.components) {
      const parts = (row.components ?? []).map((c) => {
        if (c.type === 2) return `[bottone${c.style === 5 ? ' link' : ''}: ${c.emoji?.name ? c.emoji.name + ' ' : ''}${c.label ?? ''}]`;
        if (c.type === 3) return `[menu: ${c.placeholder ?? ''} → ${(c.options ?? []).map((o) => `${o.emoji?.name ?? ''} ${o.label}`).join(' | ')}]`;
        return `[componente tipo ${c.type}]`;
      });
      if (parts.length) out.push(`- Componenti: ${parts.join(' ')}`);
    }
    for (const a of m.attachments) out.push(`- Allegato: ${a.name}`);
    for (const f of m.media ?? []) out.push(`- File salvato → ${f}`);
  }
  return out.join('\n') + '\n';
}

// Scarica le grafiche (banner, immagini degli embed, allegati, icona, emoji)
// in snapshot/media, così si possono studiare e riprodurre nello stesso stile.
const MAX_FILE = 8 * 1024 * 1024;
const MAX_TOTAL = 80 * 1024 * 1024;

async function downloadMedia(guild, items) {
  const dir = 'snapshot/media';
  mkdirSync(`${dir}/emoji`, { recursive: true });
  const saved = new Map();
  let total = 0;
  let n = 0;

  const save = async (url, base) => {
    if (!url || saved.has(url) || total > MAX_TOTAL) return saved.get(url);
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_FILE) return null;
      const ext = (new URL(url).pathname.match(/\.(png|jpe?g|gif|webp|mp4)$/i)?.[1] ?? 'png').toLowerCase();
      const file = `${base}.${ext}`;
      writeFileSync(file, buf);
      total += buf.length;
      saved.set(url, file);
      return file;
    } catch {
      return null;
    }
  };

  if (guild.icon) await save(guild.iconURL({ size: 1024, extension: 'png' }), `${dir}/icona-server`);
  if (guild.banner) await save(guild.bannerURL({ size: 2048 }), `${dir}/banner-server`);
  for (const em of (await guild.emojis.fetch()).values()) {
    await save(em.imageURL({ size: 128, extension: em.animated ? 'gif' : 'png' }), `${dir}/emoji/${em.name}`);
  }

  for (const m of items) {
    const slug = m.channel.replace(/[^\p{L}\p{N}-]+/gu, '').slice(0, 30) || 'canale';
    const media = [];
    for (const em of m.embeds) {
      for (const [kind, url] of [['immagine', em.image?.url], ['miniatura', em.thumbnail?.url], ['autore', em.author?.icon_url], ['footer', em.footer?.icon_url]]) {
        const file = await save(url, `${dir}/${String(++n).padStart(3, '0')}-${slug}-${kind}`);
        if (file) media.push(`${kind}: ${file}`);
      }
    }
    for (const a of m.attachments) {
      const file = await save(a.url, `${dir}/${String(++n).padStart(3, '0')}-${slug}-allegato`);
      if (file) media.push(`allegato: ${file}`);
    }
    m.media = media;
  }
  console.log(`  🖼️ ${saved.size} immagini salvate in ${dir} (${(total / 1024 / 1024).toFixed(1)} MB)`);
}

client.once('clientReady', async () => {
  try {
    const guild = await client.guilds.fetch(config.guildId);
    await guild.channels.fetch();
    console.log(`🎨 Lettura dello stile di "${guild.name}"…`);
    const items = [];
    const channels = [...guild.channels.cache.values()]
      .filter((c) => c.isTextBased?.() && c.viewable && c.type !== ChannelType.GuildVoice)
      .sort((a, b) => a.rawPosition - b.rawPosition);
    for (const channel of channels) {
      const msgs = await channel.messages.fetch({ limit: MESSAGES_PER_CHANNEL }).catch(() => null);
      if (!msgs) continue;
      const found = [...msgs.values()].filter(isStyleSource).reverse().map((m) => serialize(m, channel));
      if (found.length) console.log(`  #${channel.name}: ${found.length}`);
      items.push(...found);
    }
    mkdirSync('snapshot', { recursive: true });
    await downloadMedia(guild, items);
    writeFileSync('snapshot/style.json', JSON.stringify(items, null, 2));
    writeFileSync('snapshot/STYLE.md', toMarkdown(items));
    console.log(`\n✅ Fatto! ${items.length} messaggi salvati in snapshot/STYLE.md`);
    console.log('   Ora scrivi: npm run invia');
  } catch (err) {
    console.error('❌ Lettura stile fallita:', err.message);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(config.token);
