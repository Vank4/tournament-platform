import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { LocalAuthService,fields, validateLocalAuth, hashToken } from '../src/modules/identity/infrastructure/local-auth-service.js';

test('local Auth cannot start in production or with placeholder signing material', () => {
  assert.throws(() => validateLocalAuth({ AUTH_LOCAL_ENABLED:'true', NODE_ENV:'production', AUTH_LOCAL_SIGNING_KEY:'a'.repeat(64) }));
  assert.throws(() => validateLocalAuth({ AUTH_LOCAL_ENABLED:'true', NODE_ENV:'development', AUTH_LOCAL_SIGNING_KEY:'replace-me' }));
  validateLocalAuth({ AUTH_LOCAL_ENABLED:'true', NODE_ENV:'development', AUTH_LOCAL_SIGNING_KEY:'a'.repeat(64) });
  validateLocalAuth({ NODE_ENV:'production' });
});
test('local Auth DTO validation rejects injected privileges and unsafe token shapes', () => {
  assert.throws(() => fields({ email:'player@example.com', password:'a'.repeat(12), role:'ADMIN' }, { email:[3,254], password:[12,128] }));
  assert.throws(() => fields({ token:'secret-in-url' }, { token:[64,64] }));
  assert.throws(() => fields({ email:'not-an-email' }, { email:[3,254] }));
  assert.throws(() => fields({ username:'<script>' }, { username:[3,32] }));
  assert.equal(hashToken('a'.repeat(64)).length, 64);
  assert.notEqual(hashToken('a'.repeat(64)), 'a'.repeat(64));
});

test('Real rate-limiter logic fails closed on unavailable Redis and rejects quota exhaustion independently of HTTP auth fixtures',async()=>{
 const previous={AUTH_LOCAL_ENABLED:process.env.AUTH_LOCAL_ENABLED,AUTH_LOCAL_SIGNING_KEY:process.env.AUTH_LOCAL_SIGNING_KEY,NODE_ENV:process.env.NODE_ENV};Object.assign(process.env,{AUTH_LOCAL_ENABLED:'true',AUTH_LOCAL_SIGNING_KEY:'a'.repeat(64),NODE_ENV:'test'});
 try{
  const service=new LocalAuthService();let exhausted=false;
  (service as any).redis={isOpen:true,withAbortSignal:()=>({eval:async()=>{if(exhausted)return 21;throw new Error('TEST dependency unavailable');}})};
  await assert.rejects(service.limit('read','test-subject'),{status:503});exhausted=true;await assert.rejects(service.limit('read','test-subject'),{code:'AUTH_RATE_LIMITED'});
 }finally{for(const [key,value]of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
test('Auth routes are disabled by default and never return tokens', async (context) => {
  const previous = process.env.AUTH_LOCAL_ENABLED;
  delete process.env.AUTH_LOCAL_ENABLED;
  context.after(() => { if (previous === undefined) delete process.env.AUTH_LOCAL_ENABLED; else process.env.AUTH_LOCAL_ENABLED = previous; });
  const module = await Test.createTestingModule({ imports:[AppModule] }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  context.after(() => app.close());
  const result = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email:'player@example.com', password:'secret-password' });
  assert.equal(result.status, 404);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(JSON.stringify(result.body).includes('secret-password'), false);
});
