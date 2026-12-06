import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readinessPolicy,readinessState,latestDueReminder} from '../src/modules/tournament/domain/readiness-policy.js';
import {readinessInput} from '../src/modules/tournament/infrastructure/readiness-service.js';
test('Readiness policy is explicit, versioned, bounded, unique and descending with no fallback',()=>{
 assert.deepEqual(readinessPolicy({policy_version:'v1',reminder_minutes_before_start:[]}).reminder_minutes_before_start,[]);
 for(const v of [undefined,{}, {policy_version:'v1',reminder_minutes_before_start:[0]},{policy_version:'v1',reminder_minutes_before_start:[60,120]},{policy_version:'v1',reminder_minutes_before_start:[60,60]},{policy_version:'v1',reminder_minutes_before_start:[1.5]},{policy_version:'v1',reminder_minutes_before_start:[],approved:true}])assert.throws(()=>readinessPolicy(v));
});
test('Readiness absence is NO_RESPONSE only at deadline and never attendance/no-show',()=>{
 assert.equal(readinessState(undefined,9,10),'PENDING');assert.equal(readinessState(undefined,10,10),'NO_RESPONSE');assert.equal(readinessState({state:'ISSUE_REPORTED'},11,10),'ISSUE_REPORTED');assert.equal(readinessState({state:'READY_CONFIRMED'},11,10),'READY_CONFIRMED');
 const p={policy_version:'v1',reminder_minutes_before_start:[120,60]};assert.equal(latestDueReminder(p,0,180*60000,70*60000),120);assert.equal(latestDueReminder(p,0,180*60000,130*60000),60);assert.equal(latestDueReminder(p,0,180*60000,180*60000),undefined);assert.equal(latestDueReminder(p,121*60000,180*60000,130*60000),undefined);
});
test('Member readiness DTO rejects proxy actor/time, unknown states, missing reason and note on READY',()=>{
 assert.equal(readinessInput({state:'READY_CONFIRMED',expected_revision:0}).note,null);
 for(const b of [{state:'NO_SHOW',expected_revision:0},{state:'ISSUE_REPORTED',expected_revision:0},{state:'READY_CONFIRMED',expected_revision:-1},{state:'READY_CONFIRMED',expected_revision:0,user_id:'other'},{state:'READY_CONFIRMED',expected_revision:0,note:'x'},{state:'ISSUE_REPORTED',expected_revision:0,issue_reason:'other',note:'x'.repeat(513)}])assert.throws(()=>readinessInput(b));
});
