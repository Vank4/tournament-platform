import type {LedgerLine,SandboxJournal} from './sandbox-journal.js';
import {validateJournal} from './sandbox-journal.js';
import type {ExceptionExecutionPlan} from './exception-settlement.js';
export type ExceptionAccounts={revenue:string;prize:string;operator:string;platform:string;losing_base:string;losing_surplus:string;users:Record<string,string>};
const line=(accountId:string,bucket:'AVAILABLE'|'HELD',direction:'DEBIT'|'CREDIT',amountV:string):LedgerLine=>({accountId,bucket,direction,amountV});

/** Stable full expected ledger manifest, including original hold validation references. */
export function exceptionJournals(instance:string,plan:ExceptionExecutionPlan,accounts:ExceptionAccounts){
 const clearing=[accounts.revenue,accounts.prize,accounts.operator,accounts.platform,accounts.losing_base,accounts.losing_surplus];
 const users=[...new Set([...plan.captures.map(c=>c.user_id),...plan.awards.map(a=>a.user_id)])];
 if(new Set(clearing).size!==clearing.length||users.some(u=>!accounts.users[u]||clearing.includes(accounts.users[u]!))||new Set(users.map(u=>accounts.users[u])).size!==users.length)throw new RangeError('Distinct owned sandbox accounts required');
 const journals:SandboxJournal[]=[];
 for(const c of plan.captures)journals.push({reference:`EX_CAPTURE:${instance}:${c.hold_id}`,purpose:'TOURNAMENT_CAPTURE',lines:[line(accounts.users[c.user_id]!,'HELD','DEBIT',c.amount_v),line(accounts.revenue,'AVAILABLE','CREDIT',c.amount_v)]});
 journals.push({reference:`EX_BASE:${instance}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[line(accounts.losing_base,'AVAILABLE','DEBIT',plan.losing_base_transfer_v),line(accounts.revenue,'AVAILABLE','CREDIT',plan.losing_base_transfer_v)]});
 journals.push({reference:`EX_ALLOCATE:${instance}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[line(accounts.revenue,'AVAILABLE','DEBIT',plan.gross_v),...(['prize','operator','platform'] as const).flatMap(kind=>plan[`${kind}_v`]==='0'?[]:[line(accounts[kind],'AVAILABLE','CREDIT',plan[`${kind}_v`])])]});
 for(const award of plan.awards)journals.push({reference:`EX_${award.kind}:${instance}:${award.user_id}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[line(accounts[award.kind==='PRIZE'?'prize':'operator'],'AVAILABLE','DEBIT',award.amount_v),line(accounts.users[award.user_id]!,'AVAILABLE','CREDIT',award.amount_v)]});
 for(const j of journals)validateJournal(j);if(new Set(journals.map(j=>j.reference)).size!==journals.length)throw new RangeError('Duplicate settlement effect');
 return journals;
}

export type JournalFact={id:string;reference:string;purpose:SandboxJournal['purpose'];lines:LedgerLine[]};
export function reconcileExceptionExecution(expected:readonly SandboxJournal[],actual:readonly JournalFact[],accounts:ExceptionAccounts,plan:ExceptionExecutionPlan,balances:Record<string,string>){
 const canonical=(lines:readonly LedgerLine[])=>lines.map(l=>[l.accountId,l.bucket,l.direction,l.amountV]);
 if(actual.length!==expected.length||new Set(actual.map(j=>j.id)).size!==actual.length||actual.some(j=>!j.id)||new Set(actual.map(j=>j.reference)).size!==actual.length)throw new RangeError('Incomplete or duplicate execution journals');
 for(const e of expected){const a=actual.find(j=>j.reference===e.reference);if(!a||a.purpose!==e.purpose||JSON.stringify(canonical(a.lines))!==JSON.stringify(canonical(e.lines)))throw new RangeError('Exact journal source and ordered lines required');}
 const required:Record<string,string>={[accounts.revenue]:'0',[accounts.prize]:'0',[accounts.operator]:'0',[accounts.platform]:plan.platform_v,[accounts.losing_base]:'0',[accounts.losing_surplus]:plan.retained_penalty_surplus_v};
 if(Object.keys(balances).sort().join()!==Object.keys(required).sort().join()||Object.entries(required).some(([id,v])=>balances[id]!==v))throw new RangeError('Reserved account balances do not reconcile');
 return {journal_ids:actual.map(j=>j.id).sort(),balances:required,prize_v:plan.prize_v,operator_v:plan.operator_v,platform_v:plan.platform_v};
}
