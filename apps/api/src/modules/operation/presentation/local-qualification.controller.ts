import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {LocalQualificationService,onboardingPolicyFields,qualificationPolicyFields,assessmentFields} from '../infrastructure/local-qualification-service.js';
import {LocalGameModeService,modeFields} from '../../game/infrastructure/local-game-mode-service.js';
import {applicationId} from '../infrastructure/local-operator-service.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
@Controller()
export class LocalQualificationController {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalQualificationService) private readonly qualification:LocalQualificationService,@Inject(LocalGameModeService) private readonly modes:LocalGameModeService){}
  private async run(req:Request,res:Response,action:string,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit(action,req.ip??req.socket.remoteAddress??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
  @Get('admin/operator/policies') policies(@Req() req:Request,@Res() res:Response){return this.run(req,res,'operator-policy-read',()=>this.qualification.listPolicies(req.headers.authorization));}
  @Post('admin/operator/policies') publish(@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,'operator-policy-write',async()=>(await this.qualification.publishOnboarding(req.headers.authorization,onboardingPolicyFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
  @Get('admin/operator/qualification-policies') qualificationPolicies(@Req() req:Request,@Res() res:Response){return this.run(req,res,'qualification-policy-read',()=>this.qualification.listPolicies(req.headers.authorization,true));}
  @Post('admin/operator/qualification-policies') qualificationPublish(@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,'qualification-policy-write',async()=>(await this.qualification.publishQualification(req.headers.authorization,qualificationPolicyFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
  @Post('admin/operator/applications/:id/qualification-attempts') assess(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,'qualification-assessment',async()=>(await this.qualification.record(req.headers.authorization,applicationId(id),assessmentFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
  @Get('operator/me/qualifications') mine(@Req() req:Request,@Res() res:Response){return this.run(req,res,'qualification-read',()=>this.qualification.mine(req.headers.authorization));}
  @Get('games/:id/modes') listModes(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,'game-mode-read',()=>this.modes.list(req.headers.authorization,applicationId(id)));}
  @Post('admin/games/:id/modes') createMode(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,'game-mode-create',async()=>(await this.modes.create(req.headers.authorization,applicationId(id),modeFields(body),idempotencyKey(req.get('Idempotency-Key')),res.locals.correlationId)).body);}
}
