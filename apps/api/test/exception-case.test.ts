import test from 'node:test';
import assert from 'node:assert/strict';
import {actionForKind,caseCapabilities,caseRevision,privateStatement} from '../src/modules/moderation/domain/exception-case.js';
test('Case action scope never turns an appeal into arbitrary clearance or money authority',()=>{
 assert.equal(actionForKind('APPEAL','UPHOLD'),true);assert.equal(actionForKind('APPEAL','ISSUE_CLEARANCE'),false);assert.equal(actionForKind('REOPEN','WAIVE_ADDITIONAL_OBLIGATION'),true);assert.equal(actionForKind('REOPEN','ISSUE_CLEARANCE'),false);assert.equal(actionForKind('REVOCATION','REVOKE_WAIVER','WAIVER'),true);assert.equal(actionForKind('REVOCATION','REVOKE_CLEARANCE','WAIVER'),false);
 assert.deepEqual(caseCapabilities('WAIVE_ADDITIONAL_OBLIGATION'),['MODERATION','FINANCE']);assert.deepEqual(caseCapabilities('ISSUE_CLEARANCE'),['MODERATION','TOURNAMENT_OPERATIONS']);
});
test('Private evidence is bounded NFC text; revisions cannot contain coercions or numeric precision loss',()=>{
 assert.equal(privateStatement('Mô tả\nbằng chứng'),'Mô tả\nbằng chứng');for(const v of ['',{},'a'.repeat(4097),'bad\u0000text'])assert.throws(()=>privateStatement(v));
 assert.equal(caseRevision('9223372036854775807'),'9223372036854775807');for(const v of [1,'0','01','1.0','9223372036854775808'])assert.throws(()=>caseRevision(v));
});
