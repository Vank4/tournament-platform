import fs from 'node:fs/promises';
import path from 'node:path';
import {readFileSync} from 'node:fs';

// Metadata only, against disposable migrated schema. Never reads business rows.
export async function captureLegacyContracts(client,{write=true}={}){
 const target=new URL(process.env.MIGRATION_DATABASE_URL??'invalid:');
 if(!['127.0.0.1','localhost'].includes(target.hostname)||!target.pathname.endsWith('_test')||process.env.CAPTURE_LEGACY_CONTRACTS!=='1')throw new Error('Explicit isolated test metadata capture required');
 const S={type:'string'},U={type:'string',format:'uuid'},T={type:'string',format:'date-time'},N={type:'integer'},B={type:'boolean'},V={type:'string',pattern:'^[0-9]+$'},A=s=>({type:'array',items:s}),nullable=s=>({anyOf:[s,{type:'null'}]}),O=(p,optional=[])=>({type:'object',additionalProperties:false,required:Object.keys(p).filter(k=>!optional.includes(k)),properties:p});
 // Deliberately limited to the named flat interfaces below. Unsupported syntax
 // stops capture; it must never degrade an entire response to an any/object schema.
 function dto(relative,name){
  const source=readFileSync(path.resolve('apps/api/src/modules/'+relative),'utf8');
  const match=new RegExp('export interface '+name+'\\s*\\{([\\s\\S]*?)^\\}','m').exec(source);if(!match)throw new Error('Missing flat DTO '+name);
  function field(type,depth=0){type=type.trim();if(depth>10)throw new Error('Recursive DTO '+name);if(type.endsWith('[]'))return A(field(type.slice(0,-2),depth+1));if(type==='string')return S;if(type==='number')return {type:'number'};if(type==='boolean')return B;if(type==='Date')return T;if(['any','unknown'].includes(type))return {};
   if(type.includes('|'))return {anyOf:type.split('|').map(t=>t.trim()).filter(Boolean).map(t=>field(t,depth+1))};if(/^'[^']*'$/.test(type))return {const:type.slice(1,-1)};if(type==='null')return {type:'null'};
   const alias=new RegExp('export type '+type+'\\s*=([\\s\\S]*?);').exec(source);if(alias)return field(alias[1],depth+1);throw new Error('Unsupported DTO field '+name+': '+type);
  }
  const props={},optional=[];for(const line of match[1].split('\n')){const text=line.trim();if(!text||text.startsWith('//'))continue;const p=/^(\w+)(\?)?:\s*([^;]+);$/.exec(text);if(!p)throw new Error('Unsupported flat DTO syntax: '+text);props[p[1]]=field(p[3]);if(p[2])optional.push(p[1]);}return O(props,optional);
 }
 const tables=new Map();
 async function row(table,fields){
  if(!tables.has(table)){const [owner,name]=table.split('.'),result=await client.query('SELECT column_name,data_type,udt_name,is_nullable FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position',[owner,name]);if(!result.rows.length)throw new Error('Missing source table '+table);
   const props={};for(const c of result.rows){let s=c.udt_name==='uuid'?U:['timestamptz','timestamp'].includes(c.udt_name)?T:c.udt_name==='bool'?B:['int2','int4'].includes(c.udt_name)?N:['int8','numeric'].includes(c.udt_name)?{type:'string',pattern:'^-?[0-9]+(\\.[0-9]+)?$'}:c.data_type==='ARRAY'?A(S):['json','jsonb'].includes(c.udt_name)?{}:S;props[c.column_name]=c.is_nullable==='YES'?nullable(s):s;}tables.set(table,props);
  }const all=tables.get(table),props=fields?Object.fromEntries(fields.map(k=>{if(!all[k])throw new Error(table+' missing '+k);return [k,all[k]];})):all;return O(props);
 }
 const season=await row('engagement.season'),stat=await row('engagement.competitive_statistic'),board=await row('engagement.leaderboard_definition'),entry=await row('engagement.leaderboard_entry');
 const report=await row('moderation.report'),moderationCase=await row('moderation.moderation_case'),violation=await row('moderation.violation'),appeal=await row('moderation.appeal'),sanction=await row('moderation.sanction');
 const campaign=await row('engagement.event_campaign'),objective=await row('engagement.event_objective'),reward=await row('engagement.event_reward');
 const reconciliation=O({status:{enum:['RECONCILED','DISCREPANCY']},balanced:B,gross_captured_v:V,expected_gross_v:V,allocated_total_v:V,distributed_prizes_v:V,operator_commission_v:V,platform_revenue_v:V});
 const summary=O({fund:await row('wallet.tournament_fund'),prizes:A(await row('wallet.prize_entitlement')),commission:nullable(await row('wallet.operator_commission_entitlement')),reconciliation});
 const map=new Map(),add=(method,url,data,body,options={})=>map.set(method+' '+url,{data,body,...options});
 add('POST','/admin/leaderboards',board,dto('engagement/domain/leaderboard.types.ts','CreateLeaderboardDefinitionDto'),{status:201});add('POST','/admin/leaderboards/{leaderboardId}/rebuild',A(entry));
 add('GET','/leaderboards/{leaderboardId}',O({definition:board,entries:A(entry)}),null,{public:true,query:[{name:'limit',in:'query',schema:N}]});add('GET','/leaderboards/{leaderboardId}/me',nullable(entry));
 add('POST','/admin/seasons',season,dto('engagement/domain/season.types.ts','CreateSeasonDto'),{status:201});for(const action of ['activate','close','freeze','finalize'])add('POST',`/admin/seasons/{seasonId}/${action}`,season,null,action==='finalize'?{blocked:true}:{});
 add('GET','/seasons/active',nullable(season),null,{public:true});add('GET','/seasons/{seasonId}',season,null,{public:true});add('GET','/seasons/{seasonId}/stats/me',A(stat));
 for(const [url,data,input,status]of [
  ['/moderation/reports',report,'CreateReportDto',201],['/admin/moderation/cases',moderationCase,'OpenModerationCaseDto',201],['/admin/moderation/violations',violation,'RecordViolationDto',201],['/moderation/appeals',appeal,'SubmitAppealDto',201],['/admin/moderation/appeals/{appealId}/resolve',appeal,'ResolveAppealDto',200]
 ])add('POST',url,data,dto('moderation/domain/moderation.types.ts',input),{status});
 add('GET','/admin/moderation/reports',A(report),null,{query:[{name:'status',in:'query',schema:S}]});add('GET','/moderation/my-sanctions',A(sanction));add('POST','/admin/moderation/sanctions/{sanctionId}/approve-ban',sanction);
 add('GET','/events/active',A(O({...campaign.properties,objectives:A(objective),rewards:A(reward)})),null,{noMeta:true});add('GET','/events/{campaignId}/progress',O({campaign,objectives:A(objective),progress:A(await row('engagement.event_progress')),claims:A(await row('engagement.event_reward_claim'))}),null,{noMeta:true});
 add('GET','/operators/{operatorId}/reviews',A(await row('operation.operator_review',['id','tournament_instance_id','rating','comment','created_at'])),null,{public:true});add('GET','/operators/{operatorId}/reputation',nullable(await row('operation.operator_reputation_snapshot')),null,{public:true});
 add('POST','/tournaments/instances/{instanceId}/operator-review',await row('operation.operator_review'),dto('operation/domain/operator-review.types.ts','SubmitOperatorReviewDto'),{status:201});
 const prestige=O({userId:U,activeFrames:A(await row('engagement.seasonal_frame_grant')),titles:A(await row('engagement.seasonal_title_grant')),legacyBadges:A(await row('engagement.legacy_badge_grant'))});for(const url of ['/users/me/prestige','/users/{userId}/prestige'])add('GET',url,prestige,null,{noMeta:true});
 add('POST','/admin/tournaments/instances/{instanceId}/capture-revenue',null,null,{blocked:true});add('POST','/admin/tournaments/instances/{instanceId}/finalize-settlement',null,null,{blocked:true});add('GET','/tournaments/instances/{instanceId}/settlement-summary',summary);add('GET','/admin/tournaments/instances/{instanceId}/reconcile-fund',reconciliation);
 add('POST','/tournaments/entries/{entryId}/check-in',dto('tournament/domain/tournament-match.types.ts','CheckInResult'));add('POST','/admin/tournaments/instances/{instanceId}/finalize-check-in',null,null,{blocked:true});
 add('POST','/tournaments/matches/{matchId}/ready',O({matchId:U,userId:U,entryId:U,matchState:S,allTeamsReady:B}));
 add('GET','/tournaments/matches/{matchId}/room',dto('tournament/domain/tournament-match.types.ts','RoomDetails'));
 add('PATCH','/tournaments/matches/{matchId}/room',O({matchId:U,customRoomId:S,hostType:S,updatedBy:U},['customRoomId','hostType']),dto('tournament/domain/tournament-match.types.ts','UpdateRoomCredentialsBody'));
 add('POST','/tournaments/matches/{matchId}/dispute',O({disputeId:U,matchId:U,matchState:{const:'DISPUTED'},disputantUserId:U,reason:S}),O({reason:S,evidence_urls:A(S)},['evidence_urls']));
 add('POST','/admin/tournaments/matches/{matchId}/resolve-dispute',null,null,{blocked:true});
 const paths={},manifest=JSON.parse(await fs.readFile('docs/api/frontend-sources.json','utf8')),source='proposals/local-legacy-quarantined.json',reason='QUARANTINED_SHAPE_ONLY CCR-041: source/authorization/privacy/pagination/idempotency certification pending; not SDK-ready. Documentation exclusion does not disable HTTP.';
 const meta=O({request_id:S,correlation_id:S});let index=0;
 for(const [key,op]of map){const split=key.indexOf(' '),verb=key.slice(0,split),url=key.slice(split+1),props={success:{const:true},data:op.data};if(!op.noMeta)props.meta=meta;
  const responses={'400':{description:'Invalid input according to legacy implementation; strict validation not certified'},'401':{description:'Authentication required where stated'},'403':{description:'Current role/scope/MFA where applicable'},'404':{description:'Missing source'},'409':{description:'Conflict'},'422':{description:'Canonical source/financial finality gate'},'429':{description:'Rate limit where configured'}};
  if(!op.blocked)responses[String(op.status??200)]={description:'Legacy-only observed shape; not certified current canonical business behavior',content:{'application/json':{schema:O(props)}}};
  const operation={operationId:'quarantinedLegacy'+(++index),summary:'QUARANTINED — '+key,description:reason,security:op.public?[]:[{bearerAuth:[]}],parameters:[...[...url.matchAll(/\{([^}]+)\}/g)].map(m=>({name:m[1],in:'path',required:true,schema:U})),...(op.query??[])],responses,'x-review-required':true};
  if(op.body)operation.requestBody={required:true,content:{'application/json':{schema:op.body}}};
  (paths[url]??={})[verb.toLowerCase()]=operation;manifest.excluded[key]=reason;
 }
 if(map.size!==38)throw new Error('Expected 38 explicit legacy mappings; got '+map.size);
 const spec={openapi:'3.1.0',info:{title:'Quarantined legacy shape inventory — NOT SDK readiness',version:'0.1.0-review-required',description:reason,license:{name:'Proprietary'}},servers:[{url:'http://127.0.0.1:3000/api/v1'}],paths,components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer'}}},'x-generated-from':'Isolated migrated SQL column metadata and named domain DTOs; CCR-041'};
 if(!write)return {spec,manifest,operations:map.size};
 await fs.writeFile('docs/api/proposals/local-legacy-quarantined.json',JSON.stringify(spec,null,2)+'\n');if(!manifest.sources.includes(source))manifest.sources.push(source);await fs.writeFile('docs/api/frontend-sources.json',JSON.stringify(manifest,null,2)+'\n');
 console.log('Captured 38 explicit quarantined legacy shapes; no business records read, no SDK admission.');
}
