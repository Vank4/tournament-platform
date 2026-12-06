import assert from 'node:assert/strict';
import test from 'node:test';
import {attendancePolicy,attendancePhase} from '../src/modules/tournament/domain/attendance-policy.js';
import {contactInput} from '../src/modules/tournament/infrastructure/attendance-service.js';
const p={policy_version:'test-v1',opens_at:'2026-10-24T08:00:00.000Z',closes_at:'2026-10-24T08:10:00.000Z',grace_seconds:180,required_contact_attempts:3 as const,contact_interval_seconds:30};
const schedule={final_lock_at:p.opens_at,starts_at:p.closes_at,player_busy_until:'2026-10-24T09:00:00.000Z'};
test('Attendance validates exact reviewed timings without defaults or policy override',()=>{
 assert.deepEqual(attendancePolicy(p,schedule),p);
 for(const changed of [{...p,extra:true},{...p,grace_seconds:59},{...p,required_contact_attempts:2},{...p,opens_at:p.closes_at},{...p,closes_at:'2026-10-24T08:10:00Z'},{...p,policy_version:'x\n'},{...p,contact_interval_seconds:0}])assert.throws(()=>attendancePolicy(changed,schedule));
 assert.throws(()=>attendancePolicy(p,{...schedule,final_lock_at:p.closes_at}));assert.throws(()=>attendancePolicy(p,{...schedule,player_busy_until:p.closes_at}));
});
test('Missing/grace expiry are attention only and checked-in supersedes missing, independent of Readiness',()=>{
 const open=Date.parse(p.opens_at),close=Date.parse(p.closes_at),end=close+180000;
 assert.equal(attendancePhase(p,open-1,false),'NOT_OPEN');assert.equal(attendancePhase(p,open,false),'AWAITING_CHECK_IN');assert.equal(attendancePhase(p,close,false),'MISSING');assert.equal(attendancePhase(p,end,false),'GRACE_EXPIRED');assert.equal(attendancePhase(p,end,true),'CHECKED_IN');
});
test('Contact input rejects actor/clock/penalty overrides, unknown enums and unsafe evidence',()=>{
 const input={roster_member_id:'12345678-1234-4234-8234-123456789012',expected_attempts:0,channel:'IN_APP',outcome:'NO_RESPONSE',evidence_note:'Private manual attestation'};
 assert.equal(contactInput(input).expected_attempts,0);
 for(const extra of [{user_id:input.roster_member_id},{occurred_at:p.opens_at},{amount_v:'1'},{grace_seconds:999},{evidence_note:'private\nline'},{expected_attempts:3},{outcome:'VERIFIED'}])assert.throws(()=>contactInput({...input,...extra}));
});
