import assert from 'node:assert/strict';
import test from 'node:test';
import {battleRoyalePolicy,scoreBattleRoyale,type BrPolicy} from '../src/modules/tournament/domain/battle-royale-policy.js';
const policy:BrPolicy={policy_version:'test-only-not-a-preset',entry_count:3,scoring:'POINTS',rank_points:[12,6,0],kill_points:2,max_kills:100,penalty_rules:[{code:'TEST_REVIEWED_DEDUCTION',points:4,max_count:2}],tie_break:['TOTAL_POINTS_DESC','KILLS_DESC','PLACEMENT_ASC'],dispute_seconds:60,review_required:true};
const rows=[{entry_id:'a',placement:1,kills:0,penalties:[]},{entry_id:'b',placement:2,kills:3,penalties:[]},{entry_id:'c',placement:3,kills:1,penalties:[{code:'TEST_REVIEWED_DEDUCTION',count:2}]}];
test('BR computes only original policy points, deterministic ties and legitimate negative points without money',()=>{
 const scored=scoreBattleRoyale(policy,['a','b','c'],rows);assert.deepEqual(scored.map(r=>r.entry_id),['b','a','c']);assert.deepEqual(scored.map(r=>r.rank),[1,2,3]);assert.equal(scored[2]!.totalPoints,-6);assert.equal(scored[0]!.totalPoints,12);
 assert.deepEqual(scoreBattleRoyale(policy,['a','b','c'],[...rows].reverse()),scored);
});
test('BR rejects partial, duplicate, proxy amount, fabricated coefficients and unknown deduction inputs',()=>{
 for(const input of [rows.slice(0,2),[rows[0],rows[0],rows[2]],[rows[0],{...rows[1],placement:1},rows[2]],[{...rows[0],totalPoints:999},...rows.slice(1)],[{...rows[0],kills:101},...rows.slice(1)],[{...rows[0],penalties:[{code:'UNKNOWN',count:1}]},...rows.slice(1)]])assert.throws(()=>scoreBattleRoyale(policy,['a','b','c'],input));
 for(const p of [{...policy,review_required:false},{...policy,tie_break:['TOTAL_POINTS_DESC']},{...policy,rank_points:[1]},{...policy,kill_points:-1},{...policy,dispute_seconds:0},{...policy,penalty_rules:[{code:'X',points:100001,max_count:100}]}])assert.throws(()=>battleRoyalePolicy(p));
});
test('Placement-only BR requires explicit zero settings and never derives kills or a bracket winner',()=>{
 const p=battleRoyalePolicy({...policy,scoring:'PLACEMENT_ONLY',rank_points:[0,0,0],kill_points:0,max_kills:0,penalty_rules:[],tie_break:['PLACEMENT_ASC']});
 assert.deepEqual(scoreBattleRoyale(p,['a','b','c'],rows.map(r=>({...r,kills:0,penalties:[]}))).map(r=>r.entry_id),['a','b','c']);
 assert.throws(()=>battleRoyalePolicy({...p,kill_points:1}));
});
