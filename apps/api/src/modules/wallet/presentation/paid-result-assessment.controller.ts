import {BadRequestException,Controller,Get,Inject,Param,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {PaidResultAssessmentService} from '../infrastructure/paid-result-assessment-service.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
@Controller('admin/finance/result-corrections')
export class PaidResultAssessmentController {
 constructor(@Inject(PaidResultAssessmentService) private readonly service:PaidResultAssessmentService,@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 @Get(':id/assessment') async read(@Param('id') id:string,@Req() req:Request,@Res() res:Response){
  res.setHeader('Cache-Control','no-store');await this.auth.limit('paid-result-assessment-http',req.ip??'unknown');
  if(Object.keys(req.query).length||(req.body!==undefined&&(!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).length)))throw new BadRequestException();
  res.status(200).json({success:true,data:await this.service.read(req.headers.authorization,id),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
 }
}
