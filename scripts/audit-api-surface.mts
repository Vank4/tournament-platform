import 'reflect-metadata';
import {readFile,writeFile} from 'node:fs/promises';
import {RequestMethod} from '@nestjs/common';
import {MODULE_METADATA,PATH_METADATA,METHOD_METADATA} from '@nestjs/common/constants.js';
import {AppModule} from '../apps/api/src/app.module.js';
const base=new URL('../docs/api/generated/',import.meta.url);
const canonical=(path:string)=>path.replace(/:[^/]+|\{[^}]+\}/g,'{}').replace(/\/$/,'')||'/';
const catalog=JSON.parse(await readFile(new URL('catalog.json',base),'utf8'));
const declared=new Map(catalog.operations.map((o:any)=>[o.method+' '+canonical(o.path),o]));
const routes:any[]=[];
for(const controller of Reflect.getMetadata(MODULE_METADATA.CONTROLLERS,AppModule)){
 const prefix=Reflect.getMetadata(PATH_METADATA,controller)??'';
 for(const name of Object.getOwnPropertyNames(controller.prototype)){
  const fn=controller.prototype[name];if(typeof fn!=='function')continue;
  const method=Reflect.getMetadata(METHOD_METADATA,fn);if(method===undefined)continue;
  const path=('/'+[prefix,Reflect.getMetadata(PATH_METADATA,fn)??''].filter(Boolean).join('/')).replace(/\/{2,}/g,'/').replace(/\/$/,'')||'/';
  const verb=RequestMethod[method],doc:any=declared.get(verb+' '+canonical(path));
  routes.push({method:verb,path,controller:controller.name,status:doc?.status??'uncatalogued-not-certified',source:doc?.source??null});
 }
}
routes.sort((a,b)=>{const x=a.path+' '+a.method,y=b.path+' '+b.method;return x<y?-1:x>y?1:0;});
const actual=new Set(routes.map(r=>r.method+' '+canonical(r.path)));
const missing=catalog.operations.filter((o:any)=>o.status!=='excluded'&&!actual.has(o.method+' '+canonical(o.path)));
if(missing.length)throw new Error('Included contracts missing HTTP implementation: '+missing.map((o:any)=>o.method+' '+o.path).join(', '));
const report={note:'Static controller metadata only; catalogued/excluded/quarantined shapes are NOT proof of authorization, readiness or rollout. No providers instantiated, no database connection.',counts:{http_operations:routes.length,catalogued:routes.filter(r=>r.source).length,uncatalogued:routes.filter(r=>!r.source).length,excluded_http_operations:routes.filter(r=>r.status==='excluded').length,quarantined_legacy_http_operations:routes.filter(r=>r.source==='proposals/local-legacy-quarantined.json').length},routes};
const target=new URL('http-coverage.json',base),content=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--check')){if(await readFile(target,'utf8').catch(()=>null)!==content)throw new Error('HTTP coverage drift; run npm run api:generate');}
else await writeFile(target,content);
console.log('HTTP coverage: '+JSON.stringify(report.counts)+' (uncatalogued routes are not in SDK).');
