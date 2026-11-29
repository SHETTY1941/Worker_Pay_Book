// Load test: many simulated users using the app at the same time. No extra packages needed.
//
//   npm run load:test -- --url http://localhost:5000 --user raju --secret 4826 --users 50 --seconds 30
//
// Each simulated user signs in once, then keeps opening the worker list, a worker, their records,
// and calculating a salary, as a real person would (with a short pause between actions).
// Only use it on your own server; on a free online plan keep --users small.
const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, a, i, all) => (a.startsWith('--') ? [...pairs, [a.slice(2), all[i + 1]]] : pairs), [])
);
const BASE = (args.url || 'http://localhost:5000').replace(/\/$/, '') + '/api';
const USERS = Number(args.users) || 20;
const SECONDS = Number(args.seconds) || 20;
const PAUSE_MS = args.pause !== undefined ? Number(args.pause) : 200;

const latencies = [];
const statuses = {};
let networkErrors = 0;

async function call(method, path, token, body) {
  const started = performance.now();
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
    const data = await res.json().catch(() => ({}));
    latencies.push(performance.now() - started);
    statuses[res.status] = (statuses[res.status] || 0) + 1;
    return { status: res.status, data };
  } catch {
    networkErrors += 1;
    return { status: 0, data: {} };
  }
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0);

async function main() {
  const login = await call('POST', '/auth/login', null, { identifier: args.user, secret: args.secret });
  if (login.status !== 200) {
    console.error('Could not sign in with --user and --secret:', login.data.message || login.status);
    process.exit(1);
  }
  const token = login.data.data.token;
  const list = await call('GET', '/workers', token);
  const workers = (list.data.data || []).map((w) => w._id);
  if (!workers.length) {
    console.error('This account has no workers; add a few first.');
    process.exit(1);
  }
  latencies.length = 0;
  for (const k of Object.keys(statuses)) delete statuses[k];

  console.log(`Load test: ${USERS} users for ${SECONDS} s against ${BASE} (${workers.length} workers)`);
  const until = Date.now() + SECONDS * 1000;
  const memory = [];
  const sampler = setInterval(async () => {
    const h = await fetch(BASE + '/health').then((r) => r.status).catch(() => 0);
    memory.push(h);
  }, 1000);

  const user = async () => {
    while (Date.now() < until) {
      const w = pick(workers);
      const action = Math.random();
      if (action < 0.3) await call('GET', '/workers', token);
      else if (action < 0.55) await call('GET', `/workers/${w}`, token);
      else if (action < 0.8) await call('GET', `/workers/${w}/entries?page=1&limit=20`, token);
      else if (action < 0.95) await call('POST', `/workers/${w}/calculate`, token, { startDate: '2026-11-01', endDate: '2026-11-30' });
      else await call('GET', '/auth/me', token);
      if (PAUSE_MS) await new Promise((r) => setTimeout(r, PAUSE_MS * (0.5 + Math.random())));
    }
  };
  const t0 = performance.now();
  await Promise.all(Array.from({ length: USERS }, user));
  clearInterval(sampler);
  const secs = (performance.now() - t0) / 1000;

  const sorted = [...latencies].sort((a, b) => a - b);
  const total = latencies.length + networkErrors;
  const ok = statuses[200] || 0;
  const busy = statuses[503] || 0;
  const tooMany = statuses[429] || 0;
  const failures = Object.entries(statuses).filter(([s]) => Number(s) >= 500 && Number(s) !== 503).reduce((n, [, c]) => n + c, 0);
  const healthAfter = await fetch(BASE + '/health').then((r) => r.status).catch(() => 0);

  console.log(`\nRequests:        ${total} in ${secs.toFixed(1)} s (${(total / secs).toFixed(0)} per second)`);
  console.log(`Answered OK:     ${ok} (${((ok / total) * 100).toFixed(1)}%)`);
  console.log(`"Busy, retry":   ${busy}   (503: the server protected itself; the app retries these)`);
  console.log(`Rate-limited:    ${tooMany}   (429)`);
  console.log(`Server errors:   ${failures}   (500, 502, 504)`);
  console.log(`No answer:       ${networkErrors}   (connection refused or timed out)`);
  console.log(`Response time:   median ${pct(sorted, 50).toFixed(0)} ms, 95% under ${pct(sorted, 95).toFixed(0)} ms, 99% under ${pct(sorted, 99).toFixed(0)} ms`);
  console.log(`Health checks:   ${memory.filter((s) => s === 200).length}/${memory.length} answered during the test; after the test: ${healthAfter === 200 ? 'OK' : 'NOT OK'}`);
  console.log(failures === 0 && networkErrors === 0 && healthAfter === 200 ? '\nRESULT: the server stayed up and answered every request.' : '\nRESULT: problems found (see above).');
}

main();
