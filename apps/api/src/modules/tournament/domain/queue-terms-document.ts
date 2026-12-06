import {RegistrationContractError,assertPricingContract,assertSchedulingContract,disclosedNoShowAmounts} from './registration-contract.js';
import {settlementPolicy,type SettlementPolicy} from './settlement-policy.js';
import {readinessPolicy,type ReadinessPolicy} from './readiness-policy.js';
import {attendancePolicy,type AttendancePolicy} from './attendance-policy.js';
import {noShowReviewPolicy,type NoShowReviewPolicy} from './no-show-review.js';
import {noShowOutcomePolicy,type NoShowOutcomePolicy} from './canonical-walkover.js';
import {exceptionSettlementPolicy,type ExceptionSettlementPolicy} from './exception-settlement-policy.js';
import {walkoverFinalityPolicy,type WalkoverFinalityPolicy} from './walkover-appeal-window.js';
import {battleRoyalePolicy,type BrPolicy} from './battle-royale-policy.js';
import {headResultPolicy,type HeadResultPolicy} from './head-result-policy.js';

export interface QueueTermsDocument {
  head_to_head?:HeadResultPolicy;
  battle_royale?:BrPolicy;
  walkover_finality?:WalkoverFinalityPolicy;
  exception_settlement?:ExceptionSettlementPolicy;
  no_show_outcome?:NoShowOutcomePolicy;
  no_show_review?:NoShowReviewPolicy;
  attendance?:AttendancePolicy;
  readiness?:ReadinessPolicy;
  settlement?:SettlementPolicy;
  snapshot_id:string;version:string;queue_id:string;instance_id:string;slot_id:string;published_at:string;
  mode:'SANDBOX';currency:'FAKE_V';config_revision:number;legal_document_id:string;legal_content_hash:string;legal_content:string;
  game:{game_id:string;game_mode_id:string;game_mode_rule_version:string;server:string;identifier_policy_version:string;required_verification:'NONE'|'PROVIDER_VERIFIED';verification_policy_version:string|null};
  pricing:{policy_version:string;required_entries:number;roster_size:number;fee_v:string;expected_gross_v:string;prize_v:string;platform_v:string;operator_v:string};
  scheduling:{policy_version:string;duration_mode:'BRACKET_VARIABLE'|'FIXED_SESSION';opens_at:string;final_lock_at:string;starts_at:string;player_busy_from:string;player_busy_until:string};
  no_show:{policy_version:string;disclosure:string;team_entry_fee_v:string;additional_penalty_per_responsible_player_v:string;refund_content:string;appeal_content:string;excused_system_game_fault_content:string;unpaid_restriction_content:string;penalty_surplus_destination:'PLATFORM_REVENUE';operator_controls_amount:false};
  rules:Array<{rule_type:string;version:string;content_hash:string}>;
}
function invalid(_reason?: string): never {
  throw new RegistrationContractError();
}
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) invalid();
  const v = value as Record<string, unknown>;
  if (Object.keys(v).length !== keys.length || keys.some(k => !Object.hasOwn(v, k))) invalid();
  return v;
}
function text(v: unknown, max = 128): asserts v is string {
  if (typeof v !== 'string' || !v.trim() || v.length > max || v !== v.normalize('NFC')) invalid('invalid text: ' + v);
}
function uuid(v: unknown) {
  if (typeof v !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v)) invalid('invalid uuid: ' + v);
}
function hash(v: unknown) {
  if (typeof v !== 'string' || !/^[a-f0-9]{64}$/.test(v)) invalid('invalid hash: ' + v);
}
function timestamp(v: unknown): number {
  if (typeof v !== 'string') invalid('timestamp not string');
  const d = new Date(v);
  if (!Number.isFinite(d.getTime()) || d.toISOString() !== v) invalid('timestamp invalid: ' + v);
  return d.getTime();
}
/** Validate the entire persisted document, not just a matching hash on arbitrary JSON.
 * This proves structural/material consistency, NOT source review or authorization.
 */
