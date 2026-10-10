import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    response.status(status).json({
      success: false,
      error: {
        code: exception instanceof HttpException ? 'HTTP_ERROR' : 'INTERNAL_ERROR',
        message:
          exception instanceof HttpException
            ? exception.message
            : 'Unexpected server error',
      },
      meta: {
        request_id: response.locals.requestId,
        path: request.url,
      },
    });
  }
}

