import { Events } from 'discord.js';
import { onVoiceUpdate } from '../lib/tempvoice.js';

// Entri in "Crea una…" → vocale tua; esce l'ultimo → la vocale si cancella.
export default {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState) {
    await onVoiceUpdate(oldState, newState).catch((err) => console.error('Vocali temporanee:', err.message));
  },
};
