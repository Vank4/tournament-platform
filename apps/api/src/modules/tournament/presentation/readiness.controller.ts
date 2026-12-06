import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {ReadinessService} from '../infrastructure/readiness-service.js';
@Controller()
export class TournamentReadinessController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(ReadinessService) private readonly readiness:ReadinessService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('readiness-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('tournaments/instances/:id/readiness') read(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.readiness.read(req.headers.authorization,id));}
 @Post('tournaments/instances/:id/readiness/responses') respond(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.readiness.respond(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Get('operator/tournaments/instances/:id/readiness-attention') attention(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.readiness.attention(req.headers.authorization,id));}
}
