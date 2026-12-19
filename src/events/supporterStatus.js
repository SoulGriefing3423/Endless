import { Events } from 'discord.js';
import { checkSupporter } from '../lib/freeperks.js';

// Chi mette (o toglie) l'invito di Endless nello stato riceve (o perde) il ruolo supporter.
export default {
  name: Events.PresenceUpdate,
  execute(_old, presence) {
    if (!presence?.member) return;
    checkSupporter(presence.member, presence).catch((err) => console.error('Supporter:', err.message));
  },
};
