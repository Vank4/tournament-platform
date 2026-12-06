import assert from 'node:assert/strict';
import test from 'node:test';
import {fundedCompensation,type PostCompensationSource} from '../src/modules/wallet/domain/post-compensation-plan.js';
const source={refund_v:'30',refund_base_v:'20',refund_surplus_v:'10',platform_account:'platform',surplus_account:'surplus',user_account:'user'} as PostCompensationSource;
test('Post-execution refund requires funded platform base and retained surplus, not a receivable or another player debit',()=>{
 assert.equal(fundedCompensation(source,{platform:'19',surplus:'10'}).funded,false);
 assert.equal(fundedCompensation(source,{platform:'20',surplus:'9'}).funded,false);
 const p=fundedCompensation(source,{platform:'20',surplus:'10'});assert.equal(p.funded,true);assert.deepEqual(p.lines.map(x=>[x.accountId,x.direction,x.amountV]),[['platform','DEBIT','20'],['surplus','DEBIT','10'],['user','CREDIT','30']]);
 assert.throws(()=>fundedCompensation({...source,refund_v:'31'},{platform:'999',surplus:'999'}));
 assert.throws(()=>fundedCompensation({...source,user_account:'platform'},{platform:'999',surplus:'999'}));
});
