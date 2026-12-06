import {BadRequestException,Body,Controller,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {BattleRoyaleResultService} from '../infrastructure/battle-royale-result-service.js';
@Controller()
export class BattleRoyaleResultController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(BattleRoyaleResultService) private readonly br:BattleRoyaleResultService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('br-result-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Post('tournaments/matches/:id/br-placements') save(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.br.save(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Post('tournaments/matches/:id/br-placements/submit') submit(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.br.submit(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Post('admin/tournaments/matches/:id/br-placements/review') review(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.br.review(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Post('admin/tournaments/matches/:id/br-placements/finalize') finalize(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.br.finalize(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
}
