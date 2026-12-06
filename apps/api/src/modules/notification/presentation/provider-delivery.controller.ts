import {Controller,Inject,Param,Post,Req,Res} from '@nestjs/common';
import type {Request,Response} from 'express';
import {ProviderDeliveryService} from '../infrastructure/provider-delivery-service.js';
@Controller('notification/providers')
export class ProviderDeliveryController {
 constructor(@Inject(ProviderDeliveryService) private readonly service:ProviderDeliveryService){}
 @Post(':provider/delivery') async receive(@Param('provider') provider:string,@Req() req:Request&{rawBody?:Buffer},@Res() res:Response){res.setHeader('Cache-Control','no-store');const data=await this.service.receive(provider,req.rawBody,req.headers,{method:req.method,request_target:req.originalUrl});res.status(202).json({success:true,data});}
}
