import { handleDeskComponent } from '../lib/partnerdesk.js';

// "📨・invia-partner": la scelta del gestore della partnership.
export default {
  prefix: 'desk',
  execute: (interaction, args) => handleDeskComponent(interaction, args),
};
