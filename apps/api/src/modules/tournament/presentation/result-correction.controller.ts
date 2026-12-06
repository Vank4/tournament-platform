import {BadRequestException,Body,Controller,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {ResultCorrectionService} from '../infrastructure/result-correction-service.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
@Controller('admin/tournaments')
export class ResultCorrectionController {
 constructor(@Inject(ResultCorrectionService) private readonly service:ResultCorrectionService,@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 private async run(action:'PROPOSE'|'APPROVE',id:string,body:unknown,req:Request,res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('result-correction-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await this.service.command(req.headers.authorization,action,id,body,req.get('Idempotency-Key'),res.locals.correlationId),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Post('matches/:id/corrections') propose(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('PROPOSE',id,body,req,res);}
 @Post('result-corrections/:id/approve') approve(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('APPROVE',id,body,req,res);}
}
