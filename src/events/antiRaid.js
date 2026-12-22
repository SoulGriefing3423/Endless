import { Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { inLine } from '../lib/lock.js';
import { isLocked, lockdown, quarantine } from '../lib/security.js';

const joins = [];

export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const s = getSettings('security').antiraid;
    if (!s.enabled || member.user.bot) return;
    const guild = member.guild;

    // Account appena creato → quarantena (spesso sono account usa e getta). Per prima
    // cosa, così gli altri moduli (ruoli base, livelli) aspettano e la trovano già.
    const now = Date.now();
    const ageDays = (now - member.user.createdTimestamp) / 86_400_000;
    const young = s.minAccountAgeDays > 0 && ageDays < s.minAccountAgeDays
      ? inLine(`entra:${member.id}`, () => quarantine(member, `Account creato da meno di ${s.minAccountAgeDays} giorni`)).catch((err) => console.error('Quarantena:', err.message)) : null;

    // Ondata di ingressi → lockdown e inviti in pausa.
    joins.push(now);
    while (joins.length && now - joins[0] > s.seconds * 1000) joins.shift();
    if (joins.length >= s.joins && !(await isLocked())) {
      joins.length = 0;
      await lockdown(guild, `Anti-raid: troppi ingressi in ${s.seconds} secondi`, null, s.lockdownMinutes).catch(console.error);
      await guild
        .setIncidentActions({ invitesDisabledUntil: new Date(now + s.lockdownMinutes * 60000) })
        .catch(() => {});
    }
    await young;
  },
};
