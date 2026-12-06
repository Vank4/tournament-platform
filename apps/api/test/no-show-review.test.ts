import assert from 'node:assert/strict';
import test from 'node:test';
import {noShowReviewPolicy,playerFaultEvidenceReady,noShowFinancialPlan,fullRosterWalkoverCandidate} from '../src/modules/tournament/domain/no-show-review.js';
import {absenceReviewInput} from '../src/modules/tournament/infrastructure/absence-review-service.js';
const policy={policy_version:'test-v1',critical_channels:['IN_APP','PUSH'],review_mode:'ASSIGNED_OPERATOR_INDEPENDENT_STAFF'};
test('No-show policy cannot remove PUSH, independent review or original-policy requirement',()=>{
 assert.deepEqual(noShowReviewPolicy(policy),policy);
 for(const value of [{...policy,critical_channels:['IN_APP']},{...policy,critical_channels:['IN_APP,PUSH']},{...policy,critical_channels:['PUSH','IN_APP']},{...policy,review_mode:'AUTO'},{...policy,extra:true},null])assert.throws(()=>noShowReviewPolicy(value));
});
const proof={now:10000,closes:1000,graceEnds:9000,checkedIn:false,deliveries:[{channel:'IN_APP',status:'DELIVERED',at:1200},{channel:'PUSH',status:'DELIVERED',at:1300}],contacts:[{sequence:1,at:2000},{sequence:2,at:4000},{sequence:3,at:6000}],intervalSeconds:1};
test('Player fault evidence guard needs actual all-channel delivery and full spaced post-delivery contacts',()=>{
 assert.equal(playerFaultEvidenceReady(proof),true); // Synthetic domain facts only, NOT runtime push proof.
 for(const changed of [{...proof,checkedIn:true},{...proof,now:8999},{...proof,contacts:proof.contacts.slice(0,2)},{...proof,deliveries:proof.deliveries.slice(0,1)},{...proof,deliveries:[proof.deliveries[0]!,{channel:'PUSH',status:'FAILED',at:1300}]},{...proof,deliveries:[proof.deliveries[0]!,{channel:'PUSH',status:'DELIVERED',at:2500}]},{...proof,contacts:[proof.contacts[0]!,{sequence:2,at:2500},proof.contacts[2]!]},{...proof,contacts:[...proof.contacts.slice(0,2),{sequence:3,at:9000}]}])assert.equal(playerFaultEvidenceReady(changed),false);
});
test('No-show financial plan matches 5x10 V K=1 without surplus or operator/prize increase',()=>{
 assert.deepEqual(noShowFinancialPlan('10',5,1),{team_fee_v:'50',liability_per_responsible_v:'50',additional_per_responsible_v:'40',present_refunds_v:'40',forfeited_individual_v:'10',base_revenue_v:'50',penalty_surplus_v:'0',retained_after_full_collection_v:'50',operator_extra_v:'0',prize_extra_v:'0'});
});
test('No-show financial plan matches K=2, keeps exact base/surplus and never implies already-collected cash',()=>{
 const p=noShowFinancialPlan('10',5,2);assert.equal(p.present_refunds_v,'30');assert.equal(p.liability_per_responsible_v,'50');assert.equal(p.additional_per_responsible_v,'40');assert.equal(p.base_revenue_v,'50');assert.equal(p.penalty_surplus_v,'50');assert.equal(p.retained_after_full_collection_v,'100');assert.equal(p.forfeited_individual_v,'20');
 for(let n=1;n<=10;n++)for(let k=1;k<=n;k++){const v=noShowFinancialPlan('123',n,k);assert.equal(BigInt(v.base_revenue_v)+BigInt(v.penalty_surplus_v),BigInt(v.retained_after_full_collection_v));assert.equal(BigInt(v.additional_per_responsible_v)+123n,BigInt(v.liability_per_responsible_v));}
});
test('Financial planning rejects invalid amounts, unsupported count and overflow',()=>{
 for(const [fee,size,k] of [['-1',5,1],['01',5,1],['10',5,0],['10',5,6],['10',11,1],['9223372036854775807',5,2]] as const)assert.throws(()=>noShowFinancialPlan(fee,size,k));assert.equal(noShowFinancialPlan('0',5,2).retained_after_full_collection_v,'0');
});
test('Walkover planning needs confirmed Player fault, actual opponent attendance and never a played win',()=>{
 const m={checkedIn:false,classification:'PLAYER_FAULT' as const,confirmed:true};const good={format:'SINGLE_ELIMINATION',members:[m],opponentCheckedIn:[true]};assert.deepEqual(fullRosterWalkoverCandidate(good),{loser_outcome:'FORFEIT',winner_outcome:'WALKOVER',played_match:false,add_match_win:false,add_win_streak:false,responsible_count:1});
 assert.equal(fullRosterWalkoverCandidate({...good,format:'SWISS'}),null);assert.equal(fullRosterWalkoverCandidate({...good,opponentCheckedIn:[false]}),null);assert.equal(fullRosterWalkoverCandidate({...good,members:[{...m,checkedIn:true}]}),null);assert.equal(fullRosterWalkoverCandidate({...good,members:[{...m,confirmed:false}]}),null);
 for(const classification of ['EXCUSED','SYSTEM_FAULT','GAME_PROVIDER_FAULT','UNRESOLVED'] as const)assert.equal(fullRosterWalkoverCandidate({...good,members:[{...m,classification}]}),null);
});
test('Review input rejects proxy actor, amount, injected delivery, clock and unsafe rationale',()=>{
 const input={roster_member_id:'12345678-1234-4234-8234-123456789012',classification:'UNRESOLVED',rationale:'Private human review'};assert.equal(absenceReviewInput(input).classification,'UNRESOLVED');
 for(const extra of [{amount_v:'50'},{actor_id:input.roster_member_id},{push_delivered:true},{occurred_at:new Date().toISOString()},{rationale:'private\ntext'},{classification:'AUTO_NO_SHOW'}])assert.throws(()=>absenceReviewInput({...input,...extra}));
});
