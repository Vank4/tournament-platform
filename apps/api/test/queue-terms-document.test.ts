import assert from 'node:assert/strict';
import test from 'node:test';
import {queueTermsDocument,type QueueTermsDocument} from '../src/modules/tournament/domain/queue-terms-document.js';
import {termsFixture} from './fixtures/registration-terms.js';

test('CCR-015 complete terms validate without authorizing or mutating input',()=>{
  const terms=termsFixture(),before=structuredClone(terms);assert.equal(queueTermsDocument(terms),terms);assert.deepEqual(terms,before);
});
const invalid:Array<[string,(d:QueueTermsDocument)=>void]>=[
  ['missing legal content',d=>{delete (d as Partial<QueueTermsDocument>).legal_content;}],
  ['unknown authority claim',d=>{Object.assign(d,{approved:true});}],
  ['nested extra property',d=>{Object.assign(d.game,{verified:true});}],
  ['blank refund text',d=>{d.no_show.refund_content=' ';}],
  ['non-NFC text',d=>{d.legal_content='e\u0301';}],
  ['real money',d=>{(d as any).currency='VND';}],
  ['overflow V',d=>{d.pricing.fee_v='9223372036854775808';}],
  ['pricing conservation',d=>{d.pricing.prize_v='17';}],
  ['float amounts',d=>{d.pricing.fee_v='10.0';}],
  ['missing verification policy',d=>{d.game.required_verification='PROVIDER_VERIFIED';}],
  ['unnecessary verification proof',d=>{d.game.verification_policy_version='spoofed';}],
  ['wrong no-show team fee',d=>{d.no_show.team_entry_fee_v='20';}],
  ['wrong additional penalty',d=>{d.no_show.additional_penalty_per_responsible_player_v='10';}],
  ['Operator controls penalty',d=>{(d.no_show as any).operator_controls_amount=true;}],
  ['publication after deadline',d=>{d.published_at=d.scheduling.final_lock_at;}],
  ['invalid busy window',d=>{d.scheduling.player_busy_until=d.scheduling.player_busy_from;}],
  ['timezone not canonical UTC',d=>{d.scheduling.opens_at='2026-10-21T12:00:00+07:00';}],
  ['empty rules',d=>{d.rules=[];}],
  ['duplicate rule types',d=>{d.rules.push({...d.rules[0]!});}],
  ['malformed rule hash',d=>{d.rules[0]!.content_hash='bad';}],
  ['zero config revision',d=>{d.config_revision=0;}],
];
for(const[name,change]of invalid)test(`CCR-015 persisted terms reject ${name}`,()=>{const d=termsFixture();change(d);assert.throws(()=>queueTermsDocument(d));});
