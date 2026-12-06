import {strictFields,text,uuid,boolean,oneOf} from '../../../shared/security/staff-mutation.js';
export function validateGate(input:unknown):void {
  const dto=strictFields(input,['gateKey','isEnabled','evidenceReference','policyVersion'],['gateKey','isEnabled']);
  oneOf(dto.gateKey,['REAL_MONEY_ENTRY','REAL_MONEY_PAYOUT','LICENSED_PAYMENT_PROVIDER','PUBLISHER_COMPLIANCE','LEGAL_APPROVAL','TAX_POLICY']);boolean(dto.isEnabled);
  if(dto.evidenceReference!==undefined)text(dto.evidenceReference,256);if(dto.policyVersion!==undefined)text(dto.policyVersion);
}
export function validatePublisher(input:unknown):void {
  const dto=strictFields(input,['gameId','commercialTournamentAllowed','brandingUsageAllowed','broadcastAllowed','publisherApprovalRequired','isApproved','policyVersion','approvalReference'],['gameId','commercialTournamentAllowed','brandingUsageAllowed','broadcastAllowed','publisherApprovalRequired','isApproved','policyVersion']);
  uuid(dto.gameId);text(dto.policyVersion);
  for(const field of ['commercialTournamentAllowed','brandingUsageAllowed','broadcastAllowed','publisherApprovalRequired','isApproved'])boolean(dto[field]);
  if(dto.isApproved===true||dto.approvalReference!==undefined)text(dto.approvalReference,256);
}
