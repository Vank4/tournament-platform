import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { existsSync } from 'node:fs';

let child;
try {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const envPath = fileURLToPath(new URL('../.env', import.meta.url));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  if (process.env.AUTH_LOCAL_ENABLED !== 'true' || process.env.NODE_ENV !== 'development') throw new Error();
  // Choose a free loopback port, leaving any user's API on 3000 untouched.
  const listener = createServer();
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve); });
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  child = spawn(process.execPath, ['apps/api/dist/main.js'], {
    cwd: root, env: { ...process.env, API_PORT: String(port) }, stdio: 'ignore', windowsHide: true,
  });
  let startupError = false;
  child.on('error', () => { startupError = true; });
  const base = `http://127.0.0.1:${port}/api/v1`;
  let live;
  for (let i=0; i<50; i++) {
    if (startupError || child.exitCode !== null) throw new Error();
    try { live = await fetch(`${base}/live`, { signal: AbortSignal.timeout(1000) }); if (live.ok) break; } catch {}
    await delay(200);
  }
  if (!live?.ok) throw new Error();
  const ready = await fetch(`${base}/ready`, { signal: AbortSignal.timeout(10000) });
  const result = await ready.json();
  if (!ready.ok || result.data?.postgres !== 'ok' || result.data?.redis !== 'ok') throw new Error();
  const invalid = await fetch(`${base}/auth/login`, { method:'POST', headers:{ 'Content-Type':'application/json' },
    body:'{}', signal:AbortSignal.timeout(5000) });
  if (invalid.status !== 400 || invalid.headers.get('cache-control') !== 'no-store') throw new Error();
  const adminDenied=await fetch(`${base}/admin/rules/drafts`,{signal:AbortSignal.timeout(5000)});
  if(adminDenied.status!==401 || adminDenied.headers.get('cache-control')!=='no-store')throw new Error();
  for(const path of ['wallet','wallet/ledger','operator/me/application','operator/me/profile','admin/operator/applications']) {
    const denied=await fetch(`${base}/${path}`,{signal:AbortSignal.timeout(5000)});
    if(denied.status!==401 || denied.headers.get('cache-control')!=='no-store')throw new Error();
  }
  console.log('Compiled local Auth/Admin/Wallet/Operator API ready: PostgreSQL/Redis ok, route validation and unauthenticated staff/wallet/operator denial ok. No user/wallet/operator records inserted.');
} catch {
  console.error('Local Auth API check failed. Verify build, development configuration, migrations and Redis. No secrets logged.');
  process.exitCode = 1;
} finally {
  // Only the exact child created here; never stop an unrelated API process.
  if (child?.pid && child.exitCode === null) child.kill('SIGTERM');
}
