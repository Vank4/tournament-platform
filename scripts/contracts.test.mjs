import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import YAML from 'yaml';

test('CCR026 future policy never defaults old terms, plan is not payout, caller stats routes excluded',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-walkover-distribution.json',import.meta.url),'utf8'));assert.equal(c.components.schemas.Policy.properties.eligibility.const,'PRESENT_ONLY_EXCLUDE_RESPONSIBLE');assert.equal(c.components.schemas.Receipt.properties.payout_authorized.const,false);assert.equal(c.components.schemas.Receipt.properties.financial_finality.const,false);
 const manifest=JSON.parse(await readFile(new URL('../docs/api/frontend-sources.json',import.meta.url),'utf8'));for(const path of ['/admin/seasons/match-outcome','/admin/seasons/tournament-outcome'])assert.ok(manifest.excluded['POST '+path]);
 const reviewed=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));assert.ok(reviewed.components.schemas.CreatePolicy.properties.exception_settlement_policy);assert.ok(!reviewed.components.schemas.CreatePolicy.required.includes('exception_settlement_policy'));
});

test('CCR025 finance uses empty staff/MFA source commands; collected never means full tournament finality',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-no-show-wallet.json',import.meta.url),'utf8'));assert.match(c.info.version,/draft-local/);assert.equal(Object.keys(c.paths).length,3);
 for(const p of Object.values(c.paths)){const op=p.post??p.get;assert.deepEqual(op['x-required-capabilities'],['FINANCE','TOURNAMENT_OPERATIONS']);assert.equal(op['x-mfa-required'],true);if(p.post)assert.deepEqual(p.post.requestBody.content['application/json'].schema.properties,{});}
 assert.equal(c.components.schemas.Summary.properties.financial_finality.const,false);assert.equal(c.components.schemas.Summary.properties.user_id,undefined);assert.equal(c.components.schemas.Summary.properties.base_collected_v.type,'string');
 const wallet=YAML.parse(await readFile(new URL('../docs/api/proposals/local-fake-wallet.yaml',import.meta.url),'utf8'));assert.ok(wallet.paths['/wallet/ledger'].get.responses['200'].content['application/json'].schema.allOf[1].properties.data.properties.entries.items.properties.purpose.enum.includes('SANDBOX_NO_SHOW_SETTLEMENT'));
});

test('CCR024 exposes only empty derived outcome command and never played-score/payment authority',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-no-show-outcome.json',import.meta.url),'utf8'));
 assert.match(c.info.version,/draft-local/);const p=c.paths['/operator/tournaments/instances/{id}/no-show-outcome'].post;assert.deepEqual(p.requestBody.content['application/json'].schema.properties,{});assert.equal(p.requestBody.content['application/json'].schema.additionalProperties,false);
 for(const field of ['played_match','add_match_win','add_win_streak','financial_effects_authorized'])assert.equal(c.components.schemas.Outcome.properties[field].const,false);
 assert.equal(c.components.schemas.Outcome.properties.score_a,undefined);assert.equal(c.components.schemas.Policy.properties.scope.const,'TWO_ENTRY_FINAL');
});

test('CCR023 distinguishes critical delivery/failure, independent review and closed downstream effects',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-absence-review.json',import.meta.url),'utf8'));
 assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);assert.equal(c.components.schemas.Policy.properties.critical_channels.minItems,2);assert.equal(c.components.schemas.Receipt.properties.financial_effects_authorized.const,false);assert.equal(c.components.schemas.Receipt.properties.result_effects_authorized.const,false);
 assert.equal(c.paths['/users/me/critical-notifications'].post,undefined);assert.equal(c.components.schemas.Proposal.properties.amount_v,undefined);assert.equal(c.components.schemas.Proposal.properties.push_delivered,undefined);
 assert.equal(c.components.schemas.Receipt.properties.rationale,undefined);assert.equal(c.paths['/admin/tournaments/instances/{id}/absence-reviews/{review}/confirm'].post['x-mfa-required'],true);
});

