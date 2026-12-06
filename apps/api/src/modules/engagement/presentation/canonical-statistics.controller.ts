import {BadRequestException,Controller,Get,Inject,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {CanonicalResultStatisticsPort} from '../application/canonical-result-statistics-port.js';
@Controller()
export class CanonicalStatisticsController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(CanonicalResultStatisticsPort) private readonly stats:CanonicalResultStatisticsPort){}
 @Get('users/me/competitive-results') async own(@Req() req:Request,@Res() res:Response){res.setHeader('Cache-Control','no-store');await this.auth.limit('canonical-statistics',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();const data=await this.auth.withSessionActor(req.headers.authorization,async(tx,actor)=>({items:await this.stats.ownWithin(tx,actor),season_points_ready:false}));res.status(200).json({success:true,data,meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
}
