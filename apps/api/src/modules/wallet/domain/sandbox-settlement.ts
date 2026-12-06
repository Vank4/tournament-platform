export type PrizePosition={position_from:number;position_to:number;amount_v:string};
export type SettlementPolicy={policy_version:string;pricing_plan_id:string;split:'EQUAL_USER_ID_ASC';prize_positions:PrizePosition[]};
const max=9223372036854775807n;
export function settlementAmount(v:unknown):bigint{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>max)throw new Error('Invalid sandbox amount');return BigInt(v);}
export function validatePrizePositions(positions:PrizePosition[],capacity:number,total:string){
  if(!Array.isArray(positions)||positions.length>128||!Number.isSafeInteger(capacity)||capacity<2||capacity>128)throw new Error('Invalid prize positions');
  const seen=new Set<number>();let sum=0n;
  for(const p of positions){if(!p||Object.keys(p).sort().join()!=='amount_v,position_from,position_to'||!Number.isSafeInteger(p.position_from)||!Number.isSafeInteger(p.position_to)||p.position_from<1||p.position_to<p.position_from||p.position_to>capacity||settlementAmount(p.amount_v)<=0n)throw new Error('Invalid prize position');
    for(let n=p.position_from;n<=p.position_to;n++){if(seen.has(n))throw new Error('Overlapping prize positions');seen.add(n);sum+=BigInt(p.amount_v);}}
  if(sum!==settlementAmount(total))throw new Error('Prize total mismatch');
}
export function equalPrizeShares(amount:string,users:readonly string[]):Array<{user_id:string;amount_v:string}>{
  if(!users.length||new Set(users).size!==users.length)throw new Error('Invalid recipients');const sorted=[...users].sort(),v=settlementAmount(amount),n=BigInt(sorted.length);
  return sorted.map((user_id,i)=>({user_id,amount_v:(v/n+(BigInt(i)<v%n?1n:0n)).toString()})).filter(s=>s.amount_v!=='0');
}
export function prizeForTiedRange(positions:PrizePosition[],from:number,to:number):string{
  const amounts=[];for(let n=from;n<=to;n++)amounts.push(positions.find(p=>p.position_from<=n&&n<=p.position_to)?.amount_v??'0');
  if(new Set(amounts).size!==1)throw new Error('Unresolved placement tie');return amounts[0]!;
}
