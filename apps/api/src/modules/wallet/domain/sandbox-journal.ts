export const INT64_MAX=9223372036854775807n;
export const buckets=['AVAILABLE','HELD','PENDING_WITHDRAW'] as const;
export type Bucket=typeof buckets[number];
export type LedgerLine={accountId:string;bucket:Bucket;direction:'DEBIT'|'CREDIT';amountV:string};
export const journalPurposes = ['SANDBOX_TEST_FUNDING', 'SANDBOX_INTERNAL_MOVEMENT', 'TOURNAMENT_CAPTURE', 'TOURNAMENT_SETTLEMENT','SANDBOX_PENALTY_PAYMENT','SANDBOX_NO_SHOW_SETTLEMENT'] as const;
export type JournalPurpose = typeof journalPurposes[number];
export type SandboxJournal = { reference: string; purpose: JournalPurpose; lines: readonly LedgerLine[] };
export function exactAmount(value:string):bigint {
  if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value))throw new Error('Invalid positive integer amount');
  const amount=BigInt(value);if(amount>INT64_MAX)throw new Error('Amount exceeds int64');return amount;
}
export function validateJournal(journal:SandboxJournal):void {
  if(!/^[A-Za-z0-9_.:-]{1,128}$/.test(journal.reference)||!journalPurposes.includes(journal.purpose)||journal.lines.length<2||journal.lines.length>100)throw new Error('Invalid sandbox journal');
  let total=0n;
  for(const line of journal.lines){
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(line.accountId)||!buckets.includes(line.bucket)||!['DEBIT','CREDIT'].includes(line.direction))throw new Error('Invalid journal line');
    const amount=exactAmount(line.amountV);total+=line.direction==='CREDIT'?amount:-amount;
  }
  if(total!==0n)throw new Error('Unbalanced sandbox journal');
}
