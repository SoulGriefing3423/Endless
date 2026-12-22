import { Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { isWhitelisted } from '../lib/security.js';
import { isTicketChannel } from '../lib/tickets.js';
import { checkEdit, exempt } from '../lib/chatguard.js';

// Anche i messaggi modificati passano dai filtri (link truffa, inviti, parole).
// Discord manda questo evento pure quando compare l'anteprima di un link: contano
// solo le modifiche vere, appena fatte.
export default {
  name: Events.MessageUpdate,
  async execute(before, after) {
    if (after.partial || !after.editedTimestamp || Date.now() - after.editedTimestamp > 60_000) return;
    if (!before.partial && before.content === after.content) return;
    if (!getSettings('security').antispam.enabled || exempt(after, isWhitelisted, isTicketChannel)) return;
    await checkEdit(after).catch((err) => console.error('Guardia chat (modifica):', err.message));
  },
};
