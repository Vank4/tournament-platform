import {BadRequestException,Body,Controller,Get,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {AttendanceService} from '../infrastructure/attendance-service.js';
@Controller()
export class TournamentAttendanceController {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(AttendanceService) private readonly attendance:AttendanceService){}
 private async run(req:Request,res:Response,work:()=>Promise<unknown>){res.setHeader('Cache-Control','no-store');await this.auth.limit('attendance-http',req.ip??'unknown');if(Object.keys(req.query).length)throw new BadRequestException();res.status(200).json({success:true,data:await work(),meta:{request_id:res.locals.requestId,correlation_id:res.locals.correlationId}});}
 @Get('tournaments/instances/:id/attendance') read(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.attendance.read(req.headers.authorization,id));}
 @Post('tournaments/instances/:id/attendance/check-in') checkIn(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.attendance.checkIn(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
 @Get('operator/tournaments/instances/:id/attendance') board(@Param('id') id:string,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.attendance.board(req.headers.authorization,id));}
 @Post('operator/tournaments/instances/:id/attendance/contacts') contact(@Param('id') id:string,@Body() body:unknown,@Req() req:Request,@Res() res:Response){return this.run(req,res,()=>this.attendance.contact(req.headers.authorization,id,body,req.get('Idempotency-Key'),res.locals.correlationId));}
}
