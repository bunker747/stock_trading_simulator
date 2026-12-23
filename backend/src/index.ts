import dns from 'node:dns';
import { createApp } from './app.js';
import { credentialsStore } from './config.js';

// Prefer IPv4 so outbound requests match the IPv4 address registered in Toss Open API whitelist
dns.setDefaultResultOrder('ipv4first');

const app = createApp();
const host = credentialsStore.host;
const port = credentialsStore.port;

app.listen(port, host, () => {
  const lockStatus = credentialsStore.appAccessKey ? 'ENABLED (APP_ACCESS_KEY)' : 'DISABLED (local mode)';
  console.log(`[Toss Simulator API] Listening on http://${host}:${port} | Access lock: ${lockStatus}`);
});