test('CCR021 binds reviewed readiness before acceptance and never exposes proxy attendance/no-show actions',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-readiness.json',import.meta.url),'utf8'));
 assert.match(c.info.version,/draft-local/);assert.equal(c.paths['/tournaments/instances/{id}/check-in'],undefined);
 assert.equal(c.components.schemas.ResponseInput.oneOf[0].additionalProperties,false);assert.equal(c.components.schemas.Policy.properties.reminder_minutes_before_start.maxItems,8);
 const policy=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));assert.ok(policy.components.schemas.CreatePolicy.properties.readiness_policy);assert.ok(!policy.components.schemas.CreatePolicy.required.includes('readiness_policy'),'No implicit retrofit of older terms');
});

test('CCR019 private payment/scoped-sanction contract forbids client amounts/identity and keeps admission closed',async()=>{
 const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-participation-restrictions.json',import.meta.url),'utf8'));
 assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
 const p=c.paths['/users/me/penalty-obligations/{id}/payments'].post;
 assert.equal(p.requestBody.content['application/json'].schema.maxProperties,0);assert.ok(p.parameters.some(v=>v.$ref==='#/components/parameters/Key'));
 const scope=c.components.schemas.Scope;assert.equal(scope.additionalProperties,false);assert.equal(scope.oneOf.length,3);
 assert.deepEqual(c.paths['/admin/moderation/sanctions'].post['x-required-capabilities'],['MODERATION']);
 assert.equal(c.components.schemas.List.properties.items.maxItems,50);
 for(const k of ['user_id','source_ref','base_account_id','evidence','reason'])assert.equal(c.components.schemas.Obligation.properties[k],undefined);
 assert.equal(c.paths['/queues/{id}/teams'],undefined);assert.equal(c.paths['/users/me/penalty-obligations'].post,undefined);
});

test('Reviewed policy contract separates author/reviewer authority and forbids publishing caller prices',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);
  for(const path of ['/admin/tournaments/registration-policies','/admin/tournaments/registration-policies/{id}/approve','/admin/compliance/queue-terms']){
    assert.deepEqual(c.paths[path].post['x-required-capabilities'],['FINANCE','TOURNAMENT_OPERATIONS']);
    assert.ok(c.paths[path].post.parameters.some(p=>p.$ref==='#/components/parameters/Key'));
  }
  const input=c.components.schemas.CreatePolicy;assert.equal(input.additionalProperties,false);
  for(const field of ['user_id','approved','reviewer_id','fee_v','prize_v','published_at'])assert.equal(input.properties[field],undefined);
  assert.equal(input.properties.no_show.properties.operator_controls_amount,undefined);
  assert.equal(input.properties.scheduling.properties.final_lock_at,undefined);
});
test('Withdrawal contract is a session-owned empty command, not caller-controlled refunds or new admission',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));
  const op=c.paths['/teams/{id}/leave'].post,body=op.requestBody.content['application/json'].schema;
  assert.equal(body.additionalProperties,false);assert.equal(body.maxProperties,0);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  assert.equal(c.components.schemas.Withdrawal.properties.hold.oneOf[1].properties.status.const,'RELEASED');
  assert.equal(c.paths['/queues/{queueId}/teams'],undefined,'Staged transactions must not silently enable create/join');
});

test('Registration proposal binds account revision and exact queue terms, never client authority or implicit selection',async()=>{
  const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-registration.json',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  const selected=['game_account_id','game_account_revision','terms_snapshot_id','terms_hash'];
  assert.deepEqual(c.components.schemas.Selection.required,selected);
  for(const name of ['Selection','CreateTeam','JoinTeam','TermsAcceptanceInput']){
    const schema=c.components.schemas[name];assert.equal(schema.additionalProperties,false);
    for(const field of ['user_id','fee_v','uid','ign','verified','busy_from','eligible'])assert.equal(schema.properties[field],undefined);
  }
  assert.equal(c.components.schemas.CreateTeam.properties.password.writeOnly,true);
  assert.equal(c.components.schemas.Eligibility.properties.reservation_created.const,false);
  assert.equal(c.components.parameters.IdempotencyKey.required,true);
  assert.deepEqual(c.components.schemas.TermsAcceptanceInput.required,['terms_snapshot_id','terms_hash']);
  const publisher=c.components.schemas.PublishTerms;assert.equal(publisher.additionalProperties,false);
  assert.deepEqual(publisher.required,['queue_id','expected_config_revision','legal_document_id','legal_content_hash']);
  for(const field of ['entryFeeV','prizeTotalV','busy_from','user_id'])assert.equal(publisher.properties[field],undefined);
  const published=JSON.parse(JSON.stringify(YAML.parse(await readFile(new URL('../docs/api/openapi.yaml',import.meta.url),'utf8'))));
  assert.equal(published.paths['/queues/{queueId}/terms/acceptances'],undefined,'Proposal must not silently publish a new route');
});

