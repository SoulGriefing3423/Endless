// Chi risponde alla domanda del giorno prende le stelle (una volta a testa).
import { Events } from 'discord.js';
import { onAnswer } from '../lib/question.js';

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || !message.reference) return;
    await onAnswer(message).catch((err) => console.error('Domanda del giorno:', err.message));
  },
};
