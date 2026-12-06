import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import cors from 'cors';
import {localCorsOptions} from '../src/infrastructure/config/local-cors.js';
const env={NODE_ENV:'test',AUTH_LOCAL_ENABLED:'true'};
test('Local CORS is exact loopback allowlist and disabled outside explicit local Auth',()=>{
 assert.equal(localCorsOptions({...env,NODE_ENV:'production'}),undefined);assert.equal(localCorsOptions({...env,AUTH_LOCAL_ENABLED:'false'}),undefined);
 for(const origins of ['*','https://example.com','http://localhost:4200/path','http://user:secret@localhost:4200','null'])assert.throws(()=>localCorsOptions({...env,LOCAL_FRONTEND_ORIGINS:origins}));
});
test('Browser preflight allows auth/key/correlation headers only for known local frontend origins',async()=>{
 const app=express();app.use(cors(localCorsOptions(env)));app.get('/health',(_req,res)=>res.json({status:'ok'}));
 const r=await request(app).options('/users/me').set('Origin','http://127.0.0.1:4200').set('Access-Control-Request-Method','POST').set('Access-Control-Request-Headers','authorization,idempotency-key,content-type');
 assert.equal(r.status,204);assert.equal(r.headers['access-control-allow-origin'],'http://127.0.0.1:4200');assert.match(r.headers['access-control-allow-headers']!,/Idempotency-Key/i);assert.equal(r.headers['access-control-allow-credentials'],undefined);
 assert.equal((await request(app).get('/health').set('Origin','http://127.0.0.1:4201')).headers['access-control-allow-origin'],undefined);
 assert.equal((await request(app).get('/health').set('Origin','https://evil.invalid')).headers['access-control-allow-origin'],undefined);
});
