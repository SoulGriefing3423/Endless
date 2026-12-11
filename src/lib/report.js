const TYPE_ICON = {
  GuildText: '#', GuildVoice: '🔊', GuildAnnouncement: '📢', GuildForum: '🗂️',
  GuildStageVoice: '🎙️', GuildMedia: '🖼️', GuildCategory: '📁',
};

const top = (obj, n = 5) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

export function buildReport(s) {
  const g = s.guild;
  const out = [];
  const p = (line = '') => out.push(line);

  p(`# Scansione server: ${g.name}`);
  p(`_${s.scannedAt}_`);
  p();
  p('## Panoramica');
  p(`- Membri: **${g.members}** (${g.humans} persone, ${g.bots} bot) · Boost: livello ${g.boostTier} (${g.boosts})`);
  p(`- Lingua: ${g.locale} · Verifica: ${g.verificationLevel} · Vanity: ${g.vanity ?? '—'}`);
  p(`- Descrizione: ${g.description ?? '—'}`);
  p(`- Icona: ${g.icon ?? '—'}`);
  p(`- Banner: ${g.banner ?? '—'} · Splash: ${g.splash ?? '—'}`);
  p(`- Canale di sistema: ${g.systemChannel ?? '—'} · Regole: ${g.rulesChannel ?? '—'}`);
  p(`- Funzionalità: ${g.features.join(', ') || '—'}`);
  p();

  p('## Stile');
  p('**Decorazioni nei nomi dei canali** (prefisso → quante volte):');
  for (const [d, n] of s.style.channelDecorations.slice(0, 15)) p(`- \`${d}\` × ${n}`);
  p();
  p('**Colori dei ruoli:**');
  for (const r of s.style.roleColors.slice(0, 30)) p(`- ${r.color} — ${r.role}`);
  p();
  p(`**Emoji custom (${s.emojis.length}):** ${s.emojis.map((e) => `:${e.name}:`).join(' ') || '—'}`);
  p(`**Sticker:** ${s.stickers.join(', ') || '—'}`);
  p();

  p('## Bot esterni da sostituire');
  if (!s.bots.length) p('Nessun altro bot trovato.');
  for (const b of s.bots) {
    const a = b.activity;
    p(`### ${b.name}`);
    p(`- Ruoli: ${b.roles.join(', ') || '—'}${b.administrator ? ' · ⚠️ Amministratore' : ''}`);
    p(`- Funzioni probabili: ${b.guessedFeatures.join(', ') || 'da capire dall\'attività'}`);
    p(`- Messaggi recenti: ${a.messages} · Canali: ${top(a.channels).map(([c, n]) => `#${c} (${n})`).join(', ') || '—'}`);
    if (Object.keys(a.interactionCommands).length) p(`- Slash command usati: ${top(a.interactionCommands, 10).map(([c, n]) => `/${c} (${n})`).join(', ')}`);
    if (Object.keys(a.embedColors).length) p(`- Colori embed: ${top(a.embedColors).map(([c, n]) => `${c} (${n})`).join(', ')}`);
    if (a.embedTitles.length) p(`- Titoli embed: ${a.embedTitles.join(' | ')}`);
    if (a.buttons.length) p(`- Bottoni: ${a.buttons.join(', ')}`);
    if (a.selectMenus.length) p(`- Menu a tendina: ${a.selectMenus.join(', ')}`);
    if (a.reactions.length) p(`- Reazioni sui suoi messaggi: ${a.reactions.join(' · ')}`);
    for (const sample of a.samples) p(`  - > ${sample}`);
    p();
  }
  if (s.prefixCommands.length) {
    p('**Comandi a prefisso scritti dagli utenti:** ' + s.prefixCommands.map(([c, n]) => `\`${c}\` (${n})`).join(', '));
    p();
  }

  p('## Struttura canali');
  for (const group of s.structure) {
    if (!group.channels.length && !group.category) continue;
    p(group.category ? `**📁 ${group.category.name}**` : '**(senza categoria)**');
    for (const c of group.channels) {
      const extra = [c.topic && `“${c.topic.slice(0, 80).replace(/\n/g, ' ')}”`, c.slowmode && `slowmode ${c.slowmode}s`, c.nsfw && 'nsfw', c.tags?.length && `tag: ${c.tags.join(', ')}`].filter(Boolean).join(' · ');
      p(`- ${TYPE_ICON[c.type] ?? '•'} ${c.name}${extra ? ' — ' + extra : ''}`);
    }
    p();
  }

  p('## Ruoli (dall\'alto)');
  for (const r of s.roles) {
    const flags = [r.hoist && 'separato', r.managedByBot && `gestito da ${r.managedByBot}`, r.keyPermissions.length && r.keyPermissions.join('/')].filter(Boolean).join(' · ');
    p(`- ${r.color ?? '(nessun colore)'} **${r.name}** — ${r.members} membri${flags ? ' · ' + flags : ''}`);
  }
  p();

  p('## Automod, integrazioni, webhook');
  p('**Regole AutoMod:**');
  if (Array.isArray(s.automod)) for (const r of s.automod) p(`- ${r.name} (${r.enabled ? 'attiva' : 'spenta'}) — creata da ${r.creator}`);
  else p(`- non leggibile: ${s.automod?.error}`);
  p('**Integrazioni:**');
  if (Array.isArray(s.integrations)) for (const i of s.integrations) p(`- ${i.name} (${i.type})`);
  else p(`- non leggibili: ${s.integrations?.error}`);
  p('**Webhook:**');
  if (Array.isArray(s.webhooks)) for (const w of s.webhooks) p(`- ${w.name} → #${w.channel}${w.application ? ' (di un\'app)' : ''}`);
  else p(`- non leggibili: ${s.webhooks?.error}`);
  p();

  if (s.welcomeScreen && !s.welcomeScreen.error) {
    p('## Schermata di benvenuto');
    p(s.welcomeScreen.description ?? '—');
    for (const c of s.welcomeScreen.channels) p(`- ${c.emoji ?? ''} #${c.channel}: ${c.description}`);
    p();
  }
  if (s.onboarding && !s.onboarding.error && s.onboarding.enabled) {
    p('## Onboarding');
    for (const q of s.onboarding.prompts) p(`- ${q.title}: ${q.options.join(', ')}`);
    p();
  }
  if (s.unreadableChannels.length) p(`_Canali non leggibili: ${s.unreadableChannels.join(', ')}_`);
  return out.join('\n') + '\n';
}
