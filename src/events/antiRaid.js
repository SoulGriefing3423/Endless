import { Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { isLocked, lockdown, quarantine } from '../lib/security.js';

const joins = [];

export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const s = getSettings('security').antiraid;
    if (!s.enabled || member.user.bot) return;
    const guild = member.guild;

    // Ondata di ingressi → lockdown e inviti in pausa.
    const now = Date.now();
    joins.push(now);
    while (joins.length && now - joins[0] > s.seconds * 1000) joins.shift();
    if (joins.length >= s.joins && !(await isLocked())) {
      joins.length = 0;
      await lockdown(guild, `Anti-raid: troppi ingressi in ${s.seconds} secondi`, null, s.lockdownMinutes).catch(console.error);
      await guild
        .setIncidentActions({ invitesDisabledUntil: new Date(now + s.lockdownMinutes * 60000) })
        .catch(() => {});
    }

    // Account appena creato → quarantena (spesso sono account usa e getta).
    if (s.minAccountAgeDays > 0) {
      const ageDays = (now - member.user.createdTimestamp) / 86_400_000;
      if (ageDays < s.minAccountAgeDays) {
        await quarantine(member, `Account creato da meno di ${s.minAccountAgeDays} giorni`).catch(() => {});
      }
    }
  },
};
