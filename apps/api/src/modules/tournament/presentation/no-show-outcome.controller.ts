import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {NoShowOutcomeService} from '../infrastructure/no-show-outcome-service.js';
@Controller()
export class NoShowOutcomeController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NoShowOutcomeService) private readonly outcomes:NoShowOutcomeService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('walkover-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('operator/tournaments/instances/:id/no-show-outcome') read(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.outcomes.read(req.headers.authorization,id));}
 @Post('operator/tournaments/instances/:id/no-show-outcome') record(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.outcomes.record(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
}