export function queueTermsDocument(value:unknown):QueueTermsDocument {
  const hasSettlement=!!value&&typeof value==='object'&&Object.hasOwn(value,'settlement');
  const hasReadiness=!!value&&typeof value==='object'&&Object.hasOwn(value,'readiness');
  const hasAttendance=!!value&&typeof value==='object'&&Object.hasOwn(value,'attendance');
  const hasReview=!!value&&typeof value==='object'&&Object.hasOwn(value,'no_show_review');
  const hasOutcome=!!value&&typeof value==='object'&&Object.hasOwn(value,'no_show_outcome');
  const hasException=!!value&&typeof value==='object'&&Object.hasOwn(value,'exception_settlement');
  const hasFinality=!!value&&typeof value==='object'&&Object.hasOwn(value,'walkover_finality');
  const hasBr=!!value&&typeof value==='object'&&Object.hasOwn(value,'battle_royale');
  const hasHead=!!value&&typeof value==='object'&&Object.hasOwn(value,'head_to_head');
  const d=object(value,['snapshot_id','version','queue_id','instance_id','slot_id','published_at','mode','currency','config_revision','legal_document_id','legal_content_hash','legal_content','game','pricing','scheduling','no_show','rules',...(hasSettlement?['settlement']:[]),...(hasReadiness?['readiness']:[]),...(hasAttendance?['attendance']:[]),...(hasReview?['no_show_review']:[]),...(hasOutcome?['no_show_outcome']:[]),...(hasException?['exception_settlement']:[]),...(hasFinality?['walkover_finality']:[]),...(hasBr?['battle_royale']:[]),...(hasHead?['head_to_head']:[])]);
  if(hasFinality)try{if(!hasException)invalid();walkoverFinalityPolicy(d.walkover_finality);}catch{invalid();}
  if(hasException)try{if(!hasOutcome||!hasSettlement)invalid();exceptionSettlementPolicy(d.exception_settlement);}catch{invalid();}
  if(hasOutcome)try{if(!hasReview||!hasAttendance||(d.pricing as {required_entries:number})?.required_entries!==2)invalid();noShowOutcomePolicy(d.no_show_outcome);}catch{invalid();}
  if(hasReview)try{if(!hasAttendance)invalid();noShowReviewPolicy(d.no_show_review);}catch{invalid();}
  if(hasReadiness)try{readinessPolicy(d.readiness);}catch{invalid();}
  for(const k of ['snapshot_id','queue_id','instance_id','slot_id','legal_document_id'])uuid(d[k]);
  text(d.version);text(d.legal_content,16384);hash(d.legal_content_hash);
  const published=timestamp(d.published_at);
  if(d.mode!=='SANDBOX'||d.currency!=='FAKE_V'||!Number.isSafeInteger(d.config_revision)||Number(d.config_revision)<1||Number(d.config_revision)>2147483647)invalid();
  const g=object(d.game,['game_id','game_mode_id','game_mode_rule_version','server','identifier_policy_version','required_verification','verification_policy_version']);
  uuid(g.game_id);uuid(g.game_mode_id);text(g.game_mode_rule_version);text(g.server,64);text(g.identifier_policy_version);
  if(!['NONE','PROVIDER_VERIFIED'].includes(g.required_verification as string))invalid();
  if(g.required_verification==='NONE'){if(g.verification_policy_version!==null)invalid();}else text(g.verification_policy_version);
  const p=object(d.pricing,['policy_version','required_entries','roster_size','fee_v','expected_gross_v','prize_v','platform_v','operator_v']);text(p.policy_version);
  assertPricingContract(p as unknown as QueueTermsDocument['pricing']);
  if(hasBr){const br=battleRoyalePolicy(d.battle_royale);if(br.entry_count!==p.required_entries)invalid();}
  if(hasSettlement)try{settlementPolicy(d.settlement,p.required_entries as number,p.prize_v as string);}catch{invalid();}
  const s=object(d.scheduling,['policy_version','duration_mode','opens_at','final_lock_at','starts_at','player_busy_from','player_busy_until']);text(s.policy_version);
  if(!['BRACKET_VARIABLE','FIXED_SESSION'].includes(s.duration_mode as string))invalid();
  if(hasBr&&s.duration_mode!=='FIXED_SESSION')invalid();
  if(hasHead){headResultPolicy(d.head_to_head);if(hasBr)invalid();}
  const opens=timestamp(s.opens_at),lock=timestamp(s.final_lock_at),starts=timestamp(s.starts_at);
  assertSchedulingContract({opens_at:opens,final_lock_at:lock,starts_at:starts,busy:{from:timestamp(s.player_busy_from),until:timestamp(s.player_busy_until)}});
  if(hasAttendance)try{attendancePolicy(d.attendance,s as unknown as QueueTermsDocument['scheduling']);}catch{invalid();}
  // A FILL_FIRST queue can publish after the slot opens, but never after final lock.
  if(published>=lock)invalid();
  const n=object(d.no_show,['policy_version','disclosure','team_entry_fee_v','additional_penalty_per_responsible_player_v','refund_content','appeal_content','excused_system_game_fault_content','unpaid_restriction_content','penalty_surplus_destination','operator_controls_amount']);
  text(n.policy_version);text(n.disclosure,8192);
  for(const k of ['refund_content','appeal_content','excused_system_game_fault_content','unpaid_restriction_content'])text(n[k],4096);
  const amounts=disclosedNoShowAmounts(p.fee_v as string,p.roster_size as number);
  if(n.team_entry_fee_v!==amounts.team_entry_fee_v||n.additional_penalty_per_responsible_player_v!==amounts.additional_penalty_per_responsible_player_v||n.penalty_surplus_destination!=='PLATFORM_REVENUE'||n.operator_controls_amount!==false)invalid();
  if(!Array.isArray(d.rules)||d.rules.length<1||d.rules.length>100)invalid();
  const types=new Set<string>();
  for(const rule of d.rules){const r=object(rule,['rule_type','version','content_hash']);text(r.rule_type,64);text(r.version);hash(r.content_hash);if(types.has(r.rule_type))invalid();types.add(r.rule_type);}
  return value as QueueTermsDocument;
}
