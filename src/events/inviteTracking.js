import { Events } from 'discord.js';
import { rememberInvite } from '../lib/welcome.js';

// Teniamo aggiornati gli inviti per capire chi ha invitato chi.
export default {
  name: Events.InviteCreate,
  execute: (invite) => rememberInvite(invite),
};
