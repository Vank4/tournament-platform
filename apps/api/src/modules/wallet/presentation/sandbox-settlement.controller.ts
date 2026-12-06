import {BadRequestException,Controller,Get,Headers,HttpCode,Inject,Param,Post,Req,UseInterceptors} from '@nestjs/common';
import type {Request} from 'express';
import {strictFields} from '../../../shared/security/staff-mutation.js';
import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';
import {SandboxSettlementService} from '../infrastructure/sandbox-settlement-service.js';
@Controller('admin/wallet/sandbox/tournaments')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class SandboxSettlementController {
 constructor(@Inject(SandboxSettlementService) private readonly service:SandboxSettlementService){}
 private async run(action:'capture'|'allocate'|'settle'|'reconcile'|'read',auth:string|undefined,key:string|undefined,id:string,req:Request){if(Object.keys(req.query).length)throw new BadRequestException();if(action!=='read')strictFields(req.body??{},[]);return {success:true,data:await this.service.command(auth,action,id,key,req.res!.locals.correlationId)};}
 @Get(':id') read(@Headers('authorization') a:string|undefined,@Param('id') id:string,@Req() req:Request){return this.run('read',a,undefined,id,req);}
 @Post(':id/capture') @HttpCode(200) capture(@Headers('authorization') a:string|undefined,@Headers('idempotency-key') k:string|undefined,@Param('id') id:string,@Req() r:Request){return this.run('capture',a,k,id,r);}
 @Post(':id/allocate') @HttpCode(200) allocate(@Headers('authorization') a:string|undefined,@Headers('idempotency-key') k:string|undefined,@Param('id') id:string,@Req() r:Request){return this.run('allocate',a,k,id,r);}
 @Post(':id/settle') @HttpCode(200) settle(@Headers('authorization') a:string|undefined,@Headers('idempotency-key') k:string|undefined,@Param('id') id:string,@Req() r:Request){return this.run('settle',a,k,id,r);}
 @Post(':id/reconcile') @HttpCode(200) reconcile(@Headers('authorization') a:string|undefined,@Headers('idempotency-key') k:string|undefined,@Param('id') id:string,@Req() r:Request){return this.run('reconcile',a,k,id,r);}
}
