import {Body,Controller,Inject,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../infrastructure/local-auth-service.js';
import {LocalStaffAccess} from '../infrastructure/local-staff-access.js';
@Controller()
export class LocalStaffController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalStaffAccess) private readonly staff:LocalStaffAccess){}
 @Post('admin/staff/auth/step-up') async stepUp(@Body() body:unknown,@Req() req:Request,@Res() res:Response){
  res.setHeader('Cache-Control','no-store');await this.auth.limit('admin-mfa',req.ip??'unknown');
  res.status(200).json({success:true,data:await this.staff.stepUp(req.headers.authorization,body,res.locals.correlationId),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});
 }
}
