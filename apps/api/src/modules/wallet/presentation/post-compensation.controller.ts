import {BadRequestException,Body,Controller,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {PostCompensationService} from '../infrastructure/post-compensation-service.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {strictFields} from '../../../shared/security/staff-mutation.js';
@Controller('admin/finance')
export class PostCompensationController {
 constructor(@Inject(PostCompensationService) private readonly service:PostCompensationService,@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 private async run(action:'PLAN'|'APPROVE'|'EXECUTE',id:string,body:unknown,req:Request,res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('post-compensation-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();strictFields(body,[],[]);const data=await this.service.command(req.headers.authorization,action,id,req.get('Idempotency-Key'),res.locals.correlationId);res.status(200).json({success:true,data,meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Post('exception-cases/:id/compensation-plan') plan(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('PLAN',id,body,req,res);}
 @Post('compensation-plans/:id/approve') approve(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('APPROVE',id,body,req,res);}
 @Post('compensation-plans/:id/execute') execute(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('EXECUTE',id,body,req,res);}
}
