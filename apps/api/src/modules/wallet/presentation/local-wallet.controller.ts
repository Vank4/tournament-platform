import {BadRequestException,Body,Controller,Get,Inject,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {LocalWalletService,emptyWalletBody,ledgerCursor} from '../infrastructure/local-wallet-service.js';
@Controller('wallet')
export class LocalWalletController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalWalletService) private readonly wallet:LocalWalletService) {}
  private async run(req:Request,res:Response,action:string,work:()=>Promise<unknown>) {
    res.setHeader('Cache-Control','no-store');await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');
    res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
  }
  @Post() initialize(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'wallet-initialize',async()=>{emptyWalletBody(body);return (await this.wallet.initialize(req.headers.authorization,idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body;});}
  @Get() read(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'wallet-read',()=>{if(Object.keys(req.query).length)throw new BadRequestException();return this.wallet.read(req.headers.authorization);});}
  @Get('ledger') history(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'wallet-history',()=>this.wallet.history(req.headers.authorization,ledgerCursor(req.query)));}
}
