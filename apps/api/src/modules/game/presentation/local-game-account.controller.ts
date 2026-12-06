import {Body,Controller,Get,Inject,Param,Patch,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {LocalGameAccountService,accountId,createGameAccountFields,updateGameAccountFields,idempotencyKey} from '../infrastructure/local-game-account-service.js';
@Controller()
export class LocalGameAccountController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalGameAccountService) private readonly accounts:LocalGameAccountService) {}
  private async run(req:Request,res:Response,action:string,work:()=>Promise<{status:number;body:unknown}>) {
    res.setHeader('Cache-Control','no-store');
    await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');
    const result=await work();
    res.status(result.status).json({success:true,data:result.body,meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
  }
  @Get('games') catalog(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'games-read',async()=>({status:200,body:await this.accounts.catalog(req.headers.authorization)}));}
  @Get('users/me/game-accounts') mine(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'game-accounts-read',async()=>({status:200,body:await this.accounts.mine(req.headers.authorization)}));}
  @Post('users/me/game-accounts') create(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'game-accounts-create',()=>this.accounts.create(req.headers.authorization,createGameAccountFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId));}
  @Patch('users/me/game-accounts/:id') update(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'game-accounts-update',()=>this.accounts.update(req.headers.authorization,accountId(id),updateGameAccountFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId));}
}
