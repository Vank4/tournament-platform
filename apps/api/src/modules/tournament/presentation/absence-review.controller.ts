import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {AbsenceReviewService} from '../infrastructure/absence-review-service.js';
@Controller()
export class AbsenceReviewController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(AbsenceReviewService) private readonly reviews:AbsenceReviewService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('absence-review-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('operator/tournaments/instances/:id/absence-evidence/:roster') evidence(@Param('id') id:string,@Param('roster') roster:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.reviews.operatorEvidence(req.headers.authorization,id,roster,res.locals.correlationId));}
 @Get('operator/tournaments/instances/:id/absence-reviews') list(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.reviews.list(req.headers.authorization,id));}
 @Post('operator/tournaments/instances/:id/absence-reviews') propose(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.reviews.propose(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Get('admin/tournaments/instances/:id/absence-reviews/:review') read(@Param('id') id:string,@Param('review') review:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.reviews.staffRead(req.headers.authorization,id,review,res.locals.correlationId));}
 @Post('admin/tournaments/instances/:id/absence-reviews/:review/confirm') confirm(@Param('id') id:string,@Param('review') review:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.reviews.confirm(req.headers.authorization,id,review,body,req.get('Idempotency-Key'),res.locals.correlationId));}
}
