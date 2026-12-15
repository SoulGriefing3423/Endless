import { Events } from 'discord.js';
import { onTicketMessage } from '../lib/tickets.js';

// Chi scrive nei ticket: serve per "Chiama lo staff", promemoria e statistiche.
export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.inGuild()) return;
    await onTicketMessage(message).catch((err) => console.error('Ticket (messaggio):', err.message));
  },
};
