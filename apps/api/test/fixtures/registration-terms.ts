import {randomUUID,createHash} from 'node:crypto';
import type {QueueTermsDocument} from '../../src/modules/tournament/domain/queue-terms-document.js';

/** Synthetic TEST ONLY content, never a production policy seed. */
export function termsFixture(now=Date.now()):QueueTermsDocument {
  const iso=(offset:number)=>new Date(now+offset).toISOString();
  const legal='TEST FIXTURE ONLY — not legal advice or reviewed terms';
  return {snapshot_id:randomUUID(),queue_id:randomUUID(),instance_id:randomUUID(),slot_id:randomUUID(),version:'test-only-v1',published_at:iso(-1000),
    mode:'SANDBOX',currency:'FAKE_V',config_revision:1,legal_document_id:randomUUID(),legal_content_hash:createHash('sha256').update(legal).digest('hex'),legal_content:legal,
    game:{game_id:randomUUID(),game_mode_id:randomUUID(),game_mode_rule_version:'test-rule',server:'TEST',identifier_policy_version:'test-identifier',required_verification:'NONE',verification_policy_version:null},
    pricing:{policy_version:'test-pricing',required_entries:2,roster_size:1,fee_v:'10',expected_gross_v:'20',prize_v:'16',platform_v:'2',operator_v:'2'},
    scheduling:{policy_version:'test-schedule',duration_mode:'FIXED_SESSION',opens_at:iso(-60000),final_lock_at:iso(3600000),starts_at:iso(7200000),player_busy_from:iso(6000000),player_busy_until:iso(10800000)},
    no_show:{policy_version:'test-no-show',disclosure:'TEST forfeit/refund disclosure',team_entry_fee_v:'10',additional_penalty_per_responsible_player_v:'0',refund_content:'TEST refund only',appeal_content:'TEST appeal only',excused_system_game_fault_content:'TEST fault only',unpaid_restriction_content:'TEST unpaid only',penalty_surplus_destination:'PLATFORM_REVENUE',operator_controls_amount:false},
    rules:[{rule_type:'TEST_QUEUE_RULE',version:'test-v1',content_hash:'a'.repeat(64)}]};
}
