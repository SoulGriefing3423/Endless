import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { captureTemplate, joinLogChannel, welcomeChannel, welcomeMessage } from '../lib/welcome.js';
import { fail, ok } from '../lib/commandUtils.js';
import { safeRole } from '../lib/roles.js';
import { e } from '../lib/theme.js';

const onOff = (v) => (v ? '✅ attivo' : '❌ spento');

export default {
  data: new SlashCommandBuilder()
    .setName('benvenuto')
    .setDescription('Messaggi di benvenuto e log di entrata/uscita')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('prova').setDescription('Mostra il messaggio di benvenuto come se fossi appena entrato/a'))
    .addSubcommand((s) => s.setName('copia').setDescription('Ricopia il benvenuto che esiste già sul server (quello di Mimu)'))
    .addSubcommand((s) => s.setName('stato').setDescription('Come è impostato il benvenuto'))
    .addSubcommand((s) => s.setName('imposta').setDescription('Cambia le impostazioni')
      .addBooleanOption((o) => o.setName('attivo').setDescription('Messaggio di benvenuto acceso/spento'))
      .addChannelOption((o) => o.setName('canale').setDescription('Dove scrivere il benvenuto').addChannelTypes(ChannelType.GuildText))
      .addChannelOption((o) => o.setName('canale_log').setDescription('Dove registrare entrate e uscite').addChannelTypes(ChannelType.GuildText))
      .addBooleanOption((o) => o.setName('menziona').setDescription('Tagga il nuovo membro sopra il messaggio'))
      .addBooleanOption((o) => o.setName('privato').setDescription('Manda il benvenuto anche in privato'))
      .addBooleanOption((o) => o.setName('log').setDescription('Registra entrate/uscite con gli inviti')))
    .addSubcommand((s) => s.setName('autoruolo').setDescription('Ruoli dati automaticamente a chi entra')
      .addRoleOption((o) => o.setName('ruolo').setDescription('Il ruolo').setRequired(true))
      .addStringOption((o) => o.setName('azione').setDescription('Aggiungi o togli').setRequired(true)
        .addChoices({ name: 'Aggiungi', value: 'add' }, { name: 'Togli', value: 'remove' }))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === 'prova') {
      // Le immagini arrivano dal database: rispondiamo subito "sto pensando…" per non scadere.
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const msg = await welcomeMessage(interaction.member);
      if (!msg) return fail(interaction, 'Non ho ancora copiato il benvenuto: usa `/benvenuto copia`.');
      const where = `-# Anteprima: solo tu la vedi. I benvenuti veri arrivano in ${welcomeChannel(guild) ?? '⚠️ canale non trovato'}.`;
      return interaction.editReply({ ...msg, content: [where, msg.content].filter(Boolean).join('\n'), allowedMentions: { parse: [] } });
    }

    if (sub === 'copia') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const t = await captureTemplate(guild);
      if (!t) return fail(interaction, 'Non ho trovato nessun messaggio di benvenuto di un bot nelle chat general (ultimi 100 messaggi).');
      return ok(interaction, `**Benvenuto copiato!**\n${e.reply} Preso dal messaggio di **${t.source.author}** in <#${t.source.channelId}>\n${e.reply} Usa \`/benvenuto prova\` per vederlo.`);
    }

    if (sub === 'autoruolo') {
      const role = interaction.options.getRole('ruolo', true);
      const add = interaction.options.getString('azione', true) === 'add';
      if (add && (role.managed || !role.editable)) return fail(interaction, 'Non posso dare questo ruolo: è gestito da un bot o sta sopra il ruolo del bot.');
      if (add && !safeRole(guild, role)) return fail(interaction, 'Questo ruolo ha permessi da staff: non si può dare in automatico a chiunque entra.');
      if (add && guild.ownerId !== interaction.user.id && role.comparePositionTo(interaction.member.roles.highest) >= 0) return fail(interaction, 'Puoi scegliere solo ruoli più bassi del tuo.');
      updateSettings('welcome', (v) => {
        v.autoRoles = v.autoRoles.filter((id) => id !== role.id);
        if (add) v.autoRoles.push(role.id);
      });
      return ok(interaction, add ? `Chi entra riceverà ${role}.` : `${role} non verrà più dato a chi entra.`);
    }

    if (sub === 'imposta') {
      const o = interaction.options;
      updateSettings('welcome', (v) => {
        if (o.getBoolean('attivo') !== null) v.enabled = o.getBoolean('attivo');
        if (o.getChannel('canale')) v.channel = o.getChannel('canale').id;
        if (o.getChannel('canale_log')) v.logChannel = o.getChannel('canale_log').id;
        if (o.getBoolean('menziona') !== null) v.ping = o.getBoolean('menziona');
        if (o.getBoolean('privato') !== null) v.dm = o.getBoolean('privato');
        if (o.getBoolean('log') !== null) v.log = o.getBoolean('log');
      });
    }

    const s = getSettings('welcome');
    return ok(interaction, [
      `**Benvenuto ・ impostazioni**`,
      `${e.reply} Messaggio: ${onOff(s.enabled)} in ${welcomeChannel(guild) ?? '⚠️ canale non trovato'}`,
      `${e.reply} Modello: ${s.template ? `copiato da **${s.template.source.author}** <t:${Math.floor(s.template.source.at / 1000)}:R>` : '⚠️ non ancora copiato (`/benvenuto copia`)'}`,
      `${e.reply} Menzione: ${onOff(s.ping)} ・ In privato: ${onOff(s.dm)}`,
      `${e.reply} Log entrate/uscite: ${onOff(s.log)} in ${joinLogChannel(guild) ?? '⚠️ canale non trovato'}`,
      `${e.reply} Ruoli automatici: ${s.autoRoles.map((id) => `<@&${id}>`).join(' ') || 'nessuno'}`,
    ].join('\n'));
  },
};
