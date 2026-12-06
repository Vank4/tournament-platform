import {BadRequestException} from '@nestjs/common';
import type {Transaction} from '../../infrastructure/persistence/foundation-store.js';
export type QueryPage={page:number;limit:number;offset:number;filter:string|null};
export function noQuery(query:Record<string,unknown>){if(Object.keys(query).length)throw new BadRequestException('Query parameters are not supported');}
export function queryPage(query:Record<string,unknown>,filter?:string,defaultLimit=20):QueryPage{
 const allowed=['page','limit',...(filter?[filter]:[])];
 if(Object.keys(query).some(k=>!allowed.includes(k)))throw new BadRequestException('Unknown query parameter');
 const integer=(v:unknown,fallback:number,max:number)=>{if(v===undefined)return fallback;if(typeof v!=='string'||!/^[1-9][0-9]*$/.test(v)||Number(v)>max)throw new BadRequestException('Invalid pagination');return Number(v);};
 const page=integer(query.page,1,100000),limit=integer(query.limit,defaultLimit,100),value=filter?query[filter]:undefined;
 if(value!==undefined&&(typeof value!=='string'||value.length<1||value.length>80))throw new BadRequestException('Invalid filter');
 return {page,limit,offset:(page-1)*limit,filter:typeof value==='string'?value:null};
}
// SQL is a static owner-supplied statement; only data values are interpolated as parameters.
export async function queryRows<T extends Record<string,unknown>>(tx:Transaction,sql:string,values:unknown[],page:QueryPage){
 const n=values.length;const r=(await tx.query<{items:T[];total:string}>(`WITH source AS MATERIALIZED (${sql}), numbered AS (SELECT s.*,row_number() OVER () AS __query_order FROM source s), paged AS (SELECT * FROM numbered ORDER BY __query_order LIMIT $${n+1} OFFSET $${n+2}) SELECT COALESCE((SELECT jsonb_agg(to_jsonb(p)-'__query_order' ORDER BY p.__query_order) FROM paged p),'[]'::jsonb) AS items,(SELECT count(*)::text FROM source) AS total`,[...values,page.limit,page.offset])).rows[0]!;
 return {items:r.items,total:r.total,page:page.page,limit:page.limit};
}
