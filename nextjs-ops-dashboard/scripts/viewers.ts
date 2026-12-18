import http from 'node:http';
import https from 'node:https';
import Pusher from 'pusher-js';
import { LargePresence } from '@hibira-io/large-presence';
import { STATS_CHANNEL, VIEWERS_CHANNEL } from '../lib/channels';
import { host, port, tls } from '../lib/hibira';

// Opens N dashboards without a browser, so you can watch what happens to
// Postgres at 200 viewers. Usage:
//   npm run viewers -- poll 200 [ramp seconds]
//   npm run viewers -- push 200 [ramp seconds]
const [mode = 'poll', countArg = '50', rampArg = '0'] = process.argv.slice(2);
const count = Number(countArg);
const rampMs = Number(rampArg) * 1000;
const base = process.env.DASHBOARD_URL || 'http://localhost:3000';

let answered = 0;
let worstAge = 0;

// Each polling dashboard gets its own keep-alive connection, like separate
// people's browsers. (A shared fetch() pool would let 200 viewers reuse a few
// sockets, which no real crowd of dashboards does.)
function getJSON(agent: http.Agent): Promise<{ at: number } | null> {
  const url = new URL('/api/stats', base);
  const lib = url.protocol === 'https:' ? https : http;
  return new Promise((resolve) => {
    const req = lib.get(url, { agent }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try { resolve(res.statusCode === 200 ? JSON.parse(body) : null); } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
  });
}

function pollingViewer() {
  const agent = new (base.startsWith('https:') ? https.Agent : http.Agent)({ keepAlive: true, maxSockets: 1 });
  setInterval(async () => {
    const stats = await getJSON(agent);
    if (!stats) return;
    answered++;
    worstAge = Math.max(worstAge, Date.now() - stats.at);
  }, 1000);
}

function pushViewer() {
  const pusher = new Pusher(process.env.NEXT_PUBLIC_HIBIRA_APP_KEY!, {
    cluster: 'hkg',
    wsHost: host,
    wsPort: port,
    wssPort: port,
    forceTLS: tls,
    enabledTransports: ['ws', 'wss'],
    channelAuthorization: { endpoint: `${base}/api/hibira/auth`, transport: 'ajax' },
  });
  pusher.subscribe(STATS_CHANNEL).bind('stats', (stats: { at: number }) => {
    answered++;
    worstAge = Math.max(worstAge, Date.now() - stats.at);
  });
  LargePresence.subscribe(pusher, VIEWERS_CHANNEL);
}

for (let i = 0; i < count; i++) {
  setTimeout(mode === 'push' ? pushViewer : pollingViewer, rampMs ? (rampMs * i) / count : i * 5);
}

setInterval(() => {
  console.log(`${mode}: ${count} viewers, ${answered} updates/s, oldest data ${(worstAge / 1000).toFixed(1)} s`);
  answered = 0;
  worstAge = 0;
}, 1000);
