import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,access} from 'node:fs/promises';
import {captureLegacyContracts} from './capture-legacy-contracts.mjs';

test('Legacy metadata capture dry run parses 38 explicit DTO mappings without writing synthetic SQL shapes',async()=>{
 const oldUrl=process.env.MIGRATION_DATABASE_URL,oldOpt=process.env.CAPTURE_LEGACY_CONTRACTS,before=await readFile('docs/api/frontend-sources.json','utf8');
 process.env.MIGRATION_DATABASE_URL='postgresql://metadata-only@127.0.0.1/metadata_test';process.env.CAPTURE_LEGACY_CONTRACTS='1';
 try{
  // Synthetic column metadata exercises only mapping/parser mechanics, never a
  // real schema/HTTP/provider/finality certification and never a written artifact.
  const client={query:async(sql,params)=>{assert.ok(sql.includes('information_schema.columns'));return {rows:['id','tournament_instance_id','rating','comment','created_at'].map(column_name=>({column_name,data_type:'text',udt_name:'text',is_nullable:'NO'}))};}};
  const {spec,operations}=await captureLegacyContracts(client,{write:false});assert.equal(operations,38);
  const body=spec.paths['/admin/seasons'].post.requestBody.content['application/json'].schema;assert.deepEqual(body.required,['code','name','startsAt','endsAt']);
  const check=spec.paths['/tournaments/entries/{entryId}/check-in'].post.responses['200'].content['application/json'].schema.properties.data;assert.equal(check.properties.memberCheckedInAt.format,'date-time');
  assert.equal(spec.paths['/admin/tournaments/matches/{matchId}/resolve-dispute'].post.responses['200'],undefined);
  assert.equal(await readFile('docs/api/frontend-sources.json','utf8'),before);
 }finally{if(oldUrl===undefined)delete process.env.MIGRATION_DATABASE_URL;else process.env.MIGRATION_DATABASE_URL=oldUrl;if(oldOpt===undefined)delete process.env.CAPTURE_LEGACY_CONTRACTS;else process.env.CAPTURE_LEGACY_CONTRACTS=oldOpt;}
});

test('Captured legacy inventory stays out of SDK; database-derived field shapes never imply release authority',async()=>{
 const legacy=JSON.parse(await readFile('docs/api/proposals/local-legacy-quarantined.json','utf8')),manifest=JSON.parse(await readFile('docs/api/frontend-sources.json','utf8')),sdk=JSON.parse(await readFile('docs/api/generated/openapi.local.json','utf8'));
 let total=0;for(const [url,path]of Object.entries(legacy.paths))for(const [method,op]of Object.entries(path)){
  total++;assert.equal(op['x-review-required'],true);assert.match(manifest.excluded[method.toUpperCase()+' '+url],/QUARANTINED_SHAPE_ONLY/);
  const normalized=url.replace(/\{[^}]+\}/g,'{}');assert.ok(!Object.entries(sdk.paths).some(([p,value])=>p.replace(/\{[^}]+\}/g,'{}')===normalized&&value[method]),'Quarantined route entered SDK: '+method+' '+url);
  const response=op.responses['200']??op.responses['201'];if(response){const data=response.content['application/json'].schema.properties.data;assert.ok(data&&Object.keys(data).length,'No generic whole-response schema');}
 }assert.equal(total,38);
 for(const action of ['capture-revenue','finalize-settlement'])assert.equal(legacy.paths[`/admin/tournaments/instances/{instanceId}/${action}`].post.responses['200'],undefined);
 const fund=legacy.paths['/tournaments/instances/{instanceId}/settlement-summary'].get.responses['200'].content['application/json'].schema.properties.data.properties.fund;
 assert.equal(fund.properties.gross_captured_v.type,'string');
});

test('CCR042 review covers every quarantined operation once with actionable source/authority findings',async()=>{
 const review=JSON.parse(await readFile('docs/api/legacy-route-review.json','utf8')),spec=JSON.parse(await readFile('docs/api/proposals/local-legacy-quarantined.json','utf8'));
 const expected=Object.entries(spec.paths).flatMap(([path,item])=>Object.keys(item).map(method=>method.toUpperCase()+' '+path));
 assert.deepEqual(review.operations.map(r=>r.operation).sort(),expected.sort());assert.equal(new Set(review.operations.map(r=>r.operation)).size,38);
 for(const row of review.operations){await access(row.controller);assert.ok(row.authority.length>5&&row.findings.length>25);assert.equal(row.sdk_ready,false);assert.equal(row.disposition,'QUARANTINED');}
});
