import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {PenaltyPaymentService} from '../infrastructure/penalty-payment-service.js';
import {emptyWalletBody} from '../infrastructure/local-wallet-service.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';

export function restrictionQuery(query:unknown){const q=strictFields(query,['game_id','tournament_instance_id']);return {game_id:q.game_id===undefined?undefined:uuid(q.game_id).toLowerCase(),instance_id:q.tournament_instance_id===undefined?undefined:uuid(q.tournament_instance_id).toLowerCase()};}
export function obligationCursor(query:unknown){const q=strictFields(query,['cursor']);return q.cursor===undefined?undefined:uuid(q.cursor).toLowerCase();}
@Controller('users/me')
export class ParticipationRestrictionsController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort,@Inject(PenaltyPaymentService) private readonly payments:PenaltyPaymentService){}
 private async run(req:Request,res:Response,action:string,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('participation-restrictions') status(@Req() req:Request,@Res() res:Response){return this.run(req,res,'participation-status',()=>{const context=restrictionQuery(req.query);return this.auth.withSessionActor(req.headers.authorization,async(tx,actor)=>{await this.auth.limit('participation-status-actor',actor);return this.restrictions.statusWithin(tx,actor,context);});});}
 @Get('penalty-obligations') list(@Req() req:Request,@Res() res:Response){return this.run(req,res,'penalty-list',()=>this.payments.list(req.headers.authorization,obligationCursor(req.query)));}
 @Get('penalty-obligations/:id') detail(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,'penalty-detail',()=>{if(Object.keys(req.query).length)throw new BadRequestException();return this.payments.detail(req.headers.authorization,id);});}
 @Post('penalty-obligations/:id/payments') pay(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,'penalty-pay',()=>{if(Object.keys(req.query).length)throw new BadRequestException();emptyWalletBody(body);return this.payments.pay(req.headers.authorization,id,req.get('Idempotency-Key'),res.locals.correlationId);});}
}
