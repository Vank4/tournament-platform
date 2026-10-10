import { NestFactory } from '@nestjs/core';
import { RealtimeModule } from './realtime.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(RealtimeModule);
  app.enableShutdownHooks();
  const port = Number(process.env.REALTIME_PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();

