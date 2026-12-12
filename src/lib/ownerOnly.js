import { getSettings } from './settings.js';

// Comandi che possono cambiare tutto il server: solo proprietario e whitelist.
export const isTrusted = (interaction) =>
  interaction.user.id === interaction.guild.ownerId || getSettings('security').whitelistUsers.includes(interaction.user.id);
