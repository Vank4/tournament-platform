/** Executable CCR-015 contract, NOT an authorization adapter or runtime gate switch.
 * Facts must come from locked public owner ports in the future admission transaction.
 * Never deserialize client JSON into RegistrationFacts to authorize a registration.
 */
export class RegistrationContractError extends Error {
  constructor(){super('INVALID_REGISTRATION_REQUEST');}
}
export interface RegistrationSelection {
  game_account_id:string;game_account_revision:number;terms_snapshot_id:string;terms_hash:string;
}
const id=(value:unknown):string=>{
  if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value))throw new RegistrationContractError();
  return value.toLowerCase();
};
const fields=(value:unknown,allowed:readonly string[]):Record<string,unknown>=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new RegistrationContractError();
  const body=value as Record<string,unknown>;
  if(Object.keys(body).some(key=>!allowed.includes(key)))throw new RegistrationContractError();return body;
};
export function registrationSelection(value:unknown):RegistrationSelection {
  const v=fields(value,['game_account_id','game_account_revision','terms_snapshot_id','terms_hash']);
  if(!Number.isSafeInteger(v.game_account_revision)||Number(v.game_account_revision)<1||Number(v.game_account_revision)>2147483646||typeof v.terms_hash!=='string'||!/^[a-f0-9]{64}$/.test(v.terms_hash))throw new RegistrationContractError();
  return {game_account_id:id(v.game_account_id),game_account_revision:Number(v.game_account_revision),terms_snapshot_id:id(v.terms_snapshot_id),terms_hash:v.terms_hash};
}
export function registrationCommand(value:unknown,kind:'CREATE'|'JOIN') {
  const selectionKeys=['game_account_id','game_account_revision','terms_snapshot_id','terms_hash'];
  const v=fields(value,[...selectionKeys,'password',...(kind==='CREATE'?['name','access_type']:[])]);
  const selected=registrationSelection(Object.fromEntries(selectionKeys.map(key=>[key,v[key]])));
  if(v.password!==undefined&&(typeof v.password!=='string'||v.password.length<4||v.password.length>64))throw new RegistrationContractError();
  if(kind==='JOIN')return {...selected,...(v.password===undefined?{}:{password:v.password as string})};
  if(typeof v.name!=='string'||!(/^[A-Za-z0-9_ -]{2,32}$/).test(v.name.trim())||!['OPEN','PASSWORD_PROTECTED'].includes(v.access_type as string))throw new RegistrationContractError();
  if((v.access_type==='OPEN'&&v.password!==undefined)||(v.access_type==='PASSWORD_PROTECTED'&&v.password===undefined))throw new RegistrationContractError();
  return {...selected,name:v.name.trim(),access_type:v.access_type as 'OPEN'|'PASSWORD_PROTECTED',...(v.password===undefined?{}:{password:v.password as string})};
}
export type BusyWindow={from:number;until:number};
const validWindow=(w:BusyWindow)=>w&&Number.isSafeInteger(w.from)&&Number.isSafeInteger(w.until)&&w.from<w.until;
export function scheduleConflict(a:BusyWindow,b:BusyWindow):boolean {
  if(!validWindow(a)||!validWindow(b))throw new RegistrationContractError();return a.from<b.until&&b.from<a.until;
}
export function amountV(value:unknown):bigint {
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(value))throw new RegistrationContractError();
  const amount=BigInt(value);if(amount>9223372036854775807n)throw new RegistrationContractError();return amount;
}
export function assertPricingContract(p:{required_entries:number;roster_size:number;fee_v:string;expected_gross_v:string;prize_v:string;platform_v:string;operator_v:string}):void {
  if(!Number.isSafeInteger(p.required_entries)||p.required_entries<2||p.required_entries>2147483647||!Number.isSafeInteger(p.roster_size)||p.roster_size<1||p.roster_size>10)throw new RegistrationContractError();
  const gross=amountV(p.expected_gross_v);
  if(gross!==BigInt(p.required_entries)*BigInt(p.roster_size)*amountV(p.fee_v)||gross!==amountV(p.prize_v)+amountV(p.platform_v)+amountV(p.operator_v))throw new RegistrationContractError();
}
export function disclosedNoShowAmounts(feeV:string,rosterSize:number){
  if(!Number.isSafeInteger(rosterSize)||rosterSize<1||rosterSize>10)throw new RegistrationContractError();
  const individual=amountV(feeV),total=individual*BigInt(rosterSize);
  if(total>9223372036854775807n)throw new RegistrationContractError();
  return {team_entry_fee_v:total.toString(),additional_penalty_per_responsible_player_v:(total-individual).toString()};
}
export function assertSchedulingContract(s:{opens_at:number;final_lock_at:number;starts_at:number;busy:BusyWindow}):void {
  if(![s.opens_at,s.final_lock_at,s.starts_at].every(Number.isSafeInteger)||!(s.opens_at<s.final_lock_at&&s.final_lock_at<s.starts_at)||!validWindow(s.busy)||s.busy.from>s.starts_at||s.busy.until<=s.starts_at)throw new RegistrationContractError();
}
export interface OwnedGameAccountFact {
  id:string;user_id:string;game_id:string;server:string;uid:string;ign:string;revision:number;
  identifier_policy_version:string;verification_level:'UNVERIFIED'|'PROVIDER_VERIFIED';
  verification_evidence:{policy_version:string;provider_ref:string;valid_until:number}|null;
}
export function registrationIdentitySnapshot(account:OwnedGameAccountFact,actor:string,expected:RegistrationSelection,capturedAt:number){
  if(account.user_id!==actor||account.id!==expected.game_account_id||account.revision!==expected.game_account_revision||!Number.isSafeInteger(capturedAt))throw new RegistrationContractError();
  // Copy immutable scalar values, never retain a mutable account object reference.
  return Object.freeze({game_account_id:account.id,user_id:account.user_id,game_id:account.game_id,server:account.server,
    uid:account.uid,ign:account.ign,revision:account.revision,identifier_policy_version:account.identifier_policy_version,
    verification_level:account.verification_level,verification_policy_version:account.verification_evidence?.policy_version??null,
    terms_snapshot_id:expected.terms_snapshot_id,terms_hash:expected.terms_hash,captured_at:capturedAt});
}
export interface RegistrationFacts {
  actor_id:string;now:number;action:'CREATE'|'JOIN';
  account_active:boolean;email_verified:boolean;global_rules_current:boolean;no_restriction:boolean;
  all_active_members_valid:boolean;legacy_schedule_reconciled:boolean;
  scope:{queue_id:string;game_id:string;server:string;mode:'SANDBOX';currency:'FAKE_V';
    template_active:boolean;game_available:boolean;required_verification:'NONE'|'PROVIDER_VERIFIED';verification_policy_version:string|null;
    phase:'FORMATION_OPEN'|'CONSOLIDATION'|'LOCKING'|'CLOSED';opens_at:number;final_lock_at:number;busy:BusyWindow;fee_v:string;};
  terms:{id:string;queue_id:string;hash:string;published_complete:boolean;published_at:number;
    acceptance:{user_id:string;queue_id:string;snapshot_id:string;hash:string;accepted_at:number}|null;};
  game_account:OwnedGameAccountFact|null;available_v:string|null;active_commitments:readonly BusyWindow[];
}
export function evaluateRegistrationContract(selected:RegistrationSelection,f:RegistrationFacts):{allowed:boolean;reason:string|null} {
  const deny=(reason:string)=>({allowed:false,reason});
  if(!Number.isSafeInteger(f.now))return deny('REGISTRATION_CONTRACT_NOT_READY');
  if(f.account_active!==true)return deny('ACTIVE_ACCOUNT_REQUIRED');
  if(f.email_verified!==true)return deny('EMAIL_NOT_VERIFIED');
  if(f.global_rules_current!==true)return deny('REQUIRED_RULE_NOT_ACCEPTED');
  if(f.no_restriction!==true)return deny('TOURNAMENT_RESTRICTED');
  const s=f.scope;
  if(s.mode!=='SANDBOX'||s.currency!=='FAKE_V')return deny('REAL_MONEY_CAPABILITY_DISABLED');
  if(s.template_active!==true||s.game_available!==true)return deny('GAME_CONFIGURATION_UNAVAILABLE');
  if(!['CREATE','JOIN'].includes(f.action)||!['FORMATION_OPEN',...(f.action==='JOIN'?['CONSOLIDATION']:[])].includes(s.phase)||
    !Number.isSafeInteger(s.opens_at)||!Number.isSafeInteger(s.final_lock_at)||s.opens_at>=s.final_lock_at||f.now<s.opens_at||f.now>=s.final_lock_at)return deny('REGISTRATION_LOCKED');
  const t=f.terms,a=t.acceptance;
  if(t.published_complete!==true||!Number.isSafeInteger(t.published_at)||t.published_at>f.now||t.queue_id!==s.queue_id||t.id!==selected.terms_snapshot_id||t.hash!==selected.terms_hash)return deny('TERMS_SNAPSHOT_CONFLICT');
  if(!a||a.user_id!==f.actor_id||a.queue_id!==s.queue_id||a.snapshot_id!==t.id||a.hash!==t.hash||!Number.isSafeInteger(a.accepted_at)||a.accepted_at>f.now||a.accepted_at<t.published_at)return deny('TERMS_NOT_ACCEPTED');
  const g=f.game_account;
  if(!g||g.user_id!==f.actor_id||g.id!==selected.game_account_id)return deny('GAME_ACCOUNT_NOT_FOUND');
  if(g.game_id!==s.game_id||g.server!==s.server)return deny('GAME_ACCOUNT_REQUIRED');
  if(g.revision!==selected.game_account_revision)return deny('GAME_ACCOUNT_REVISION_CONFLICT');
  const proof=g.verification_evidence;
  if(!['NONE','PROVIDER_VERIFIED'].includes(s.required_verification)||(s.required_verification==='PROVIDER_VERIFIED'&&
    (g.verification_level!=='PROVIDER_VERIFIED'||!proof||!proof.provider_ref||!s.verification_policy_version||proof.policy_version!==s.verification_policy_version||!Number.isSafeInteger(proof.valid_until)||proof.valid_until<=f.now)))return deny('GAME_VERIFICATION_REQUIRED');
  if(f.all_active_members_valid!==true)return deny('ROSTER_VALIDATION_REQUIRED');
  if(f.legacy_schedule_reconciled!==true)return deny('SCHEDULE_CONFLICT');
  try{if(!validWindow(s.busy)||f.active_commitments.some(w=>scheduleConflict(s.busy,w)))return deny('SCHEDULE_CONFLICT');}
  catch{return deny('SCHEDULE_CONFLICT');}
  try{const fee=amountV(s.fee_v);if(fee>0n&&f.available_v===null)return deny('WALLET_NOT_INITIALIZED');if(fee>0n&&amountV(f.available_v)<fee)return deny('INSUFFICIENT_V');}
  catch{return deny('REGISTRATION_CONTRACT_NOT_READY');}
  return {allowed:true,reason:null};
}