test('Registration terms schema requires complete finance/schedule/no-show disclosures and private receipts',async()=>{
  const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-registration.json',import.meta.url),'utf8'));
  const terms=c.components.schemas.TermsDocument;
  for(const field of ['queue_id','instance_id','game','pricing','scheduling','no_show','rules','legal_content'])assert.ok(terms.required.includes(field));
  assert.equal(terms.properties.pricing.properties.fee_v.type,'string');
  assert.ok(terms.properties.scheduling.required.includes('player_busy_until'));
  assert.equal(terms.properties.no_show.properties.operator_controls_amount.const,false);
  const receipt=c.components.schemas.RegistrationReceipt;
  for(const field of ['password','uid','ign','provider_ref'])assert.equal(receipt.properties[field],undefined);
  assert.equal(c.paths['/queues/{queueId}/registration/eligibility'].post.parameters.some(p=>p.$ref==='#/components/parameters/IdempotencyKey'),false);
});

test('Privileged admin draft forbids simulated provider success and retains explicit mutation keys',async()=>{
  const c=JSON.parse(await readFile(new URL('../docs/api/proposals/local-privileged-admin.json',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  for(const path of ['/admin/events/templates','/admin/events/campaigns','/admin/compliance/gates','/admin/compliance/publishers']){
    const operation=c.paths[path].post;assert.ok(operation.parameters.some(p=>p.$ref==='#/components/parameters/IdempotencyKey'));
    assert.equal(operation.requestBody.content['application/json'].schema.additionalProperties,false);
  }
  assert.equal(c.paths['/admin/compliance/payouts'].post.responses['200'],undefined);
  assert.ok(c.paths['/admin/compliance/payouts'].post.responses['503']);
  assert.ok(c.paths['/compliance/webhooks/payment'].post.responses['503']);
  assert.equal(c.paths['/admin/staff/grant'],undefined);
});

test('Assignment contract requires independent staff MFA, strict bodies and idempotent receipts',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-assignment-hardening.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  const assign=c.paths['/admin/operators/assignments'].post;
  const input=assign.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties,false);assert.deepEqual(input.required,['tournamentInstanceId','operatorUserId']);
  assert.deepEqual(Object.keys(input.properties).sort(),['operatorUserId','tournamentInstanceId']);
  assert.equal(c.components.parameters.IdempotencyKey.required,true);
  const complete=c.paths['/admin/operators/assignments/{assignmentId}/complete'].post.requestBody.content['application/json'].schema;
  assert.equal(complete.additionalProperties,false);assert.equal(complete.maxProperties,0);
  assert.deepEqual(c.components.schemas.AssignmentReceipt.required,['id','state','revision']);
  assert.equal(c.paths['/admin/staff/grant'],undefined);
});

test('Qualification contract separates staff assessment from client/provider claims and immutable policy input',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-operator-qualification.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  const input=c.paths['/admin/operator/applications/{id}/qualification-attempts'].post.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties,false);assert.deepEqual(input.required,['game_id','mode_id','rule_version','score_bp','reason']);
  for(const field of ['user_id','passed','verified','expires_at','tier'])assert.equal(input.properties[field],undefined);
  const policy=c.paths['/admin/operator/qualification-policies'].post.requestBody.content['application/json'].schema;
  assert.equal(policy.additionalProperties,false);assert.equal(policy.properties.effective_from,undefined);
  assert.equal(c.paths['/operator/me/verification/callback'],undefined);
});

test('Operator onboarding contract cannot activate capability or accept injected verification/owner fields',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-operator-onboarding.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);assert.equal(Object.keys(c.paths).length,7);
  const input=c.paths['/operator/applications'].post.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties,false);assert.equal(input.maxProperties,0);
  const review=c.paths['/admin/operator/applications/{id}/review'].post.requestBody.content['application/json'].schema;
  assert.deepEqual(review.required,['action','reason','expected_revision']);assert.equal(review.additionalProperties,false);
  assert.equal(c.components.schemas.ApplicationReceipt.properties.can_receive_assignments.const,false);
  assert.equal(c.paths['/admin/operator/auth/grant'],undefined);
});

