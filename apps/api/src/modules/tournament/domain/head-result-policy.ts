import {RegistrationContractError} from './registration-contract.js';
export type HeadResultPolicy={policy_version:string;dispute_seconds:number;evidence_source:'DUAL_CAPTAIN_SUBMISSIONS'};
export function headResultPolicy(v:unknown):HeadResultPolicy{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new RegistrationContractError();const p=v as Record<string,unknown>;
 if(Object.keys(p).sort().join()!==['policy_version','dispute_seconds','evidence_source'].sort().join()||typeof p.policy_version!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(p.policy_version)||!Number.isSafeInteger(p.dispute_seconds)||Number(p.dispute_seconds)<1||Number(p.dispute_seconds)>604800||p.evidence_source!=='DUAL_CAPTAIN_SUBMISSIONS')throw new RegistrationContractError();return v as HeadResultPolicy;
}
