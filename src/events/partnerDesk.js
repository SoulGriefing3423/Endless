import { Events } from 'discord.js';
import { handleDeskMessage } from '../lib/partnerdesk.js';

// "📨・invia-partner": i Partner Manager incollano una partnership e il bot la pubblica.
export default {
  name: Events.MessageCreate,
  execute(message) {
    handleDeskMessage(message).catch((err) => {
      console.error('Invia partner:', err.message);
      message.reply({ content: `Qualcosa è andato storto: ${err.userMessage ?? 'riprova tra poco'}.`, allowedMentions: { parse: [] } }).catch(() => {});
    });
  },
};
