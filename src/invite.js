import 'dotenv/config';

const clientId = process.env.CLIENT_ID;
if (!clientId) {
  console.error('❌ Imposta CLIENT_ID nel file .env');
  process.exit(1);
}

// permissions=8 = Amministratore: serve per leggere tutto il server e, in
// seguito, sostituire gli altri bot. Lo restringeremo quando sapremo cosa usa.
const url = `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&integration_type=0&scope=bot+applications.commands`;
console.log('\nApri questo link per invitare il bot nel server:\n');
console.log(url + '\n');
