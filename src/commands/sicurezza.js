import { ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { isLocked, logChannel, quarantineRole } from '../lib/security.js';
import { fail, ok } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { tag } from '../lib/banners.js';

const SYSTEMS = [
  { name: 'Anti-nuke', value: 'antinuke' },
  { name: 'Anti-raid', value: 'antiraid' },
  { name: 'Calore (anti-spam)', value: 'antispam' },
  { name: 'Filtro parole', value: 'wordFilter' },
  { name: 'Anti-truffe', value: 'scam' },
  { name: 'Slowmode automatico', value: 'autoSlowmode' },
];

const on = (v) => (v ? '🟢' : '🔴');

async function statusEmbed(guild) {
  const s = getSettings('security');
  const log = logChannel(guild);
  const qr = quarantineRole(guild);
  const n = s.antinuke.limits;
  return tag(new EmbedBuilder(), 'sicurezza')
    .setColor(0x2b2d31)
    .setDescription([
      `# ${e.scudoOk} Sicurezza di Endless`,
      `${e.reply} Tutto quello che protegge il server, in un colpo d'occhio.`,
      '',
      `**__${e.fulmine} ・ SISTEMI__**`,
      `${on(s.antinuke.enabled)} **Anti-nuke** ・ quarantena a chi distrugge il server`,
      `${e.reply} In ${s.antinuke.windowSeconds}s: ${n.channelDelete} canali eliminati, ${n.roleDelete} ruoli eliminati, ${n.ban} ban, ${n.kick} kick, ${n.webhookCreate} webhook`,
      `${e.reply} Bot non autorizzati ${on(s.antinuke.blockBotAdd)} ・ Permessi pericolosi ${on(s.antinuke.blockDangerousPerms)}`,
      `${on(s.antiraid.enabled)} **Anti-raid** ・ lockdown se entrano ${s.antiraid.joins} utenti in ${s.antiraid.seconds}s`,
      `${e.reply} Account più giovani di **${s.antiraid.minAccountAgeDays} giorni** → quarantena${s.antiraid.minAccountAgeDays ? '' : ' (spento)'}`,
      `${on(s.antispam.enabled)} **Calore** (come Wick) ・ a ${s.heat.max} punti mute di ${s.heat.timeouts.map((m) => (m >= 60 ? `${m / 60}h` : `${m}m`)).join(' → ')}`,
      `${e.reply} Max ${s.antispam.maxMentions} menzioni ・ muri di testo ・ inviti ${on(s.antispam.blockInvites)} ・ dettagli con /chat stato`,
      `${on(s.chat.wordFilter)} **Filtro parole** ・ ${on(s.chat.scam)} **Anti-truffe** ・ ${on(s.chat.autoSlowmode.enabled)} **Slowmode automatico**`,
      `${on(s.logs.messageDelete)} **Log messaggi** eliminati e modificati`,
      '',
      `**__${e.ingranaggio} ・ IMPOSTAZIONI__**`,
      `${e.appunti} Canale log: ${log ?? `${e.attenzione} non trovato`}`,
      `${e.lucchetto} Ruolo quarantena: ${qr ?? `${e.attenzione} non trovato`}`,
      `${e.scintille} Altri bot ignorati: ${on(s.ignoreBots)}${s.ignoreBots ? ' *(da spegnere quando avremo tolto i vecchi bot)*' : ''}`,
      `${e.lucchetto} Lockdown: ${(await isLocked()) ? '**attivo**' : 'no'}`,
      '',
      `**__${e.verificato} ・ WHITELIST__**`,
      `${e.reply} Proprietario: <@${guild.ownerId}>`,
      `${e.reply} Utenti: ${s.whitelistUsers.map((id) => `<@${id}>`).join(' ') || '—'}`,
      `${e.reply} Ruoli: ${s.whitelistRoles.map((id) => `<@&${id}>`).join(' ') || '—'}`,
    ].join('\n'));
}

export default {
  data: new SlashCommandBuilder()
    .setName('sicurezza')
    .setDescription('Pannello della sicurezza (solo proprietario e whitelist)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('stato').setDescription('Mostra cosa è attivo e come è impostato'))
    .addSubcommand((s) =>
      s.setName('sistema').setDescription('Accendi o spegni un sistema')
        .addStringOption((o) => o.setName('quale').setDescription('Sistema').setRequired(true).addChoices(...SYSTEMS, { name: 'Log messaggi', value: 'logs' }))
        .addBooleanOption((o) => o.setName('attivo').setDescription('Acceso o spento').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('whitelist').setDescription('Utenti e ruoli mai puniti dai sistemi automatici')
        .addStringOption((o) => o.setName('azione').setDescription('Aggiungi o rimuovi').setRequired(true).addChoices({ name: 'aggiungi', value: 'add' }, { name: 'rimuovi', value: 'remove' }))
        .addUserOption((o) => o.setName('utente').setDescription('Utente'))
        .addRoleOption((o) => o.setName('ruolo').setDescription('Ruolo')),
    )
    .addSubcommand((s) =>
      s.setName('canale-log').setDescription('Dove scrivere i log di sicurezza')
        .addChannelOption((o) => o.setName('canale').setDescription('Canale').setRequired(true).addChannelTypes(ChannelType.GuildText)),
    )
    .addSubcommand((s) =>
      s.setName('ruolo-quarantena').setDescription('Ruolo da dare a chi finisce in quarantena')
        .addRoleOption((o) => o.setName('ruolo').setDescription('Ruolo').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('ignora-bot').setDescription('Ignora le azioni degli altri bot (utile finché ci sono i vecchi bot)')
        .addBooleanOption((o) => o.setName('attivo').setDescription('Sì o no').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('eta-account').setDescription('Quarantena agli account più giovani di N giorni (0 = spento)')
        .addIntegerOption((o) => o.setName('giorni').setDescription('Giorni').setRequired(true).setMinValue(0).setMaxValue(60)),
    ),
  async execute(interaction) {
    const guild = interaction.guild;
    // Chi ha solo l'Amministratore non può toccare la sicurezza: potrebbe spegnerla prima di un attacco.
    const s = getSettings('security');
    const allowed = interaction.user.id === guild.ownerId
      || s.whitelistUsers.includes(interaction.user.id)
      || interaction.member.roles.cache.some((r) => s.whitelistRoles.includes(r.id));
    if (!allowed) return fail(interaction, 'Solo il proprietario e chi è in whitelist possono gestire la sicurezza.');

    const sub = interaction.options.getSubcommand();
    if (sub === 'stato') return interaction.reply({ embeds: [await statusEmbed(guild)], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

    if (sub === 'sistema') {
      const which = interaction.options.getString('quale', true);
      const active = interaction.options.getBoolean('attivo', true);
      updateSettings('security', (v) => {
        if (which === 'logs') v.logs.messageDelete = v.logs.messageEdit = active;
        else if (which === 'wordFilter' || which === 'scam') v.chat[which] = active;
        else if (which === 'autoSlowmode') v.chat.autoSlowmode.enabled = v.chat.panic.enabled = active;
        else v[which].enabled = active;
      });
      return ok(interaction, `**${SYSTEMS.find((x) => x.value === which)?.name ?? 'Log messaggi'}** ${active ? 'acceso 🟢' : 'spento 🔴'}.`);
    }

    if (sub === 'whitelist') {
      const add = interaction.options.getString('azione', true) === 'add';
      const user = interaction.options.getUser('utente');
      const role = interaction.options.getRole('ruolo');
      if (!user && !role) return fail(interaction, 'Scegli un utente o un ruolo.');
      updateSettings('security', (v) => {
        const toggle = (list, id) => (add ? [...new Set([...list, id])] : list.filter((x) => x !== id));
        if (user) v.whitelistUsers = toggle(v.whitelistUsers, user.id);
        if (role) v.whitelistRoles = toggle(v.whitelistRoles, role.id);
      });
      const who = [user, role].filter(Boolean).join(' e ');
      return ok(interaction, `${who} ${add ? 'aggiunto alla' : 'rimosso dalla'} whitelist.${add ? '\n⚠️ Chi è in whitelist può fare qualsiasi cosa senza che l\'anti-nuke intervenga: mettici solo persone di cui ti fidi al 100%.' : ''}`);
    }

    if (sub === 'canale-log') {
      const channel = interaction.options.getChannel('canale', true);
      updateSettings('security', (v) => { v.logChannel = channel.id; });
      return ok(interaction, `I log di sicurezza andranno in ${channel}.`);
    }

    if (sub === 'ruolo-quarantena') {
      const role = interaction.options.getRole('ruolo', true);
      if (!role.editable) return fail(interaction, 'Il ruolo è sopra quello del bot: sposta il bot più in alto.');
      updateSettings('security', (v) => { v.quarantineRole = role.id; });
      return ok(interaction, `Ruolo quarantena impostato: ${role}.`);
    }

    if (sub === 'ignora-bot') {
      const active = interaction.options.getBoolean('attivo', true);
      updateSettings('security', (v) => { v.ignoreBots = active; });
      return ok(interaction, active
        ? 'Le azioni degli altri bot verranno ignorate.'
        : 'Ora anche gli altri bot vengono controllati. Se un bot viene compromesso, finisce espulso.');
    }

    const days = interaction.options.getInteger('giorni', true);
    updateSettings('security', (v) => { v.antiraid.minAccountAgeDays = days; });
    return ok(interaction, days ? `Gli account creati da meno di **${days} giorni** finiranno in quarantena.` : 'Controllo età account spento.');
  },
};

