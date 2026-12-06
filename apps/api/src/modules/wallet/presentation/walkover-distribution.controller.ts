import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {WalkoverDistributionService} from '../infrastructure/walkover-distribution-service.js';
@Controller()
export class WalkoverDistributionController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(WalkoverDistributionService) private readonly service:WalkoverDistributionService){}
 private async run(req:Request,res:Response,id:string,action:'read'|'plan',body:unknown){res.setHeader('Cache-Control','no-store');await this.auth.limit('walkover-distribution-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.json({success:true,data:await this.service.command(req.headers.authorization,id,action,body,req.get('Idempotency-Key'),res.locals.correlationId),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('admin/wallet/sandbox/tournaments/:id/walkover-distribution') read(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,id,'read',{});}
 @Post('admin/wallet/sandbox/tournaments/:id/walkover-distribution') plan(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,id,'plan',body);}
}
