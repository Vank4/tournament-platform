import assert from 'node:assert/strict';
import test from 'node:test';
import {resultCorrectionImpact} from '../src/modules/wallet/domain/result-correction-impact.js';
test('Paid correction preserves historical awards; only positive deltas require new funding, never clawback',()=>{
 const before=[{user_id:'a',amount_v:'90'},{user_id:'b',amount_v:'10'}],after=[{user_id:'a',amount_v:'10'},{user_id:'b',amount_v:'90'}];
 const result=resultCorrectionImpact(before,after,'100',true);assert.equal(result.additional_funding_required_v,'80');assert.equal(result.unrecovered_reductions_v,'80');assert.equal(result.execution_allowed,false);assert.equal(result.recipients[0]!.reduction_v,'80');assert.equal(result.recipients[1]!.increase_v,'80');
 assert.equal(resultCorrectionImpact(before,after,'100',false).additional_funding_required_v,'0');
 assert.equal(resultCorrectionImpact(before,before,'100',true).additional_funding_required_v,'0');assert.equal(resultCorrectionImpact(before,before,'100',true).execution_allowed,false);
});
test('Prize impact validates conservation, duplicates and int64 without Number precision loss',()=>{
 const max='9223372036854775807';assert.equal(resultCorrectionImpact([{user_id:'a',amount_v:max}],[{user_id:'b',amount_v:max}],max,true).additional_funding_required_v,max);
 for(const rows of [[{user_id:'a',amount_v:'1'},{user_id:'a',amount_v:'1'}],[{user_id:'a',amount_v:'-1'}],[{user_id:'a',amount_v:'1.5'}],[{user_id:'a',amount_v:'9223372036854775808'}]])assert.throws(()=>resultCorrectionImpact(rows,[],'2',true));
 assert.throws(()=>resultCorrectionImpact([{user_id:'a',amount_v:'1'}],[{user_id:'b',amount_v:'2'}],'1',true));
});
