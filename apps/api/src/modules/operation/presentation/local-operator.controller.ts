import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {LocalOperatorReviewerAccess} from '../../identity/infrastructure/local-operator-reviewer-access.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {LocalOperatorService,applicationId,applicationRevision,emptyApplicationBody,reviewFields} from '../infrastructure/local-operator-service.js';
@Controller()
export class LocalOperatorController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalOperatorService) private readonly ops:LocalOperatorService,@Inject(LocalOperatorReviewerAccess) private readonly reviewers:LocalOperatorReviewerAccess) {}
  private async run(req:Request,res:Response,action:string,work:()=>Promise<unknown>) {res.setHeader('Cache-Control','no-store');await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
  @Post('operator/applications') submit(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-submit',async()=>{emptyApplicationBody(body);return (await this.ops.submit(req.headers.authorization,idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body;});}
  @Get('operator/me/application') mine(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-read',()=>this.ops.mine(req.headers.authorization));}
  @Get('operator/me/profile') profile(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-profile',()=>this.ops.profile(req.headers.authorization));}
  @Post('operator/me/application/withdraw') withdraw(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-withdraw',async()=>(await this.ops.withdraw(req.headers.authorization,applicationRevision(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
  @Post('admin/operator/auth/step-up') mfa(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-reviewer-mfa',()=>this.reviewers.stepUp(req.headers.authorization,body,res.locals.correlationId));}
  @Get('admin/operator/applications') list(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-admin-list',()=>this.ops.list(req.headers.authorization));}
  @Post('admin/operator/applications/:id/review') review(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'operator-admin-review',async()=>(await this.ops.review(req.headers.authorization,applicationId(id),reviewFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
}
