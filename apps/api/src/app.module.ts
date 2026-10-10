import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { HealthController } from './modules/health/presentation/health.controller.js';
import { RequestContextMiddleware } from './shared/observability/request-context.middleware.js';

@Module({
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}

