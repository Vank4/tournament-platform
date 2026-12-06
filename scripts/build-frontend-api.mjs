import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,relative,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import YAML from 'yaml';
import {openapiTS,astToString} from '../tools/api-tooling/index.mjs';

export const apiRoot=fileURLToPath(new URL('../docs/api/',import.meta.url));
const methods=['get','post','put','patch','delete','options','head','trace'];
const namespace=file=>relative(apiRoot,file).replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9]/g,'_');
const pointer=s=>s.replaceAll('~1','/').replaceAll('~0','~');
function inside(file){const path=relative(apiRoot,file);if(path.startsWith('..'+sep)||path==='..'||pathToFileURL(file).protocol!=='file:')throw new Error('Contract reference outside docs/api');return file;}
export async function buildFrontendApi(manifest){
 manifest??=JSON.parse(await readFile(resolve(apiRoot,'frontend-sources.json'),'utf8'));
 const documents=new Map();
 async function load(file){file=inside(resolve(file));if(documents.has(file))return;const doc=YAML.parse(await readFile(file,'utf8'));documents.set(file,doc);
  const refs=[];function walk(v){if(!v||typeof v!=='object')return;if(typeof v.$ref==='string')refs.push(v.$ref);Object.values(v).forEach(walk);}walk(doc);
  for(const ref of refs){if(/^[a-z]+:/i.test(ref))throw new Error('Remote contract refs are forbidden');const [target]=ref.split('#');if(target)await load(resolve(dirname(file),target));}
 }
 for(const name of manifest.sources)await load(resolve(apiRoot,name));
 function clone(value,file){
  if(Array.isArray(value))return value.map(v=>clone(v,file));if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).map(([key,v])=>{
   if(key==='$ref'){
    const [target='',fragment='']=v.split('#'),targetFile=target?resolve(dirname(file),target):file,parts=fragment.split('/');
    if(parts[1]!=='components'||!parts[2]||!parts[3])throw new Error('Only component references may be bundled');
    let found=documents.get(targetFile);for(const p of parts.slice(1))found=found?.[pointer(p)];if(found===undefined)throw new Error(`Unresolved contract ref in ${relative(apiRoot,file)}`);
    parts[3]=namespace(targetFile)+'__'+parts[3];return [key,'#'+parts.join('/')];
   }
   if(key==='security')return [key,v.map(item=>Object.fromEntries(Object.entries(item).map(([scheme,scopes])=>[namespace(file)+'__'+scheme,scopes])))];
   return [key,clone(v,file)];
  }));
 }
 const local={openapi:'3.1.0',info:{title:'Tournament Platform — Frontend LOCAL integration',version:manifest.version,description:'GENERATED from approved bootstrap + selected draft-local CCR contracts. Not production approval. Blocked/contract-only operations are excluded; see catalog.json. No fixtures, secrets or mock authorization included.',license:{name:'Proprietary'}},servers:[{url:'http://127.0.0.1:3000/api/v1',description:'Loopback local API, not this documentation server'}],tags:[],paths:{},components:{},'x-contract-profile':'draft-local'};
 for(const [file,doc]of documents)for(const [category,items]of Object.entries(doc.components??{}))for(const [name,item]of Object.entries(items)){
  local.components[category]??={};local.components[category][namespace(file)+'__'+name]=clone(item,file);
 }
 const candidates=new Map(),catalog=[];
 for(const source of manifest.sources){const file=resolve(apiRoot,source),doc=documents.get(file),tag=doc.info.title;local.tags.push({name:tag,description:source});
  for(const [path,item]of Object.entries(doc.paths??{}))for(const method of methods)if(item[method]){
   const key=method.toUpperCase()+' '+path,list=candidates.get(key)??[];list.push({source,file,path,item,method,tag,doc});candidates.set(key,list);
  }
 }
 const seenIds=new Set();
 for(const [key,list]of candidates){
  let winner=list[0];if(list.length>1){winner=list.find(v=>v.source===manifest.overrides[key]);if(!winner)throw new Error(`Explicit source winner required for ${key}`);}
  const {source,file,path,item,method,tag,doc}=winner,excluded=manifest.excluded[key];
  catalog.push({method:method.toUpperCase(),path,source,status:excluded?'excluded':source==='openapi.yaml'?'approved-bootstrap':'local-experimental',reason:excluded??manifest.notes[source]??'Requires current backend prerequisites; not production rollout.',supersedes:list.filter(v=>v!==winner).map(v=>v.source)});
  if(excluded)continue;
  const op=clone(item[method],file),id=namespace(file)+'__'+(op.operationId??method+'_'+path.replace(/[^a-zA-Z0-9]/g,'_'));
  if(seenIds.has(id))throw new Error('Duplicate generated operationId');seenIds.add(id);
  op.operationId=id;op.tags=[tag];op.security=clone({security:item[method].security??doc.security??[]},file).security;op['x-source-contract']=source;op['x-integration-status']=catalog.at(-1).status;
  local.paths[path]??={};for(const field of ['parameters','description','summary'])if(item[field])local.paths[path][field]=clone(item[field],file);local.paths[path][method]=op;
 }
 for(const key of Object.keys(manifest.excluded))if(!candidates.has(key))throw new Error(`Stale excluded operation: ${key}`);
 // Keep only components reachable from selected HTTP operations (including security).
 // Excluded/old proposals must not leave unused DTOs masquerading as integration types.
 const reachable=new Set(),queue=[];
 function retain(category,name){const key=category+'/'+name;if(!reachable.has(key)){reachable.add(key);queue.push([category,name]);}}
 function references(value){if(!value||typeof value!=='object')return;
  if(typeof value.$ref==='string'){const parts=value.$ref.split('/');retain(parts[2],pointer(parts[3]));}
  if(Array.isArray(value.security))for(const requirement of value.security)for(const name of Object.keys(requirement))retain('securitySchemes',name);
  Object.values(value).forEach(references);
 }
 references(local.paths);for(let i=0;i<queue.length;i++){const [category,name]=queue[i];references(local.components[category]?.[name]);}
 for(const [category,items]of Object.entries(local.components)){for(const name of Object.keys(items))if(!reachable.has(category+'/'+name))delete items[name];if(!Object.keys(items).length)delete local.components[category];}
 return {local,catalog:{profile:manifest.version,authority:'Derived integration inventory; never approval or eligibility authority',operations:catalog}};
}
export async function artifacts(){const {local,catalog}=await buildFrontendApi();return new Map([
 ['docs/api/generated/openapi.local.json',JSON.stringify(local,null,2)+'\n'],
 ['docs/api/generated/catalog.json',JSON.stringify(catalog,null,2)+'\n'],
 ['packages/api-contracts/src/generated/local.ts','// AUTO-GENERATED by npm run api:generate. Do not edit. Draft-local, not production approval.\n'+astToString(await openapiTS(local))],
 ]);}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const root=resolve(apiRoot,'../..'),check=process.argv.includes('--check');
 for(const [path,content]of await artifacts()){
  const target=resolve(root,path);if(check){if(await readFile(target,'utf8').catch(()=>null)!==content)throw new Error(`Generated API drift: ${path}; run npm run api:generate`);}else{await mkdir(dirname(target),{recursive:true});await writeFile(target,content);}
 }
 console.log(check?'Frontend API artifacts are current.':'Generated frontend local OpenAPI, catalog and TypeScript types.');
}
