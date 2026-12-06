import { Body,Controller,Get,Inject,Param,Patch,Post,Req,Res } from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../infrastructure/local-auth-service.js';
import {LocalAdminRulesService,draftFields,publishFields} from '../infrastructure/local-admin-rules-service.js';
@Controller('admin')
export class LocalAdminRulesController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalAdminRulesService) private readonly rules:LocalAdminRulesService) {}
  private async run(req:Request,res:Response,action:string,work:()=>Promise<unknown>) {
    res.setHeader('Cache-Control','no-store');
    await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');
    res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
  }
  @Post('auth/step-up') mfa(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-mfa',()=>this.rules.stepUp(req.headers.authorization,body,res.locals.correlationId));}
  @Get('rules/drafts') list(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-list',()=>this.rules.list(req.headers.authorization));}
  @Get('rules/versions') versions(@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-versions',()=>this.rules.versions(req.headers.authorization));}
  @Post('rules/drafts') create(@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-create',()=>this.rules.create(req.headers.authorization,draftFields(body),res.locals.correlationId));}
  @Patch('rules/drafts/:id') update(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-update',()=>this.rules.update(req.headers.authorization,id,draftFields(body,true),res.locals.correlationId));}
  @Post('rules/drafts/:id/publish') publish(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response) {return this.run(req,res,'admin-publish',()=>this.rules.publish(req.headers.authorization,id,publishFields(body),res.locals.correlationId));}
}
