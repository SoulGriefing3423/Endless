import { Events } from 'discord.js';
import { forgetThread, isGameThread } from '../lib/gamethreads.js';

// Un tavolo dei giochi cancellato a mano: lo togliamo dall'elenco.
export default {
  name: Events.ThreadDelete,
  async execute(thread) {
    if (isGameThread(thread)) await forgetThread(thread.id);
  },
};
