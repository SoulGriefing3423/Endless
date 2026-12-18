import { Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { isWhitelisted } from '../lib/security.js';
import { isTicketChannel } from '../lib/tickets.js';
import { checkMessage, exempt } from '../lib/chatguard.js';

// Ogni messaggio passa dalla guardia della chat: calore (come Wick), parole
// vietate, link truffa, inviti e slowmode automatico. Lo staff è escluso.
export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!getSettings('security').antispam.enabled) return;
    if (exempt(message, isWhitelisted, isTicketChannel)) return;
    await checkMessage(message).catch((err) => console.error('Guardia chat:', err.message));
  },
};
