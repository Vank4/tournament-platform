// Provider adapters must authenticate their own source, validate replay/expiry and minimize data.
// Business modules never accept client asserted identity/age/payout flags or raw KYC documents.
export interface VerifiedIdentityEvidence {
  userId:string;policyVersion:string;provider:string;opaqueReference:string;
  identityVerified:boolean;ageVerified:boolean;payoutVerified:boolean;validUntil:Date;
}
export interface IdentityVerificationPort {
  getEvidence(userId:string,policyVersion:string):Promise<VerifiedIdentityEvidence|null>;
}
export const IDENTITY_VERIFICATION_PORT=Symbol('IdentityVerificationPort');
export class UnconfiguredIdentityVerification implements IdentityVerificationPort {
  async getEvidence(_userId:string,_policyVersion:string):Promise<null>{return null;}
}
export function satisfiesVerification(e:VerifiedIdentityEvidence|null,userId:string,policyVersion:string,
  required:{identity:boolean;age:boolean;payout:boolean},now:Date):boolean {
  if(!Number.isFinite(now.getTime()))return false;
  if(!required.identity&&!required.age&&!required.payout)return true;
  return !!e&&e.userId===userId&&e.policyVersion===policyVersion&&!!e.provider&&!!e.opaqueReference&&Number.isFinite(e.validUntil.getTime())&&e.validUntil>now&&
    (!required.identity||e.identityVerified===true)&&(!required.age||e.ageVerified===true)&&(!required.payout||e.payoutVerified===true);
}