test('OpenAPI bootstrap is valid and versioned', async () => {
  const source = await readFile(new URL('../docs/api/openapi.yaml', import.meta.url), 'utf8');
  const document = YAML.parse(source);

  assert.match(document.openapi, /^3\./);
  assert.equal(document.info.title, 'Tournament Platform API');
  assert.ok(document.paths);
  assert.ok(document.components.schemas.ErrorEnvelope);
  assert.ok(document.paths['/health'].get);
});

test('local Rules contract uses verified session and rejects client actor/time fields', async () => {
  const rules = YAML.parse(await readFile(new URL('../docs/api/proposals/local-rules.yaml', import.meta.url), 'utf8'));
  assert.match(rules.info.version, /draft-local/);
  assert.deepEqual(rules.security, [{ bearerAuth:[] }]);
  const input = rules.paths['/users/me/rule-acceptances'].post.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties, false);
  assert.deepEqual(input.required, ['rule_type','rule_version','content_hash']);
  assert.equal(input.properties.user_id, undefined);
  assert.ok(rules.paths['/users/me/rule-acceptances'].post.responses['422']);
  assert.equal(rules.components.schemas.RuleDocument.properties.content.type, 'string');
});

test('local Admin rule contract requires MFA and revision while keeping grants private',async()=>{
  const contract=YAML.parse(await readFile(new URL('../docs/api/proposals/local-admin-rules.yaml',import.meta.url),'utf8'));
  assert.match(contract.info.version,/draft-local/);
  assert.deepEqual(contract.security,[{bearerAuth:[]}]);
  assert.equal(Object.keys(contract.paths).length,5);
  assert.equal(contract.paths['/admin/auth/grant'],undefined);
  const publish=contract.paths['/admin/rules/drafts/{id}/publish'].post.requestBody.content['application/json'].schema;
  assert.deepEqual(publish.required,['expected_revision','reason']);assert.equal(publish.additionalProperties,false);
  assert.equal(publish.properties.user_id,undefined);
  const patch=contract.paths['/admin/rules/drafts/{id}'].patch.requestBody.content['application/json'].schema;
  assert.ok(patch.required.includes('expected_revision'));
  assert.equal(contract.components.schemas.Content['x-max-utf8-bytes'],60000);
});

test('GameAccount local contract is session-owned, idempotent, unverified and forbids passwords/owner injection',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-game-accounts.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  const create=c.paths['/users/me/game-accounts'].post;
  const input=create.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties,false);assert.deepEqual(input.required,['game_id','server','uid','ign']);
  for(const field of ['user_id','owner_id','password','verification_state','verified'])assert.equal(input.properties[field],undefined);
  assert.equal(c.components.parameters.IdempotencyKey.required,true);
  assert.deepEqual(c.components.schemas.MutationReceipt.required,['id','revision','verification_state']);
  assert.equal(c.components.schemas.MutationReceipt.properties.uid,undefined);
  assert.equal(c.components.schemas.MutationReceipt.properties.verification_state.const,'UNVERIFIED');
  const patch=c.paths['/users/me/game-accounts/{id}'].patch.requestBody.content['application/json'].schema;
  assert.deepEqual(patch.required,['ign','expected_revision']);assert.equal(patch.additionalProperties,false);
});

test('Fake Wallet contract initializes without amounts and keeps all money exact/sandbox-only',async()=>{
  const c=YAML.parse(await readFile(new URL('../docs/api/proposals/local-fake-wallet.yaml',import.meta.url),'utf8'));
  assert.match(c.info.version,/draft-local/);assert.deepEqual(c.security,[{bearerAuth:[]}]);
  const input=c.paths['/wallet'].post.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties,false);assert.equal(input.maxProperties,0);
  assert.equal(c.components.schemas.Amount.type,'string');
  assert.equal(c.components.schemas.WalletReceipt.properties.currency.const,'FAKE_V');
  assert.equal(c.components.schemas.WalletReceipt.properties.mode.const,'SANDBOX');
  for(const path of ['/wallet/top-up','/wallet/withdraw','/wallet/transfer'])assert.equal(c.paths[path],undefined);
});

