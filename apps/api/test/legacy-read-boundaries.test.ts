import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {AppModule} from '../src/app.module.js';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import {LeaderboardService} from '../src/modules/engagement/infrastructure/leaderboard.service.js';
import {OperatorReviewService} from '../src/modules/operation/infrastructure/operator-review.service.js';
test('CCR042 public leaderboard rejects oversized, fractional, repeated or injected limits before database access',async context=>{
 const module=await Test.createTestingModule({imports:[AppModule]}).compile();isolateAuthBoundary(module);
 const service=module.get(LeaderboardService);let calls=0;service.getLeaderboard=async(_id,limit)=>{calls++;assert.equal(limit,100);return {definition:{},entries:[]};};
 const app=module.createNestApplication({logger:false});app.setGlobalPrefix('api/v1');await app.init();context.after(()=>app.close());const http=request(app.getHttpServer()),id=randomUUID();
 for(const suffix of ['?limit=101','?limit=0','?limit=-1','?limit=1.5','?limit=1x','?limit=','?limit=1&limit=2','?user_id='+id])assert.equal((await http.get(`/api/v1/leaderboards/${id}`+suffix)).status,400,suffix);
 assert.equal((await http.get('/api/v1/leaderboards/bad-id?limit=100')).status,400);assert.equal(calls,0);assert.equal((await http.get(`/api/v1/leaderboards/${id}?limit=100`)).status,200);assert.equal(calls,1);
 for(const suffix of ['/reviews?user_id='+id,'/reputation?include_private=true'])assert.equal((await http.get(`/api/v1/operators/${id}`+suffix)).status,400);
 const assessment=`/api/v1/admin/finance/result-corrections/${id}/assessment`;
 assert.equal((await http.get(assessment+'?amount_v=1')).status,400);
 assert.equal((await http.get(assessment).send({amount_v:'1'})).status,400);
});
test('CCR042 review overflow fails instead of silently representing incomplete public history',async()=>{
 const service=new OperatorReviewService({withSystemTransaction:async(work:any)=>work({query:async()=>({rows:Array.from({length:101},(_,id)=>({id}))})})} as any);
 await assert.rejects(service.getOperatorReviews(randomUUID()),{status:503});
});
