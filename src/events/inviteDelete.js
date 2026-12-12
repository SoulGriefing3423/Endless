import { Events } from 'discord.js';
import { forgetInvite } from '../lib/welcome.js';

export default {
  name: Events.InviteDelete,
  execute: (invite) => forgetInvite(invite),
};
