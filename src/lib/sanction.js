// Applica la sanzione prevista dal regolamento (con le recidive).
import { PermissionFlagsBits } from 'discord.js';
import { recordAction } from './security.js';
import { jail } from './jail.js';
import { nextSanction, stepText } from './rules.js';

const MAX_TIMEOUT = 28 * 24 * 3_600_000; // limite di Discord

export async function sanction({ guild, member, rule, mod, modMember, note }) {
  const { step, offense } = await nextSanction(member.id, rule);
  if (step.type === 'ban' && modMember && !modMember.permissions.has(PermissionFlagsBits.BanMembers)) {
    const err = new Error(`Per la ${offense}ª volta la regola ${rule.code} prevede **${stepText(step)}**: serve il permesso di bannare. Chiedi a uno staffer più alto.`);
    err.userMessage = err.message;
    throw err;
  }
  const reason = note || rule.title;
  let caseId;
  let expires = null;
  if (step.type === 'warn') {
    caseId = await recordAction(guild, { type: 'warn', user: member.user, mod, reason, rule });
  } else if (step.type === 'mute') {
    const ms = Math.min(step.ms, MAX_TIMEOUT);
    await member.timeout(ms, `${mod.tag ?? mod.username}: Regola ${rule.code} · ${reason}`);
    caseId = await recordAction(guild, { type: 'timeout', user: member.user, mod, reason, duration: ms, rule });
    expires = Date.now() + ms;
  } else {
    ({ caseId, expires } = await jail(member, { reason, duration: step.ms || null, mod, rule }));
  }
  return { step, offense, caseId, expires };
}
