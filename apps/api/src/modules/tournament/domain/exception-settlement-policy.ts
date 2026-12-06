export type ExceptionSettlementPolicy={policy_version:string;eligibility:'PRESENT_ONLY_EXCLUDE_RESPONSIBLE';split:'EQUAL_USER_ID_ASC'};
export function exceptionSettlementPolicy(value:unknown):ExceptionSettlementPolicy{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RangeError('Explicit exception policy required');const p=value as ExceptionSettlementPolicy;
 if(Object.keys(p).length!==3||typeof p.policy_version!=='string'||!p.policy_version.trim()||p.policy_version.length>128||p.policy_version!==p.policy_version.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(p.policy_version)||p.eligibility!=='PRESENT_ONLY_EXCLUDE_RESPONSIBLE'||p.split!=='EQUAL_USER_ID_ASC')throw new RangeError('Invalid exception policy');return p;
}
