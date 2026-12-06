import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {WalkoverNoticePort} from '../src/modules/notification/application/walkover-notice-port.js';
import {ExceptionReviewPort} from '../src/modules/moderation/application/exception-review-port.js';
import {PenaltyObligationPort} from '../src/modules/wallet/application/penalty-obligation-port.js';
import {ExceptionPgLedger} from '../src/modules/wallet/infrastructure/exception-pg-ledger.js';
import {PostgresExceptionExecutionUnit} from '../src/modules/wallet/infrastructure/postgres-exception-execution-unit.js';
import {PostgresCompensationUnit} from '../src/modules/wallet/infrastructure/postgres-compensation-unit.js';
import {hashToken} from '../src/modules/identity/infrastructure/local-auth-service.js';

test('Notification owner requires complete exact original roster delivery proof; missing/before-decision evidence fails',async()=>{
 const port=new WalkoverNoticePort(),users=[randomUUID(),randomUUID()].sort(),decision=new Date('2026-10-25T00:00:00Z');let row:any={id:randomUUID(),delivered_at:new Date('2026-10-25T01:00:00Z'),covered_users:users,evidence_hash:'a'.repeat(64)};
 const tx:any={query:async(sql:string)=>{assert.ok(sql.startsWith('SELECT '));return {rows:row?[row]:[]};}};
 assert.equal((await port.deliveredWithin(tx,randomUUID(),users,decision)).id,row.id);
 for(const patch of [{covered_users:[users[0]]},{covered_users:[...users,users[0]]},{covered_users:[...users].reverse()},{delivered_at:new Date('2026-10-24T00:00:00Z')},{evidence_hash:'bad'}]){const before=row;row={...row,...patch};await assert.rejects(port.deliveredWithin(tx,randomUUID(),users,decision),{code:'EXCEPTION_NOTICE_REQUIRED'});row=before;}
 row=null;await assert.rejects(port.deliveredWithin(tx,randomUUID(),users,decision),{code:'EXCEPTION_NOTICE_REQUIRED'});
});
test('Moderation owner rejects absent, revoked, wrong-notice or premature clearance without creating review evidence',async()=>{
 const port=new ExceptionReviewPort(),notice=randomUUID(),closes=new Date('2026-10-26T01:00:00Z'),now=new Date('2026-10-27T00:00:00Z');let row:any={id:randomUUID(),notice_id:notice,revision:'r1',evidence_hash:'a'.repeat(64),reviewed_at:closes,revoked:false};
 const tx:any={query:async(sql:string)=>{assert.ok(sql.startsWith('SELECT '));return {rows:sql.includes('FROM moderation.exception_case')?[]:sql.startsWith('SELECT clock_timestamp')?[{now}]:row?[row]:[],rowCount:0};}};
 assert.equal((await port.clearanceWithin(tx,randomUUID(),notice,closes,randomUUID())).revision,'r1');
 for(const patch of [{revoked:true},{notice_id:randomUUID()},{reviewed_at:new Date(closes.getTime()-1)},{reviewed_at:new Date(now.getTime()+1)},{revision:''}]){const before=row;row={...row,...patch};await assert.rejects(port.clearanceWithin(tx,randomUUID(),notice,closes,randomUUID()),{code:'EXCEPTION_APPEAL_REQUIRED'});row=before;}
 row=null;await assert.rejects(port.clearanceWithin(tx,randomUUID(),notice,closes,randomUUID()),{code:'EXCEPTION_APPEAL_REQUIRED'});await assert.rejects(port.waiverWithin(tx,randomUUID(),randomUUID()),{code:'EXCEPTION_APPEAL_REQUIRED'});
});
test('Effective obligation totals preserve original principal/paid, separate unpaid write-off and paid refund',()=>{
 const port=new PenaltyObligationPort(),base={principal_v:'30',paid_v:'25',remaining_v:'0',waived_v:'5',refunded_v:'25'} as any;assert.doesNotThrow(()=>port.assertTotals(base));
 for(const patch of [{remaining_v:'5'},{waived_v:'6'},{refunded_v:'26'},{paid_v:'-1'},{refunded_v:'-1'}])assert.throws(()=>port.assertTotals({...base,...patch}),{code:'PARTICIPATION_RESTRICTION_SOURCE_REQUIRED'});
 assert.doesNotThrow(()=>port.assertTotals({principal_v:'30',paid_v:'0',remaining_v:'0',waived_v:'30',refunded_v:'0'} as any));
});
test('Concrete ledger reader validates canonical journal hash and contiguous line order',async()=>{
 const ledger=new ExceptionPgLedger(),lines=[{accountId:randomUUID(),bucket:'AVAILABLE',direction:'DEBIT',amountV:'7'},{accountId:randomUUID(),bucket:'AVAILABLE',direction:'CREDIT',amountV:'7'}],purpose='TOURNAMENT_SETTLEMENT';let header:any={id:randomUUID(),purpose,request_hash:hashToken(JSON.stringify({purpose,lines}))};let rows=lines.map((l,i)=>({...l,line_no:i+1}));
 const tx:any={query:async(sql:string)=>({rows:sql.includes('FROM wallet.ledger_transaction')?header?[header]:[]:rows})};assert.equal((await ledger.journal(tx,'TEST')).id,header.id);
 header.request_hash='a'.repeat(64);await assert.rejects(ledger.journal(tx,'TEST'),{code:'NO_SHOW_FINANCE_MISMATCH'});header.request_hash=hashToken(JSON.stringify({purpose,lines}));rows[1]!.line_no=3;await assert.rejects(ledger.journal(tx,'TEST'),{code:'NO_SHOW_FINANCE_MISMATCH'});header=null;await assert.rejects(ledger.journal(tx,'TEST'),{code:'NO_SHOW_FINANCE_MISMATCH'});
});
test('Concrete execution unit denies participant/wrong scope before SQL and requires every original hold transition',async()=>{
 const instance=randomUUID(),actor=randomUUID(),key=randomUUID();let queries=0;
 const tx:any={query:async()=>{queries++;return {rows:[],rowCount:0};}},context:any={tx,instance,actor,key,users:[actor]},ports:any={};let unit=new PostgresExceptionExecutionUnit(context,ports);
 await assert.rejects(unit.authorizeAndLock(instance,key),{code:'NO_SHOW_FINANCE_MISMATCH'});assert.equal(queries,0);
 await assert.rejects(unit.captureHold(randomUUID(),randomUUID()),{code:'NO_SHOW_FINANCE_MISMATCH'});assert.equal(queries,1);
});
test('Concrete compensation unit requires all staff capabilities and refuses implicit financial reopening',async()=>{
 const instance=randomUUID(),actor=randomUUID(),key=randomUUID(),obligation=randomUUID(),caps:string[]=[];
 const tx:any={query:async(sql:string)=>({rows:[],rowCount:sql.startsWith('SELECT 1 FROM wallet.exception_execution')?1:0})},context:any={tx,instance,actor,key,obligation,session:randomUUID(),users:[]},auth:any={requireStaffWithin:async(_tx:unknown,_a:string,_s:string,cap:string)=>{caps.push(cap);}};
 const unit=new PostgresCompensationUnit(context,auth,{} as any,{} as any);await assert.rejects(unit.authorizeAndLock(obligation,key),{code:'EXCEPTION_REOPEN_REQUIRED'});assert.deepEqual(caps,['FINANCE','MODERATION','TOURNAMENT_OPERATIONS']);
});
test('Concrete execution authority retains stable collected cash facts while transfer proof metadata changes',async()=>{
 const instance=randomUUID(),user=randomUUID(),sourceHash='a'.repeat(64),sealed={source:{instance_id:instance,pricing:{operator_v:'0'},entries:[{members:[{user_id:user}]}]},outcome_id:randomUUID(),source_hash:sourceHash,finality_id:randomUUID(),finality_hash:'b'.repeat(64),revision:'1',final:{}};
 let transferred=false;const tx:any={query:async()=>({rows:[{id:randomUUID(),plan_hash:'c'.repeat(64),source_hash:sourceHash}]})};
 const ports:any={finality:{within:async()=>sealed},operations:{completedWithin:async()=>null,identitiesWithin:async()=>[]},funds:{checkWithin:async()=>({status:'COLLECTED',base_collected_v:'20',penalty_surplus_collected_v:'0',outstanding_v:'0',base_transferred_v:transferred?'20':'0',proof_hash:transferred?'changed':'original'})}};
 const unit=new PostgresExceptionExecutionUnit({tx,instance,users:[user]} as any,ports),before=await unit.authority(instance);transferred=true;const after=await unit.authority(instance);
 assert.deepEqual(before,after);assert.deepEqual(Object.keys(after.collection).sort(),['base_collected_v','outstanding_v','penalty_surplus_collected_v','waived_v']);
});
test('Concrete compensation commit uses a positive numeric outbox version and remembers its key inside the transaction',async()=>{
 let inserted=0,remembered=0;const events:any[]=[],instance=randomUUID(),obligation=randomUUID(),decision=randomUUID(),receipt:any={obligation_id:obligation,decision_id:decision,plan_hash:'a'.repeat(64),refund_v:'0',write_off_v:'10',journal_id:null},plan:any={obligation_id:obligation,decision_id:decision,user_id:randomUUID(),write_off_v:'10',refund_v:'0',refund_base_v:'0',refund_surplus_v:'0'};
 const tx:any={query:async(sql:string)=>{assert.ok(sql.startsWith('INSERT INTO wallet.obligation_compensation'));inserted++;}},store:any={appendAudit:async()=>{},appendOutbox:async(_t:unknown,event:unknown)=>{events.push(event);},executeOnceWithin:async(_t:unknown,scope:any,work:any)=>{assert.equal(scope.key,'test-key-123');remembered++;return work();}};
 const funds:any={loadWithin:async()=>({outcome_id:randomUUID(),source_hash:'b'.repeat(64)}),checkWithin:async()=>({status:'ADJUSTED'})},context:any={tx,store,instance,obligation,actor:randomUUID(),key:'test-key-123',correlation:randomUUID()},unit=new PostgresCompensationUnit(context,{} as any,{} as any,funds);
 await unit.commit(receipt,{obligation:{payments:[{},{}]}} as any,plan);assert.equal(inserted,1);assert.equal(remembered,1);assert.equal(events[0].aggregateVersion,'3');assert.match(events[0].aggregateVersion,/^[1-9][0-9]*$/);assert.deepEqual(events[0].payload,{obligation_id:obligation,decision_id:decision});
});
