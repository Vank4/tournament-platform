import assert from 'node:assert/strict';
import test from 'node:test';
import {queryPage,noQuery} from '../src/shared/validation/query-page.js';
test('Backoffice pagination rejects unknown, duplicate, coercible and unbounded inputs',()=>{
 assert.deepEqual(queryPage({}),{page:1,limit:20,offset:0,filter:null});
 assert.deepEqual(queryPage({page:'3',limit:'100',status:'ALL'},'status'),{page:3,limit:100,offset:200,filter:'ALL'});
 for(const query of [{page:'0'},{limit:'101'},{page:'100001'},{page:'1e2'},{page:'01'},{limit:['1','2']},{user_id:'forged'},{status:['ALL']},{status:''}])assert.throws(()=>queryPage(query,'status'));
 assert.throws(()=>noQuery({page:'1'}));assert.equal(noQuery({}),undefined);
});
