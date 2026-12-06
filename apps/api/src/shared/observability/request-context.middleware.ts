import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const incoming = request.header('x-request-id');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const requestId = incoming && uuid.test(incoming) ? incoming : randomUUID();
    const correlation = request.header('x-correlation-id');
    const correlationId = correlation && uuid.test(correlation) ? correlation : requestId;

    response.setHeader('x-request-id', requestId);
    response.locals.requestId = requestId;
    response.setHeader('x-correlation-id', correlationId);
    response.locals.correlationId = correlationId;
    next();
  }
}

