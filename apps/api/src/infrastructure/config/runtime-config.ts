export interface RuntimeConfig {
  port: number;
  databaseUrl: string;
  redisUrl: string;
}

export function loadRuntimeConfig(env: NodeJS.ProcessEnv): RuntimeConfig {
  for (const flag of ['REAL_MONEY_ENTRY_ENABLED', 'REAL_MONEY_PAYOUT_ENABLED']) {
    if (env[flag] && env[flag] !== 'false') throw new Error(`${flag} cannot enable real money without approved compliance gates`);
  }
  const port = Number(env.API_PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }
  function connection(name: string, protocols: string[]): string {
    const value = env[name];
    if (!value) throw new Error(`${name} is required`);
    try {
      const url = new URL(value);
      if (!protocols.includes(url.protocol) || !url.hostname) throw new Error();
    } catch {
      throw new Error(`${name} must be a valid connection URL`);
    }
    return value;
  }
  return {
    port,
    databaseUrl: connection('DATABASE_URL', ['postgres:', 'postgresql:']),
    redisUrl: connection('REDIS_URL', ['redis:', 'rediss:']),
  };
}
