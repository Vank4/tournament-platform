import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {ForbiddenException} from '@nestjs/common';
import {EventEngineService} from '../src/modules/engagement/infrastructure/event-engine.service.js';
import {SeasonalRewardService} from '../src/modules/engagement/infrastructure/seasonal-reward.service.js';
import {validateEventTemplate,validateEventCampaign} from '../src/modules/engagement/application/event-admin-input.js';

function fixture(allowed=true){
  let writes=0;const tx={query:async(sql:string,params:any[])=>{writes++;return {rows:[{id:params?.[0],code:params?.[1]}]};}};
  const caps:string[]=[];const store={executeOnceWithin:async(_tx:any,_scope:any,work:any)=>work(),appendAudit:async()=>{}};
  return {auth:{withStaffActor:async(_a:any,cap:string,work:any)=>{caps.push(cap);if(!allowed)throw new ForbiddenException();return work(tx,'actor',store,'sid');},withSessionActor:async(_a:any,work:any)=>work(tx,'actor',store,'sid')} as any,caps,get writes(){return writes;}};
}
const campaign=()=>({code:'test',name:'Test',startsAt:'2030-01-01T00:00:00Z',endsAt:'2030-01-02T00:00:00Z',objectives:[{capability:'MATCH_WON',targetCount:1}],rewards:[]});
test('Event definition DTOs reject capabilities/owner injection, bad dates and unbounded nested rules',()=>{
  validateEventTemplate({code:'test',name:'Test',category:'WEEKEND'});
  validateEventCampaign(campaign());
  for(const body of [{...campaign(),approvedBy:randomUUID()},{...campaign(),startsAt:'garbage'},{...campaign(),objectives:[{capability:'RUN_CODE',targetCount:1}]},{...campaign(),objectives:[{capability:'MATCH_WON',targetCount:1.5}]},{...campaign(),rewards:[{rewardType:'V_TOKEN',rewardValue:-1}]}])assert.throws(()=>validateEventCampaign(body));
});
test('Template authoring requires SEASON_MANAGEMENT and explicit idempotency; ordinary sessions write nothing',async()=>{
  const denied=fixture(false),service=new EventEngineService(denied.auth);
  await assert.rejects(()=>service.createTemplate('Player',{code:'test',name:'Test',category:'WEEKEND'},randomUUID()),ForbiddenException);
  assert.equal(denied.writes,0);assert.deepEqual(denied.caps,['SEASON_MANAGEMENT']);
  const f=fixture(),allowed=new EventEngineService(f.auth);
  await assert.rejects(()=>allowed.createTemplate('staff',{code:'test',name:'Test',category:'WEEKEND'}));assert.equal(f.writes,0);
  const result=await allowed.createTemplate('staff',{code:'test',name:'Test',category:'WEEKEND'},randomUUID());assert.equal(result.code,'test');
});
test('Client asserted sourceId/userId/delta cannot manufacture event progress or rewards, even as staff',async()=>{
  const f=fixture(),service=new EventEngineService(f.auth);
  await assert.rejects(()=>service.evaluateProgress('staff',{userId:randomUUID(),sourceId:randomUUID(),capability:'MATCH_WON',delta:999}), (e:any)=>e.code==='CANONICAL_SOURCE_REQUIRED');
  await assert.rejects(()=>service.claimReward('player',randomUUID(),randomUUID()),(e:any)=>e.code==='CANONICAL_SOURCE_REQUIRED');
  assert.equal(f.writes,0);
});
test('Seasonal revenue override and grants cannot mint money/prestige without reviewed canonical finance sources',async()=>{
  const f=fixture(),service=new SeasonalRewardService(f.auth);
  await assert.rejects(()=>service.estimateOrReconcileFund('staff',{seasonId:randomUUID(),platformRevenueOverride:'999999'}),(e:any)=>e.code==='CANONICAL_SOURCE_REQUIRED');
  await assert.rejects(()=>service.grantSeasonRewards('staff',{seasonId:randomUUID()}),(e:any)=>e.code==='CANONICAL_SOURCE_REQUIRED');
  assert.equal(f.writes,0);assert.deepEqual(f.caps,['FINANCE','FINANCE']);
});
test('Ordinary Player cannot call Event admin lifecycle or SeasonalReward commands directly',async()=>{
  const f=fixture(false),events=new EventEngineService(f.auth),rewards=new SeasonalRewardService(f.auth);
  for(const work of [()=>events.createCampaign('p',campaign() as any,randomUUID()),()=>events.publishCampaign('p',randomUUID(),randomUUID()),()=>events.activateCampaign('p',randomUUID(),randomUUID()),()=>events.endCampaign('p',randomUUID(),randomUUID()),()=>events.evaluateProgress('p',{} as any),()=>rewards.grantSeasonRewards('p',{seasonId:randomUUID()})])await assert.rejects(work,ForbiddenException);
  assert.equal(f.writes,0);
});

