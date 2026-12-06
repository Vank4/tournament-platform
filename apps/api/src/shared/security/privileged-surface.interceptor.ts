import {CallHandler,ExecutionContext,Inject,Injectable,NestInterceptor,BadRequestException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {map} from 'rxjs/operators';
import {LocalAuthService} from '../../modules/identity/infrastructure/local-auth-service.js';
import {strictFields} from './staff-mutation.js';

@Injectable()
export class PrivilegedSurfaceInterceptor implements NestInterceptor {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
  async intercept(context:ExecutionContext,next:CallHandler){
    const http=context.switchToHttp(),req=http.getRequest<Request>(),res=http.getResponse<Response>();
    res.setHeader('Cache-Control','no-store');
    await this.auth.limit('privileged-surface',req.ip??'unknown');
    if(Object.keys(req.query).length)throw new BadRequestException();
    if(req.method==='POST'&&/\/(publish|activate|end|claim|grant-rewards)$/.test(req.path))strictFields(req.body??{},[]);
    return next.handle().pipe(map(value=>({...value,meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}})));
  }
}
