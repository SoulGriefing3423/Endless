import { ChannelType, PermissionsBitField } from 'discord.js';
import { guessFeatures } from './knownBots.js';

const MESSAGES_PER_CHANNEL = 50;
const hex = (n) => (n ? '#' + n.toString(16).padStart(6, '0') : null);
const safe = async (fn, fallback = null) => {
  try { return await fn(); } catch (err) { return fallback ?? { error: err.message }; }
};

const KEY_PERMS = ['Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers',
  'KickMembers', 'ModerateMembers', 'ManageMessages', 'MentionEveryone', 'ManageWebhooks'];

function channelInfo(c) {
  return {
    id: c.id,
    name: c.name,
    type: ChannelType[c.type],
    position: c.rawPosition,
    topic: c.topic ?? null,
    nsfw: c.nsfw ?? false,
    slowmode: c.rateLimitPerUser ?? 0,
    userLimit: c.userLimit ?? undefined,
    tags: c.availableTags?.map((t) => `${t.emoji?.name ?? ''}${t.name}`) ?? undefined,
    overwrites: c.permissionOverwrites?.cache.map((o) => ({
      target: o.type === 0 ? c.guild.roles.cache.get(o.id)?.name ?? o.id : `user:${c.guild.members.cache.get(o.id)?.user.tag ?? o.id}`,
      allow: o.allow.toArray(),
      deny: o.deny.toArray(),
    })) ?? [],
  };
}

// Prefisso decorativo di un nome canale: tutto ciò che precede la prima lettera/cifra.
function decoration(name) {
  const m = name.match(/^([^\p{L}\p{N}]*)/u);
  return m ? m[1] : '';
}

