import { Controller, Get, Inject, Injectable, Res } from '@nestjs/common';
import type { Response } from 'express';
import { createDependencyChecks, readinessStatus } from '../../../infrastructure/health/dependency-readiness.js';
import { loadRuntimeConfig } from '../../../infrastructure/config/runtime-config.js';

@Injectable()
export class ReadinessService {
  async check() { return readinessStatus(createDependencyChecks(loadRuntimeConfig(process.env))); }
}

@Controller()
export class ReadinessController {
  constructor(@Inject(ReadinessService) private readonly readiness: ReadinessService) {}

  @Get('live')
  live(@Res() response: Response): void {
    response.json({ success: true, data: { status: 'ok', service: 'api' }, meta: this.meta(response) });
  }

  @Get('ready')
  async ready(@Res() response: Response): Promise<void> {
    let result: Awaited<ReturnType<ReadinessService['check']>>;
    try { result = await this.readiness.check(); }
    catch { result = { ready: false, postgres: 'unavailable', redis: 'degraded' }; }
    if (!result.ready) {
      response.status(503).json({ success: false, error: {
        code: 'HTTP_ERROR', message: 'Service dependencies unavailable',
        details: { postgres: result.postgres, redis: result.redis },
      }, meta: this.meta(response) });
      return;
    }
    response.json({ success: true, data: { status: 'ok', service: 'api', postgres: result.postgres, redis: result.redis }, meta: this.meta(response) });
  }

  private meta(response: Response) { return { request_id: response.locals.requestId, correlation_id: response.locals.correlationId }; }
}