test('local Auth experiment stays separate and wraps token responses without signup tokens', async () => {
  const local = YAML.parse(await readFile(new URL('../docs/api/proposals/local-auth.yaml', import.meta.url), 'utf8'));
  assert.match(local.info.version, /draft-local/);
  assert.equal(Object.keys(local.paths).length, 8);
  assert.equal(local.paths['/auth/register'].post.responses['201'].$ref, '#/components/responses/Profile');
  assert.equal(local.components.responses.Tokens.content['application/json'].schema.$ref, '#/components/schemas/TokenEnvelope');
  assert.deepEqual(local.paths['/auth/logout-all'].post.security, [{ bearerAuth: [] }]);
  const verify = local.paths['/auth/verify-email'].post.requestBody.content['application/json'].schema;
  assert.deepEqual(verify.required, ['token']);
  assert.equal(verify.additionalProperties, false);
});

test('Identity rules proposal rejects actor-supplied acceptance metadata', async () => {
  const rules = YAML.parse(await readFile(new URL('../docs/api/proposals/int-001-rules.yaml', import.meta.url), 'utf8'));
  const input = rules.paths['/users/me/rule-acceptances'].post.requestBody.content['application/json'].schema;
  assert.equal(input.additionalProperties, false);
  assert.deepEqual(input.required, ['rule_type', 'rule_version', 'content_hash']);
  assert.equal(input.properties.user_id, undefined);
  assert.equal(input.properties.accepted_at, undefined);
  assert.ok(rules.paths['/auth/logout-all']);
  assert.ok(rules.paths['/auth/verify-email']);
});

test('event registry defines the shared envelope', async () => {
  const source = await readFile(new URL('../docs/events/event-registry.yaml', import.meta.url), 'utf8');
  const registry = YAML.parse(source);
  const required = new Set(registry.envelope.required);

  for (const field of [
    'event_id',
    'event_type',
    'event_version',
    'aggregate_id',
    'aggregate_version',
    'correlation_id',
    'data',
  ]) {
    assert.ok(required.has(field), `missing event envelope field: ${field}`);
  }
});

test('Lifecycle contract stays draft, session/staff/key bound and never opens admission',async()=>{
  const p=JSON.parse(await readFile(new URL('../docs/api/proposals/local-registration-lifecycle.json',import.meta.url),'utf8'));
  assert.match(p.info.version,/draft/);assert.deepEqual(p.security,[{bearerAuth:[]}]);
  assert.equal(Object.keys(p.paths).length,7);
  for(const [path,item] of Object.entries(p.paths)){
    assert.ok(path.startsWith('/admin/tournaments/instances/{id}/')||path==='/admin/tournaments/evaluate-windows');
    assert.ok(item.post.parameters.some(p=>p.$ref.endsWith('/Key')));
    assert.equal(item.post.requestBody.content['application/json'].schema.additionalProperties,false);
    assert.ok(item.post['x-required-capabilities'].includes('TOURNAMENT_OPERATIONS'));
  }
  assert.ok(p.paths['/admin/tournaments/instances/{id}/complete'].post['x-required-capabilities'].includes('FINANCE'));
  assert.equal(p.components.schemas.Receipt.properties.can_register.const,false);
});

test('Sandbox settlement stays sandbox/draft, rejects monetary overrides and binds fixed prize material',async()=>{
  const p=JSON.parse(await readFile(new URL('../docs/api/proposals/local-sandbox-settlement.json',import.meta.url),'utf8'));
  assert.match(p.info.version,/draft/);assert.deepEqual(p.security,[{bearerAuth:[]}]);assert.equal(Object.keys(p.paths).length,5);
  for(const item of Object.values(p.paths)){
    const op=item.post??item.get;assert.deepEqual(op['x-required-capabilities'],['FINANCE','TOURNAMENT_OPERATIONS']);
    if(item.post){assert.equal(op.requestBody.content['application/json'].schema.additionalProperties,false);assert.deepEqual(op.requestBody.content['application/json'].schema.properties,{});assert.ok(op.parameters.some(v=>v.$ref.endsWith('/Key')));}
  }
  assert.equal(p.components.schemas.SettlementPolicy.properties.split.const,'EQUAL_USER_ID_ASC');
  assert.equal(p.components.schemas.Receipt.properties.recipient_id,undefined);
  const reviewed=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));
  assert.equal(reviewed.components.schemas.CreatePolicy.properties.settlement_policy.additionalProperties,false);
  assert.equal(reviewed.components.schemas.CreatePolicy.properties.settlement_policy.properties.prize_positions,undefined);
});

