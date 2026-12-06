import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApplicationError, applicationErrors } from './application-error.js';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof ApplicationError ? applicationErrors[exception.code].status : exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    response.status(status).json({
      success: false,
      error: {
        code: exception instanceof ApplicationError ? exception.code : status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR',
        message: exception instanceof ApplicationError ? exception.message : status >= 500 ? 'Unexpected server error' : `Request failed (HTTP ${status})`,
      },
      meta: {
        request_id: response.locals.requestId,
        correlation_id: response.locals.correlationId,
      },
    });
  }
}

