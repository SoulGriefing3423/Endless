import { MessageFlags } from 'discord.js';
import { rulesMenu } from '../lib/rulebook.js';

// Pulsante "Regolamento" (es. nella prigione) e menu delle categorie.
export default {
  prefix: 'rules',
  async execute(i, [action]) {
    if (action === 'show') return i.reply({ ...rulesMenu(), flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    if (action === 'pick') return i.update(rulesMenu(Number(i.values[0])));
  },
};
