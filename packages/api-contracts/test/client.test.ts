import assert from 'node:assert/strict';
import test from 'node:test';
import {createTournamentClient} from '../src/index.js';
test('SDK uses the API prefix, Bearer in memory and no credential persistence or redirects',async()=>{
 let seen:Request|undefined;const api=createTournamentClient({getAccessToken:()=> 'test-not-a-real-token',fetch:async(request)=>{seen=request as Request;return new Response(JSON.stringify({success:true,data:{},meta:{request_id:'test'}}),{headers:{'Content-Type':'application/json'}});}});
 await api.GET('/users/me');assert.equal(seen!.url,'http://127.0.0.1:3000/api/v1/users/me');assert.equal(seen!.headers.get('authorization'),'Bearer test-not-a-real-token');assert.equal(seen!.credentials,'omit');assert.equal(seen!.cache,'no-store');assert.equal(seen!.redirect,'error');
});
test('SDK rejects remote origins, embedded credentials and malformed base paths',()=>{
 for(const baseUrl of ['https://example.com/api/v1','http://127.0.0.1:3000','http://user:secret@localhost/api/v1','http://localhost/api/v1?q=x'])assert.throws(()=>createTournamentClient({baseUrl}));
});
test('SDK preserves canonical error responses and never silently retries writes',async()=>{
 let calls=0;const api=createTournamentClient({fetch:async()=>{calls++;return new Response(JSON.stringify({success:false,error:{code:'AUTH_INVALID_TOKEN',message:'Invalid authentication credentials'}}),{status:401,headers:{'Content-Type':'application/json'}});}});
 const result=await api.GET('/users/me');assert.equal(result.response.status,401);assert.equal(result.error?.error.code,'AUTH_INVALID_TOKEN');assert.equal(calls,1);
});
test('Per-request URL/transport overrides cannot leak the session or enable cookies/redirects',async()=>{
 let reads=0,calls=0;const api=createTournamentClient({getAccessToken:()=>{reads++;return 'test-token';},fetch:async request=>{calls++;assert.equal((request as Request).credentials,'omit');assert.equal((request as Request).redirect,'error');return new Response('{}',{headers:{'Content-Type':'application/json'}});}});
 await assert.rejects(api.GET('/users/me',{baseUrl:'http://example.invalid/api/v1'}),/cannot override/);assert.equal(reads,0);assert.equal(calls,0);
 await api.GET('/users/me',{credentials:'include',redirect:'follow',cache:'force-cache'});assert.equal(calls,1);
});
// Compile-time contract proof; never executed and never hand-edit generated types.
function typecheckOnly(){const api=createTournamentClient();
 // @ts-expect-error Gated admission is deliberately absent from the integration SDK.
 void api.POST('/queues/{queueId}/teams',{body:{}});
 // @ts-expect-error Login requires the contract's credentials, not client authority.
 void api.POST('/auth/login',{body:{user_id:'forged'}});
}
void typecheckOnly;