export async function scanGuild(guild, log = () => {}) {
  log('Lettura server, ruoli e membri…');
  await guild.fetch();
  await guild.members.fetch();
  await guild.channels.fetch();
  const me = guild.members.me;

  const info = {
    id: guild.id,
    name: guild.name,
    description: guild.description,
    icon: guild.iconURL({ size: 1024, extension: 'png' }),
    banner: guild.bannerURL({ size: 2048 }),
    splash: guild.splashURL({ size: 2048 }),
    vanity: guild.vanityURLCode,
    locale: guild.preferredLocale,
    features: guild.features,
    boostTier: guild.premiumTier,
    boosts: guild.premiumSubscriptionCount,
    verificationLevel: guild.verificationLevel,
    members: guild.memberCount,
    humans: guild.members.cache.filter((m) => !m.user.bot).size,
    bots: guild.members.cache.filter((m) => m.user.bot).size,
    systemChannel: guild.systemChannel?.name ?? null,
    rulesChannel: guild.rulesChannel?.name ?? null,
    afkChannel: guild.afkChannel?.name ?? null,
  };

  const roles = guild.roles.cache
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: hex(r.color),
      icon: r.iconURL() ?? r.unicodeEmoji ?? null,
      position: r.position,
      hoist: r.hoist,
      mentionable: r.mentionable,
      managedByBot: r.tags?.botId ? guild.members.cache.get(r.tags.botId)?.user.tag ?? r.tags.botId : null,
      members: r.members.size,
      keyPermissions: r.permissions.toArray().filter((p) => KEY_PERMS.includes(p)),
    }));

  // Struttura canali: categorie in ordine, con i canali figli.
  const all = [...guild.channels.cache.values()].filter((c) => !c.isThread());
  const categories = all.filter((c) => c.type === ChannelType.GuildCategory).sort((a, b) => a.rawPosition - b.rawPosition);
  const structure = [
    { category: null, channels: all.filter((c) => !c.parentId && c.type !== ChannelType.GuildCategory).sort((a, b) => a.rawPosition - b.rawPosition).map(channelInfo) },
    ...categories.map((cat) => ({
      category: channelInfo(cat),
      channels: all.filter((c) => c.parentId === cat.id).sort((a, b) => a.rawPosition - b.rawPosition).map(channelInfo),
    })),
  ];

  const decorations = {};
  for (const c of all) {
    const d = decoration(c.name);
    if (d) decorations[d] = (decorations[d] ?? 0) + 1;
  }

  log('Lettura emoji, sticker, automod, integrazioni, webhook…');
  const emojis = guild.emojis.cache.map((e) => ({ name: e.name, animated: e.animated, id: e.id }));
  const stickers = (await safe(() => guild.stickers.fetch(), new Map())).map?.((s) => s.name) ?? [];
  const automod = await safe(async () => (await guild.autoModerationRules.fetch()).map((r) => ({
    name: r.name, enabled: r.enabled, trigger: r.triggerType, actions: r.actions.map((a) => a.type),
    creator: guild.members.cache.get(r.creatorId)?.user.tag ?? r.creatorId,
  })));
  const integrations = await safe(async () => (await guild.fetchIntegrations()).map((i) => ({
    name: i.name, type: i.type, application: i.application?.name ?? null, applicationId: i.application?.id ?? null,
    scopes: i.scopes ?? [],
  })));
  const webhooks = await safe(async () => (await guild.fetchWebhooks()).map((w) => ({
    name: w.name, channel: w.channel?.name ?? w.channelId, owner: w.owner?.tag ?? null,
    application: w.applicationId ?? null,
  })));
  const welcomeScreen = await safe(async () => {
    const ws = await guild.fetchWelcomeScreen();
    return { description: ws.description, channels: ws.welcomeChannels.map((c) => ({ channel: c.channel?.name, description: c.description, emoji: c.emoji?.name })) };
  });
  const onboarding = await safe(async () => {
    const o = await guild.fetchOnboarding();
    return { enabled: o.enabled, prompts: o.prompts.map((p) => ({ title: p.title, options: p.options.map((x) => x.title) })) };
  });
  const scheduledEvents = await safe(async () => (await guild.scheduledEvents.fetch()).map((e) => ({ name: e.name, start: e.scheduledStartAt })));

  // Bot presenti.
  const bots = {};
  for (const m of guild.members.cache.filter((m) => m.user.bot && m.id !== me.id).values()) {
    bots[m.id] = {
      id: m.id,
      name: m.user.tag,
      joined: m.joinedAt,
      roles: m.roles.cache.filter((r) => r.id !== guild.id).map((r) => r.name),
      administrator: m.permissions.has(PermissionsBitField.Flags.Administrator),
      guessedFeatures: guessFeatures(m.user.username),
      activity: { messages: 0, channels: {}, embedColors: {}, embedTitles: [], buttons: [], selectMenus: [], reactions: [], samples: [], interactionCommands: {} },
    };
  }

  // Attività recente: chi scrive dove, come (embed/bottoni) e quali comandi usano gli utenti.
  log(`Lettura ultimi ${MESSAGES_PER_CHANNEL} messaggi per canale…`);
  const prefixCommands = {};
  const unreadable = [];
  const textChannels = all.filter((c) => c.isTextBased?.() && c.viewable);
  for (const channel of textChannels) {
    const msgs = await safe(() => channel.messages.fetch({ limit: MESSAGES_PER_CHANNEL }), null);
    if (!msgs || msgs.error) { unreadable.push(channel.name); continue; }
    for (const msg of msgs.values()) {
      if (!msg.author.bot) {
        const m = msg.content.match(/^([!?.$%&+\-;,>~]{1,2})([a-z][\w-]{1,20})/i);
        if (m) {
          const key = `${m[1]}${m[2].toLowerCase()}`;
          prefixCommands[key] = (prefixCommands[key] ?? 0) + 1;
        }
        continue;
      }
      const bot = bots[msg.author.id];
      if (!bot) continue; // webhook o il nostro bot
      const a = bot.activity;
      a.messages++;
      a.channels[channel.name] = (a.channels[channel.name] ?? 0) + 1;
      if (msg.interactionMetadata || msg.interaction) {
        const cmd = msg.interaction?.commandName ?? 'slash';
        a.interactionCommands[cmd] = (a.interactionCommands[cmd] ?? 0) + 1;
      }
      for (const e of msg.embeds) {
        const c = hex(e.color);
        if (c) a.embedColors[c] = (a.embedColors[c] ?? 0) + 1;
        if (e.title && a.embedTitles.length < 15 && !a.embedTitles.includes(e.title)) a.embedTitles.push(e.title);
      }
      for (const row of msg.components ?? []) {
        for (const comp of row.components ?? []) {
          if (comp.type === 2 && a.buttons.length < 20) a.buttons.push(`${comp.label ?? comp.emoji?.name ?? '?'} (#${channel.name})`);
          if ([3, 5, 6, 7, 8].includes(comp.type) && a.selectMenus.length < 10) a.selectMenus.push(`${comp.placeholder ?? 'menu'} (#${channel.name})`);
        }
      }
      if (msg.reactions.cache.size && a.reactions.length < 10) {
        a.reactions.push(`#${channel.name}: ${msg.reactions.cache.map((r) => r.emoji.name).join(' ')}`);
      }
      if (a.samples.length < 5) {
        const text = msg.content || msg.embeds[0]?.description || msg.embeds[0]?.title || '';
        if (text) a.samples.push(`#${channel.name}: ${text.slice(0, 160).replace(/\n/g, ' ')}`);
      }
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    guild: info,
    style: {
      roleColors: roles.filter((r) => r.color).map((r) => ({ role: r.name, color: r.color })),
      channelDecorations: Object.entries(decorations).sort((a, b) => b[1] - a[1]),
      emojis: emojis.length,
    },
    roles,
    structure,
    emojis,
    stickers,
    automod,
    integrations,
    webhooks,
    welcomeScreen,
    onboarding,
    scheduledEvents,
    bots: Object.values(bots),
    prefixCommands: Object.entries(prefixCommands).sort((a, b) => b[1] - a[1]).slice(0, 40),
    unreadableChannels: unreadable,
  };
}
