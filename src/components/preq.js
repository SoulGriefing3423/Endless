// Lo staff risponde alle proposte di chi ha Titanium (emoji nel server, sfondo della scheda).
import { decidedPayload, decidePerk } from '../lib/perkrequests.js';
import { canJudge } from '../lib/jail.js';
import { fail } from '../lib/commandUtils.js';

export default {
  prefix: 'preq',
  async execute(i, [action, id]) {
    if (!canJudge(i.member)) return fail(i, 'Solo lo staff può rispondere alle proposte.');
    await i.deferUpdate();
    const accept = action === 'yes';
    const r = await decidePerk(i.guild, Number(id), i.user, accept);
    return i.editReply(decidedPayload(r.row, accept, i.user, r.emoji, r.file));
  },
};
