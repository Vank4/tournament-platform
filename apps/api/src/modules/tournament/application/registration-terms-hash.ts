import {createHash} from 'node:crypto';
import {RegistrationContractError} from '../domain/registration-contract.js';

/** CCR-015 canonical payload hash, not a signature, acceptance or eligibility credential. */
export function canonicalTermsPayload(value:unknown):string {
  const walk=(input:unknown,depth:number):string=>{
    if(depth>32)throw new RegistrationContractError();
    if(input===null||typeof input==='boolean')return JSON.stringify(input);
    if(typeof input==='string')return JSON.stringify(input.normalize('NFC'));
    if(typeof input==='number'){if(!Number.isSafeInteger(input))throw new RegistrationContractError();return JSON.stringify(input);}
    if(Array.isArray(input))return '['+Array.from(input,item=>walk(item,depth+1)).join(',')+']';
    if(typeof input!=='object'||Object.getPrototypeOf(input)!==Object.prototype)throw new RegistrationContractError();
    const result:string[]=[];
    for(const key of Object.keys(input as object).sort()){
      if(['__proto__','constructor','prototype'].includes(key)||key!==key.normalize('NFC'))throw new RegistrationContractError();
      result.push(JSON.stringify(key)+':'+walk((input as Record<string,unknown>)[key],depth+1));
    }
    return '{'+result.join(',')+'}';
  };
  const payload=walk(value,0);
  if(Buffer.byteLength(payload,'utf8')>65536)throw new RegistrationContractError();return payload;
}
export function registrationTermsHash(document:unknown):string {
  return createHash('sha256').update(canonicalTermsPayload(document),'utf8').digest('hex');
}
