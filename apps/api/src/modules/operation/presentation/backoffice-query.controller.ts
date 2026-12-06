import {Controller,Get,Inject,Param,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {BackofficeQueryService} from '../application/backoffice-query-service.js';
@Controller()
export class BackofficeQueryController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(BackofficeQueryService) private readonly queries:BackofficeQueryService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('backoffice-query',req.ip??'unknown');res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('admin/tournaments/instances') instances(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.instances(req.headers.authorization,req.query));}
 @Get('admin/finance/ledger-entries') ledger(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.ledger(req.headers.authorization,req.query));}
 @Get('admin/operators') operators(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.operators(req.headers.authorization,req.query));}
 @Get('admin/dashboard/overview-metrics') metrics(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.metrics(req.headers.authorization,req.query));}
 @Get('operator/me/overview-kpis') kpis(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.kpis(req.headers.authorization,req.query));}
 @Get('operator/me/attention-queue') attention(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.attention(req.headers.authorization,req.query));}
 @Get('operator/me/assignments') assignments(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.assignments(req.headers.authorization,req.query));}
 @Get('operator/open-shifts') shifts(@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.shifts(req.headers.authorization,req.query));}
 @Get('tournaments/instances/:id/checkin-status') checkin(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.checkin(req.headers.authorization,id,req.query));}
 @Get('tournaments/matches/:id/br-placements') br(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.queries.br(req.headers.authorization,id,req.query));}
}
