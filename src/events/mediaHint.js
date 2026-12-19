import { Events } from 'discord.js';
import { mediaHint } from '../lib/mediahint.js';

// Ai nuovi: dopo qualche messaggio, quanto manca per mandare immagini e link.
export default {
  name: Events.MessageCreate,
  execute(message) {
    mediaHint(message).catch((err) => console.error('Avviso media:', err.message));
  },
};
