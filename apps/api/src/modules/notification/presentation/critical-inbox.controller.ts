import {Controller,Get,Inject,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {CriticalInboxService} from '../infrastructure/critical-inbox-service.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
@Controller()
export class CriticalInboxController {
 constructor(@Inject(CriticalInboxService) private readonly inbox:CriticalInboxService,@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 @Get('users/me/critical-notifications') async read(@Req() req:Request,@Res() res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('critical-inbox-http',req.ip??'unknown');res.json({success:true,data:await this.inbox.read(req.headers.authorization,req.query),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
}
