import createClient from 'openapi-fetch';
import type {paths} from './generated/local.js';
export type {paths,components,operations} from './generated/local.js';

export interface LocalClientOptions {
 baseUrl?:string;
 /** Access token only, WITHOUT Bearer prefix. Keep credentials out of logs/storage. */
 getAccessToken?:()=>string|undefined|Promise<string|undefined>;
 fetch?:typeof globalThis.fetch;
}
/** Explicit local profile; no refresh/retry/eligibility synthesis or persistent token store. */
export function createTournamentClient(options:LocalClientOptions={}){
 const base=new URL(options.baseUrl??'http://127.0.0.1:3000/api/v1');
 if(base.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||base.username||base.password||base.search||base.hash||!/^\/api\/v1\/?$/.test(base.pathname))throw new Error('Local SDK requires a loopback /api/v1 base URL');
 const client=createClient<paths>({baseUrl:base.toString().replace(/\/$/,''),fetch:options.fetch,credentials:'omit',cache:'no-store',redirect:'error'});
 client.use({async onRequest({request}){
  const target=new URL(request.url);if(target.origin!==base.origin||!target.pathname.startsWith('/api/v1/'))throw new Error('Local SDK request cannot override its configured API origin/prefix');
  const safe=new Request(request,{credentials:'omit',cache:'no-store',redirect:'error'});
  const token=await options.getAccessToken?.();if(token)safe.headers.set('Authorization','Bearer '+token);return safe;
 }});
 return client;
}
