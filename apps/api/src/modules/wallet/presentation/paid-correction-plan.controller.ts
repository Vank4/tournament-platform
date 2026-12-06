import {BadRequestException,Body,Controller,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {PaidCorrectionPlanService} from '../infrastructure/paid-correction-plan-service.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {PaidCorrectionExecutionService} from '../infrastructure/paid-correction-execution-service.js';
@Controller('admin/finance')
export class PaidCorrectionPlanController {
 constructor(@Inject(PaidCorrectionPlanService) private readonly service:PaidCorrectionPlanService,@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PaidCorrectionExecutionService) private readonly execution:PaidCorrectionExecutionService){}
 private async run(action:'PLAN'|'APPROVE'|'RELEASE',id:string,body:unknown,req:Request,res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('paid-correction-plan-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await this.service.command(req.headers.authorization,action,id,body,req.get('Idempotency-Key'),res.locals.correlationId),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Post('result-corrections/:id/plans') plan(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('PLAN',id,body,req,res);}
 @Post('result-correction-plans/:id/approve') approve(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('APPROVE',id,body,req,res);}
 @Post('result-correction-plans/:id/release') release(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run('RELEASE',id,body,req,res);}
 @Post('result-correction-plans/:id/execute') async execute(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('paid-correction-execute-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await this.execution.execute(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
}