test('CCR027 future finality policy is explicit 24h from delivered notice and creates no payout endpoint',async()=>{
 const p=JSON.parse(await readFile(new URL('../docs/api/proposals/local-exception-execution.json',import.meta.url),'utf8'));
 assert.match(p.info.version,/draft/);assert.deepEqual(p.paths,{});const s=p.components.schemas.FinalityPolicy;
 assert.equal(s.additionalProperties,false);assert.deepEqual(s.required,['policy_version','appeal_window_seconds','starts_at']);assert.equal(s.properties.appeal_window_seconds.const,86400);assert.equal(s.properties.starts_at.const,'DECISION_NOTIFICATION_DELIVERED');
 const reviewed=YAML.parse(await readFile(new URL('../docs/api/proposals/local-reviewed-registration.yaml',import.meta.url),'utf8'));
 assert.equal(reviewed.components.schemas.CreatePolicy.properties.walkover_finality_policy.$ref,'./local-exception-execution.json#/components/schemas/FinalityPolicy');assert.equal(reviewed.components.schemas.Material.required.includes('walkover_finality'),false,'Existing terms remain readable without new policy');
});
test('CCR028 distinguishes waived obligations and adjusted collections from money paid/collected',async()=>{
 const debt=JSON.parse(await readFile(new URL('../docs/api/proposals/local-participation-restrictions.json',import.meta.url),'utf8'));
 for(const name of ['Obligation','Detail']){const s=debt.components.schemas[name];assert.ok(s.properties.status.enum.includes('WAIVED'));assert.equal(s.properties.waived_v.type,'string');assert.equal(s.properties.refunded_v.type,'string');}
 const finance=JSON.parse(await readFile(new URL('../docs/api/proposals/local-no-show-wallet.json',import.meta.url),'utf8'));
 assert.ok(finance.components.schemas.Summary.properties.status.enum.includes('ADJUSTED'));assert.equal(finance.components.schemas.Summary.properties.base_transferred_v.type,'string');assert.equal(finance.components.schemas.Summary.properties.financial_finality.const,false);
});

test('Auth proposal stays draft and declares safe request boundaries', async () => {
  const source = await readFile(new URL('../docs/api/proposals/int-001-auth.yaml', import.meta.url), 'utf8');
  const proposal = YAML.parse(source);
  assert.match(proposal.info.version, /draft/);
  assert.deepEqual(Object.keys(proposal.paths).sort(), ['/auth/login', '/auth/refresh', '/auth/register', '/users/me']);
  assert.deepEqual(proposal.paths['/users/me'].get.security, [{ bearerAuth: [] }]);
  for (const name of ['RegisterRequest', 'LoginRequest']) {
    assert.equal(proposal.components.schemas[name].additionalProperties, false);
    assert.equal(proposal.components.schemas[name].properties.password.writeOnly, true);
  }
  assert.equal(proposal.components.responses.Tokens.headers['Cache-Control'].schema.const, 'no-store');
  const published = YAML.parse(await readFile(new URL('../docs/api/openapi.yaml', import.meta.url), 'utf8'));
  assert.equal(published.paths['/auth/login'], undefined, 'unapproved Auth must not be published');
});

test('Attendance stays draft, self-only and amount-free with private contact evidence',async()=>{
 const p=JSON.parse(await readFile(new URL('../docs/api/proposals/local-attendance.json',import.meta.url),'utf8'));
 assert.match(p.info.version,/draft/);assert.deepEqual(p.security,[{bearerAuth:[]}]);assert.equal(Object.keys(p.paths).length,4);
 const body=p.paths['/tournaments/instances/{id}/attendance/check-in'].post.requestBody.content['application/json'].schema;
 assert.equal(body.additionalProperties,false);assert.deepEqual(body.properties,{});
 assert.equal(p.components.schemas.Policy.properties.required_contact_attempts.const,3);
 assert.equal(p.components.schemas.ContactInput.properties.amount_v,undefined);assert.equal(p.components.schemas.Contact.properties.evidence_note,undefined);
 assert.equal(p.components.schemas.Board.properties.no_show_authorized.const,false);
});

