import { loadEnvironment } from './infrastructure/config/load-environment.js';
import { loadRuntimeConfig } from './infrastructure/config/runtime-config.js';
import { checkDependencies, createDependencyChecks } from './infrastructure/health/dependency-readiness.js';

try {
  loadEnvironment();
  const config = loadRuntimeConfig(process.env);
  const ready = await checkDependencies(createDependencyChecks(config));
  console.log(ready ? 'Dependencies ready' : 'Dependencies unavailable');
  process.exitCode = ready ? 0 : 1;
} catch {
  console.error('Readiness check failed. Verify environment configuration.');
  process.exitCode = 1;
}
