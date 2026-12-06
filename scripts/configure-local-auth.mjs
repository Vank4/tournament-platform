import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';

// Configure only private local Auth settings; preserve database URLs and valid keys.
try {
  const path = new URL('../.env', import.meta.url);
  let content = await readFile(path, 'utf8');
  const env = parseEnv(content);
  if (env.NODE_ENV !== 'development') throw new Error();
  const additions = [];
  if (env.AUTH_LOCAL_ENABLED && !['true','false'].includes(env.AUTH_LOCAL_ENABLED)) throw new Error();
  if (env.AUTH_LOCAL_ENABLED === 'false') content = content.replace(/^AUTH_LOCAL_ENABLED=.*$/m, 'AUTH_LOCAL_ENABLED=true');
  if (!env.AUTH_LOCAL_ENABLED) additions.push('AUTH_LOCAL_ENABLED=true');
  if (env.AUTH_LOCAL_SIGNING_KEY === 'replace-me') content = content.replace(/^AUTH_LOCAL_SIGNING_KEY=.*$/m, `AUTH_LOCAL_SIGNING_KEY=${randomBytes(32).toString('hex')}`);
  else if (!env.AUTH_LOCAL_SIGNING_KEY) additions.push(`AUTH_LOCAL_SIGNING_KEY=${randomBytes(32).toString('hex')}`);
  else if (!/^[a-f0-9]{64}$/.test(env.AUTH_LOCAL_SIGNING_KEY)) throw new Error();
  if (additions.length) content += `\n${additions.join('\n')}\n`;
  const temporary = new URL(`../.env.auth-tmp-${randomBytes(8).toString('hex')}`, import.meta.url);
  await writeFile(temporary, content, { flag:'wx', mode:0o600 });
  await rename(temporary, path);
  console.log('Local Auth configured. Existing database settings preserved; no secrets printed.');
} catch {
  console.error('Local Auth setup refused: require development .env with absent or valid local Auth settings. No existing values overwritten.');
  process.exitCode = 1;
}
