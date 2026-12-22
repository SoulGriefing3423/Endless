// Pulsanti di "Il mio account" e dei messaggi privati della streak.
import { MessageFlags } from 'discord.js';
import { accountPayload } from '../lib/account.js';
import { toggleDm } from '../lib/streak.js';
import { logDmChange } from '../lib/dmlog.js';
import { config } from '../config.js';
import { e } from '../lib/theme.js';

export default {
  prefix: 'account',
  async execute(interaction, [action]) {
    // dai messaggi privati non c'è il server: lo prendiamo noi
    const guild = interaction.guild ?? interaction.client.guilds.cache.get(config.guildId);
    if (action === 'dm') {
      const off = await toggleDm(interaction.user.id);
      logDmChange(guild, interaction.user.id, off, interaction.guild ? 'il pannello account nel server' : 'il pulsante nei messaggi privati');
      return interaction.reply({
        content: off ? `${e.campanella} Messaggi privati della streak **disattivati**. La streak continua lo stesso: la vedi in "il mio account".`
          : `${e.campanella} Messaggi privati della streak **attivi**: ogni giorno la scheda, la sera un promemoria se non hai ancora scritto.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    if (action === 'me') {
      const member = guild && await guild.members.fetch(interaction.user.id).catch(() => null);
      if (!member) return interaction.reply({ content: `${e.attenzione} Non ti trovo nel server.`, flags: MessageFlags.Ephemeral });
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      // il link al sito è personale e vale 10 minuti: solo nella scheda che vedi tu
      const { createLoginLink } = await import('../dashboard/server.js');
      const site = createLoginLink(interaction.user.id);
      const payload = await accountPayload(member, { site: /^https:\/\//.test(site) ? site : null });
      return interaction.editReply({ ...payload, flags: MessageFlags.IsComponentsV2 });
    }
  },
};
