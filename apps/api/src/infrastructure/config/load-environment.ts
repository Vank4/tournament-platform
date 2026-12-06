import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The relative layout is identical in src/ and dist/. Never print env contents.
export const repositoryEnvPath = fileURLToPath(new URL('../../../../../.env', import.meta.url));

export function loadEnvironment(options: {
  cwd?: string;
  fallbackPath?: string;
  exists?: (path: string) => boolean;
  load?: (path: string) => void;
} = {}): void {
  const exists = options.exists ?? existsSync;
  const load = options.load ?? ((path: string) => process.loadEnvFile(path));
  const localPath = resolve(options.cwd ?? process.cwd(), '.env');
  const fallbackPath = options.fallbackPath ?? repositoryEnvPath;
  // A workspace-local file is an explicit override, not merged with root secrets.
  // Node preserves variables already provided by the process environment.
  if (exists(localPath)) load(localPath);
  else if (localPath !== fallbackPath && exists(fallbackPath)) load(fallbackPath);
}
