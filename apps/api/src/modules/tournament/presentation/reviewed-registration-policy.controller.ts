import {Body,Controller,Get,Headers,HttpCode,Inject,Param,Post,Req,UseInterceptors} from '@nestjs/common';
import type {Request} from 'express';
import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';
import {ReviewedRegistrationPolicy} from '../infrastructure/reviewed-registration-policy.js';

@Controller()
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class ReviewedRegistrationPolicyController {
  constructor(@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy){}
  @Post('admin/tournaments/registration-policies')
  @HttpCode(201)
  async create(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Body() body:unknown,@Req() req:Request){return {success:true,data:await this.policy.create(auth,body,key,req.res!.locals.correlationId)};}
  @Get('admin/tournaments/registration-policies/:id')
  async read(@Headers('authorization') auth:string|undefined,@Param('id') id:string){return {success:true,data:await this.policy.read(auth,id)};}
  @Post('admin/tournaments/registration-policies/:id/approve')
  @HttpCode(200)
  async approve(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return {success:true,data:await this.policy.approve(auth,id,body,key,req.res!.locals.correlationId)};}
  @Post('admin/compliance/queue-terms')
  @HttpCode(201)
  async publish(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Body() body:unknown,@Req() req:Request){return {success:true,data:await this.policy.publish(auth,body,key,req.res!.locals.correlationId)};}
}
