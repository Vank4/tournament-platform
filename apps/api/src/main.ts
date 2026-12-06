import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './shared/errors/http-exception.filter.js';
import { loadEnvironment } from './infrastructure/config/load-environment.js';
import { loadRuntimeConfig } from './infrastructure/config/runtime-config.js';
import { validateLocalAuth } from './modules/identity/infrastructure/local-auth-service.js';
import {localCorsOptions} from './infrastructure/config/local-cors.js';

async function bootstrap(): Promise<void> {
  loadEnvironment();
  const config = loadRuntimeConfig(process.env);
  validateLocalAuth(process.env);
  const app = await NestFactory.create(AppModule, {rawBody:true});
  app.setGlobalPrefix('api/v1');
  const cors=localCorsOptions(process.env);if(cors)app.enableCors(cors);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();

  await app.listen(config.port, process.env.AUTH_LOCAL_ENABLED === 'true' ? '127.0.0.1' : '0.0.0.0');
}

void bootstrap().catch(() => {
  console.error('API startup failed. Verify configuration and runtime dependencies.');
  process.exitCode = 1;
});

