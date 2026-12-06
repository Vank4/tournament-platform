import assert from 'node:assert/strict';
import test from 'node:test';
import {equalPrizeShares,validatePrizePositions,prizeForTiedRange,settlementAmount} from '../src/modules/wallet/domain/sandbox-settlement.js';
import {settlementPolicy} from '../src/modules/tournament/domain/settlement-policy.js';
import {financialHash} from '../src/modules/wallet/infrastructure/sandbox-settlement-store.js';
test('Prize share is exact bigint, deterministic by stable user order, and not captain-only',()=>{
 assert.deepEqual(equalPrizeShares('11',['b','a']),[{user_id:'a',amount_v:'6'},{user_id:'b',amount_v:'5'}]);
 assert.deepEqual(equalPrizeShares('1',['b','a']),[{user_id:'a',amount_v:'1'}]);assert.deepEqual(equalPrizeShares('0',['a']),[]);
 const shares=equalPrizeShares('9223372036854775807',['c','a','b']);assert.equal(shares.reduce((n,s)=>n+BigInt(s.amount_v),0n),9223372036854775807n);
 assert.throws(()=>equalPrizeShares('1',[]));assert.throws(()=>equalPrizeShares('1',['a','a']));
});
test('Fixed positions must conserve prize total, reject overlap/overflow and never invent a third-place winner',()=>{
 const p=[{position_from:1,position_to:1,amount_v:'11'},{position_from:2,position_to:2,amount_v:'5'}];validatePrizePositions(p,2,'16');assert.equal(prizeForTiedRange(p,1,1),'11');
 assert.equal(prizeForTiedRange([{position_from:3,position_to:4,amount_v:'2'}],3,4),'2');
 assert.throws(()=>prizeForTiedRange([{position_from:3,position_to:3,amount_v:'2'}],3,4));
 assert.throws(()=>validatePrizePositions([...p,p[0]!],2,'27'));assert.throws(()=>validatePrizePositions(p,2,'15'));
 for(const v of ['-1','1.5','01','9223372036854775808','1e3'])assert.throws(()=>settlementAmount(v));
});
test('Reviewed settlement material rejects arbitrary split policy and unknown fields',()=>{
 const p={policy_version:'v1',pricing_plan_id:'11111111-1111-4111-8111-111111111111',split:'EQUAL_USER_ID_ASC',prize_positions:[{position_from:1,position_to:1,amount_v:'10'}]};
 assert.equal(settlementPolicy(p,2,'10'),p);assert.throws(()=>settlementPolicy({...p,split:'CAPTAIN_ONLY'},2,'10'));assert.throws(()=>settlementPolicy({...p,approved:true},2,'10'));
});
test('Financial proof hashes canonical object order without float conversions',()=>{
 assert.equal(financialHash({b:'9223372036854775807',a:{d:2,c:1}}),financialHash({a:{c:1,d:2},b:'9223372036854775807'}));
 assert.notEqual(financialHash(['a','b']),financialHash(['b','a']));
});
