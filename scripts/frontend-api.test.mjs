import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {buildFrontendApi} from './build-frontend-api.mjs';
import {createDocsServer,initScript} from './serve-api-docs.mjs';

test('CCR030 queries and reviewed CCR031 BR expose explicit policy-bound writes with legacy read-only fallback',async()=>{
 const {local}=await buildFrontendApi();const routes=Object.entries(local.paths).filter(([,p])=>p.get?.['x-source-contract']==='proposals/local-backoffice-queries.json');assert.equal(routes.length,9);
 for(const [path,p]of routes){assert.ok(p.get.security.length,path);assert.ok(p.get.responses['403'],path);}
 const br=local.paths['/tournaments/matches/{id}/br-placements'];assert.equal(br.post['x-source-contract'],'proposals/local-battle-royale-results.json');assert.ok(br.get.responses['200']);
 const schema=Object.values(local.components.schemas).find(s=>s.properties?.scoringReady?.const===false&&s.properties?.canSubmit?.const===false);assert.ok(schema);assert.ok(schema.properties.items.items.properties.kills.type.includes('null'));
});
test('Central bundle resolves refs, namespaces schemas/security, selects CCR016 and excludes gated operations',async()=>{
 const {local,catalog}=await buildFrontendApi();assert.equal(local['x-contract-profile'],'draft-local');
 for(const p of ['/auth/login','/users/me','/users/me/penalty-obligations','/admin/compliance/queue-terms','/health'])assert.ok(local.paths[p]);
 assert.equal(local.paths['/queues/{queueId}/teams']?.post,undefined);assert.ok(local.paths['/queues/{queueId}/teams']?.get);assert.equal(local.paths['/teams/{teamId}/join'],undefined);
 assert.equal(local.paths['/admin/compliance/queue-terms'].post['x-source-contract'],'proposals/local-reviewed-registration.yaml');
 assert.ok(catalog.operations.filter(o=>o.status==='excluded').length>=11);
 const ids=new Set();function walk(v){if(!v||typeof v!=='object')return;
  if(v.$ref){assert.ok(v.$ref.startsWith('#/components/'));let target=local;for(const key of v.$ref.slice(2).split('/'))target=target?.[key.replaceAll('~1','/').replaceAll('~0','~')];assert.notEqual(target,undefined,v.$ref);}
  Object.values(v).forEach(walk);
 }walk(local);
 for(const item of Object.values(local.paths))for(const [method,op]of Object.entries(item))if(['get','post','patch','put','delete'].includes(method)){assert.ok(!ids.has(op.operationId));ids.add(op.operationId);for(const s of op.security)for(const key of Object.keys(s))assert.ok(local.components.securitySchemes[key]);}
});
test('Unreviewed duplicate routes cannot silently overwrite a contract',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../docs/api/frontend-sources.json',import.meta.url),'utf8'));manifest.overrides={};await assert.rejects(buildFrontendApi(manifest),/Explicit source winner/);
});
test('Web dev ports are disjoint from API/docs and both apps declare the shared SDK',async()=>{
 for(const [app,port]of [['admin_web',4200],['operator_web',4100]]){
  const p=JSON.parse(await readFile(new URL('../apps/'+app+'/package.json',import.meta.url),'utf8'));
  assert.match(p.scripts.dev,new RegExp('--port '+port));assert.match(p.scripts.dev,/--hostname 127\.0\.0\.1/);assert.equal(p.dependencies['@tournament/api-contracts'],'0.1.0');
 }
});
test('Swagger is local assets/read-only/no external validator and has no arbitrary proxy or file traversal',async t=>{
 const server=createDocsServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));const base='http://127.0.0.1:'+server.address().port;
 const home=await fetch(base);assert.equal(home.status,200);assert.equal(home.headers.get('cache-control'),'no-store');assert.match(home.headers.get('content-security-policy'),/connect-src 'self'/);
 assert.ok(initScript.includes('supportedSubmitMethods:[]'));assert.ok(initScript.includes('persistAuthorization:false'));assert.ok(initScript.includes('validatorUrl:null'));
 for(const path of ['/swagger-ui.css','/swagger-ui-bundle.js','/openapi.local.json','/catalog.json'])assert.equal((await fetch(base+path)).status,200);
 assert.equal((await fetch(base+'/.env')).status,404);assert.equal((await fetch(base+'/api/v1/auth/login',{method:'POST'})).status,405);
 assert.equal((await fetch(base+'/proxy?url=http://example.com')).status,404);
});
