import {BadRequestException,Body,Controller,Headers,HttpCode,Inject,Param,Post,Req,UseInterceptors} from '@nestjs/common';
import type {Request} from 'express';
import {strictFields} from '../../../shared/security/staff-mutation.js';
import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';
import {RegistrationLifecycle} from '../infrastructure/registration-lifecycle.js';

@Controller('admin/tournaments/instances')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class RegistrationLifecycleController {
  constructor(@Inject(RegistrationLifecycle) private readonly lifecycle:RegistrationLifecycle){}
  private async run(action:'FINAL_LOCK'|'CANCEL'|'FINALIZE'|'COMPLETE'|'SPAWN',auth:string|undefined,key:string|undefined,id:string,body:unknown,req:Request){
    if(Object.keys(req.query).length)throw new BadRequestException();
    const input=strictFields(body??{},action==='CANCEL'?['reason']:[]);
    const result=await this.lifecycle.command(auth,action,id,key,req.res!.locals.correlationId,input.reason);
    return {success:true,data:result.body};
  }
  @Post(':id/final-lock') @HttpCode(200)
  lock(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return this.run('FINAL_LOCK',auth,key,id,body,req);}
  @Post(':id/cancel') @HttpCode(200)
  cancel(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return this.run('CANCEL',auth,key,id,body,req);}
  @Post(':id/finalize') @HttpCode(200)
  finalize(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return this.run('FINALIZE',auth,key,id,body,req);}
  @Post(':id/complete') @HttpCode(200)
  complete(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return this.run('COMPLETE',auth,key,id,body,req);}
  @Post(':id/spawn-next') @HttpCode(200)
  spawn(@Headers('authorization') auth:string|undefined,@Headers('idempotency-key') key:string|undefined,@Param('id') id:string,@Body() body:unknown,@Req() req:Request){return this.run('SPAWN',auth,key,id,body,req);}
}
