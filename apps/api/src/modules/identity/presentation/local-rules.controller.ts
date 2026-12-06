import { Body, Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../infrastructure/local-auth-service.js';
import { LocalRulesService, acceptanceFields } from '../infrastructure/local-rules-service.js';

@Controller()
export class LocalRulesController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,
    @Inject(LocalRulesService) private readonly rules:LocalRulesService) {}
  private async run(req:Request, res:Response, work:() => Promise<unknown>) {
    res.setHeader('Cache-Control','no-store');
    await this.auth.limit('rules', req.ip ?? req.socket.remoteAddress ?? 'unknown');
    const data = await work();
    res.status(200).json({ success:true, data, meta:{ request_id:res.locals.requestId, correlation_id:res.locals.correlationId } });
  }
  @Get('rules')
  list(@Req() req:Request, @Res() res:Response) {
    return this.run(req,res,() => this.rules.list(req.headers.authorization));
  }
  @Get('users/me/rule-acceptances')
  history(@Req() req:Request, @Res() res:Response) {
    return this.run(req,res,() => this.rules.history(req.headers.authorization));
  }
  @Post('users/me/rule-acceptances')
  accept(@Body() body:unknown, @Req() req:Request, @Res() res:Response) {
    return this.run(req,res,() => this.rules.accept(req.headers.authorization,acceptanceFields(body),res.locals.correlationId));
  }
}
