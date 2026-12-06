import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {QueueTermsService} from '../infrastructure/queue-terms-service.js';

@Controller()
export class QueueTermsController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(QueueTermsService) private readonly terms:QueueTermsService){}
  private async run(req:Request,res:Response,work:()=>Promise<unknown>){
    res.setHeader('Cache-Control','no-store');
    await this.auth.limit('queue-terms',req.ip??'unknown');
    if(Object.keys(req.query).length||(req.method==='GET'&&req.body&&Object.keys(req.body).length))throw new BadRequestException();
    const data=await work();return res.status(200).json({success:true,data,meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
  }
  @Get('tournaments/queues/:queueId/terms')
  read(@Param('queueId') queue:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.terms.read(req.headers.authorization,queue));}
  @Post('queues/:queueId/terms/acceptances')
  accept(@Param('queueId') queue:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){
    return this.run(req,res,()=>this.terms.accept(req.headers.authorization,queue,body,req.get('Idempotency-Key'),res.locals.correlationId));
  }
}
