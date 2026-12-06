import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import {request as httpRequest} from 'node:http';
import {Controller,Module,Post,Req} from '@nestjs/common';
import type {RawBodyRequest} from '@nestjs/common';
import type {Request} from 'express';
import {Test} from '@nestjs/testing';

@Controller()
class ParserProbe {
 @Post('probe') probe(@Req() req:RawBodyRequest<Request>){return {body:req.body,raw:req.rawBody?.toString('hex')};}
}
@Module({controllers:[ParserProbe]}) class ParserModule {}

test('Patched default Nest parser survives malformed compressed bodies and preserves exact signed callback bytes',async context=>{
 const module=await Test.createTestingModule({imports:[ParserModule]}).compile(),app=module.createNestApplication({rawBody:true,logger:false});
 await app.listen(0,'127.0.0.1');context.after(()=>app.close());
 const address=app.getHttpServer().address();assert.ok(address&&typeof address!=='string');
 const send=(body:Buffer,encoding?:string)=>new Promise<{status:number;body:string}>((resolve,reject)=>{
  const r=httpRequest({hostname:'127.0.0.1',port:address.port,path:'/probe',method:'POST',headers:{'Content-Type':'application/json','Content-Length':body.length,...(encoding?{'Content-Encoding':encoding}:{})}},res=>{let text='';res.on('data',chunk=>{text+=chunk;});res.on('end',()=>resolve({status:res.statusCode!,body:text}));});r.on('error',reject);r.end(body);
 });
 const bytes=Buffer.from('{ "status" : "DELIVERED", "n": 1 }\n');
 const valid=await send(bytes);assert.equal(valid.status,201);assert.equal(JSON.parse(valid.body).raw,bytes.toString('hex'));
 const compressed=await send(gzipSync(bytes),'gzip');assert.equal(compressed.status,201);assert.equal(JSON.parse(compressed.body).raw,bytes.toString('hex'));
 const broken=await send(Buffer.concat([gzipSync(bytes),Buffer.from('invalid trailing bytes')]),'gzip');assert.ok(broken.status>=400&&broken.status<500,broken.body);
 assert.equal((await send(bytes)).status,201);
});
