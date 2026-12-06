import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {sanctionParticipationDecision,type ActiveSanction} from '../src/modules/moderation/domain/participation-scope.js';
import {participationScopeInput} from '../src/modules/moderation/infrastructure/participation-scope-input.js';
import {penaltyPayment} from '../src/modules/wallet/domain/penalty-payment.js';
import {restrictionQuery,obligationCursor} from '../src/modules/wallet/presentation/participation-restrictions.controller.js';
import {RegistrationRestrictionPort} from '../src/modules/moderation/application/registration-restriction-port.js';
const game=randomUUID(),instance=randomUUID();
const sanction=(type:string,scope:string|null=null):ActiveSanction=>({id:randomUUID(),sanction_type:type,participation_scope:scope,participation_game_id:game,participation_instance_id:instance,appeal_deadline:new Date()});
test('Participation scopes preserve legacy global suspension but never guess legacy feature meaning',()=>{
 assert.equal(sanctionParticipationDecision(sanction('TOURNAMENT_SUSPENSION'),{}),'BLOCK');
 assert.equal(sanctionParticipationDecision(sanction('FEATURE_RESTRICTION'),{}),'UNKNOWN');
 for(const t of ['ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN'])assert.equal(sanctionParticipationDecision(sanction(t),{}),'BLOCK');
 for(const t of ['WARNING','OPERATOR_SUSPENSION'])assert.equal(sanctionParticipationDecision(sanction(t),{}),'ALLOW');
 assert.equal(sanctionParticipationDecision(sanction('FEATURE_RESTRICTION','NON_PARTICIPATION'),{}),'ALLOW');
});
test('Game and instance sanctions require exact context, not a platform-wide ban',()=>{
 for(const [scope,key,value] of [['GAME','game_id',game],['TOURNAMENT','instance_id',instance]] as const){
  const s=sanction('TOURNAMENT_SUSPENSION',scope);assert.equal(sanctionParticipationDecision(s,{}),'UNKNOWN');
  assert.equal(sanctionParticipationDecision(s,{[key]:value}),'BLOCK');assert.equal(sanctionParticipationDecision(s,{[key]:randomUUID()}),'ALLOW');
 }
});
test('Scope authoring rejects unknown fields, mismatched/missing IDs and weakened account bans',()=>{
 assert.deepEqual(participationScopeInput({kind:'GAME',gameId:game.toUpperCase()},'FEATURE_RESTRICTION'),{kind:'GAME',gameId:game});
 for(const s of [null,{},[],{kind:'GAME'},{kind:'GAME',gameId:game,tournamentInstanceId:instance},{kind:'PLATFORM',gameId:game},{kind:'NON_PARTICIPATION',approved:true},{kind:'TOURNAMENT',tournamentInstanceId:'bad'}])assert.throws(()=>participationScopeInput(s,'FEATURE_RESTRICTION'));
 for(const t of ['ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN','WARNING','OPERATOR_SUSPENSION'])assert.throws(()=>participationScopeInput({kind:'NON_PARTICIPATION'},t));
});
test('Penalty payment is exact, base-first, partial and bounded by AVAILABLE rather than HELD',()=>{
 assert.deepEqual(penaltyPayment('3','10','4'),{amount_v:'3',base_v:'3',penalty_surplus_v:'0',remaining_v:'7'});
 assert.deepEqual(penaltyPayment('100','7','1'),{amount_v:'7',base_v:'1',penalty_surplus_v:'6',remaining_v:'0'});
 assert.equal(penaltyPayment('0','7','1').amount_v,'0');assert.equal(penaltyPayment('9','0','0').amount_v,'0');
 assert.equal(penaltyPayment('9223372036854775807','9223372036854775807','9223372036854775806').penalty_surplus_v,'1');
 for(const value of ['-1','1.1','01','1e3','9223372036854775808'])assert.throws(()=>penaltyPayment(value,'2','1'));
 assert.throws(()=>penaltyPayment('1','2','3'));
});
test('Personal query parsers cannot accept user, client eligibility, clock, malformed/array cursor',()=>{
 assert.equal(obligationCursor({cursor:instance}),instance);assert.deepEqual(restrictionQuery({game_id:game}),{game_id:game,instance_id:undefined});
 for(const q of [{user_id:game},{cursor:[instance]},{cursor:'bad'},[]])assert.throws(()=>obligationCursor(q));
 for(const q of [{user_id:game},{eligible:true},{registered_at:new Date().toISOString()},{game_id:[game]}])assert.throws(()=>restrictionQuery(q));
});
test('Bounded status remains conservatively restricted without preventing debt repayment; finance ignores debt alone',async()=>{
 const rows=Array.from({length:501},()=>sanction('FEATURE_RESTRICTION','NON_PARTICIPATION'));
 const tx={query:async()=>({rows})} as any,port=new RegistrationRestrictionPort({hasOutstandingWithin:async()=>false} as any);
 const status=await port.statusWithin(tx,randomUUID());assert.equal(status.unknown_scope,true);assert.equal(status.restricted,true);assert.ok(status.sanctions.length<=500);
 await assert.rejects(port.assertWithin(tx,randomUUID(),{}),{code:'PARTICIPATION_RESTRICTION_SOURCE_REQUIRED'});
 const debtOnly=new RegistrationRestrictionPort({hasOutstandingWithin:async()=>true} as any);await debtOnly.assertFinancialReviewWithin({query:async()=>({rows:[]})} as any,randomUUID());
});
