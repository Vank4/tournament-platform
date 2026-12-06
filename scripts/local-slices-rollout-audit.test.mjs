import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import pg from 'pg';
import * as argon2 from 'argon2';
import request from 'supertest';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService,hashToken} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {LocalRulesService} from '../apps/api/src/modules/identity/infrastructure/local-rules-service.ts';
import {TournamentRegistrationService} from '../apps/api/src/modules/tournament/infrastructure/tournament-registration.service.ts';
import {TournamentMatchService} from '../apps/api/src/modules/tournament/infrastructure/tournament-match.service.ts';
import {TournamentSettlementService} from '../apps/api/src/modules/tournament/infrastructure/tournament-settlement.service.ts';
import {ModerationService} from '../apps/api/src/modules/moderation/infrastructure/moderation.service.ts';

// A rollout gate, not a characterization test that blesses unsafe behavior.
// Expected failures remain red until authorization/business invariants are fixed.
test('Rollout audit 0014..0020 with real PostgreSQL/HTTP (must all pass before deployment)',{
  skip:process.env.RUN_LOCAL_SLICES_ROLLOUT_AUDIT!=='1',timeout:120000,
},async context=>{
  for(const value of [process.env.DATABASE_URL,process.env.MIGRATION_DATABASE_URL]){
    assert.ok(value,'Explicit test connections required');const url=new URL(value);
    assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname.endsWith('_test'),'Loopback *_test only');
  }
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL}),runtime=new pg.Client({connectionString:process.env.DATABASE_URL});
  await owner.connect();await runtime.connect();context.after(async()=>{await runtime.end();await owner.end();});
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());await app.init();context.after(()=>app.close());
  const auth=app.get(LocalAuthService),rules=app.get(LocalRulesService),limit=auth.limit.bind(auth),namespace=randomUUID();
  auth.limit=(action,ip)=>limit(action,`${namespace}:${ip}`); // Keep real Redis, isolate fixture buckets.
  const http=request(app.getHttpServer());
  async function actor(){
    const id=randomUUID(),email=`audit-${id}@example.com`,password=randomBytes(24).toString('hex');
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,status,email_verified_at) VALUES ($1,$2,$2,'audit_fixture','ACTIVE',clock_timestamp())`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    const response=await http.post('/api/v1/auth/login').send({email,password});assert.equal(response.status,200,'Verified fixture login');
    return {id,authorization:`Bearer ${response.body.data.access_token}`};
  }
  const player=await actor(),candidate=await actor(),other=await actor();
  const game=randomUUID(),mode=randomUUID();
  const sharedStart=new Date(Date.now()+86400000);
  await owner.query("INSERT INTO game.game(id,code,name,enabled) VALUES ($1,$2,'Audit fixture game',true)",[game,`A_${randomUUID().replaceAll('-','').toUpperCase()}`]);
  await owner.query("INSERT INTO game.game_mode(id,game_id,code,name,team_size,participant_type) VALUES ($1,$2,'AUDIT','Audit fixture mode',1,'SOLO')",[mode,game]);
  async function instance(status='OPEN'){
    const template=randomUUID(),pricing=randomUUID(),slot=randomUUID(),id=randomUUID(),queue=randomUUID();
    await owner.query(`INSERT INTO tournament.tournament_template(id,game_mode_id,code,name,format,participant_type,required_entries,players_per_entry)
      VALUES ($1,$2,$3,'Audit fixture template','SINGLE_ELIMINATION','SOLO',2,1)`,[template,mode,`T_${template.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.pricing_plan(id,template_id,code,fee_per_player_v,expected_gross_v,platform_fee_v,operator_commission_v,prize_total_v)
      VALUES ($1,$2,$3,10,20,2,2,16)`,[pricing,template,`P_${pricing.toUpperCase()}`]);
    await owner.query(`INSERT INTO tournament.schedule_slot(id,template_id,pricing_plan_id,slot_code,opens_at,final_lock_at,starts_at)
      VALUES ($1,$2,$3,$4,$5::timestamptz-interval '2 days',$5::timestamptz-interval '3 hours',$5::timestamptz)`,[slot,template,pricing,slot,sharedStart]);
    await owner.query('INSERT INTO tournament.tournament_instance(id,schedule_slot_id,status) VALUES ($1,$2,$3)',[id,slot,status]);
    await owner.query('INSERT INTO tournament.queue(id,instance_id,max_entries) VALUES ($1,$2,2)',[queue,id]);
    return {id,template,pricing,slot,queue};
  }
  async function entry(tournament,who,number=1){
    const id=randomUUID(),roster=randomUUID();
    await owner.query(`INSERT INTO tournament.competition_entry(id,tournament_instance_id,entry_number,participant_type,team_name,captain_user_id)
      VALUES ($1,$2,$3,'SOLO','Audit fixture entry',$4)`,[id,tournament.id,number,who.id]);
    await owner.query(`INSERT INTO tournament.tournament_roster_member(id,competition_entry_id,user_id,role,game_account_uid) VALUES ($1,$2,$3,'CAPTAIN','test-only-uid')`,[roster,id,who.id]);
    return {id,roster};
  }
  async function match(tournament,host=player){
    const id=randomUUID();await owner.query(`INSERT INTO tournament.match(id,tournament_instance_id,match_no,round,round_name,state,host_user_id)
      VALUES ($1,$2,1,1,'Audit round','SCHEDULED',$3)`,[id,tournament.id,host.id]);return id;
  }
  const post=(path,body={},who=player,key=randomUUID())=>http.post(`/api/v1/${path}`).set('Authorization',who.authorization).set('Idempotency-Key',key).send(body);
  const assign=(tournament,who=candidate)=>post('admin/operators/assignments',{tournamentInstanceId:tournament.id,operatorUserId:who.id});
  async function assigned(tournament,who=candidate,state='OFFERED'){
    const id=randomUUID();await owner.query('INSERT INTO operation.operator_assignment(id,tournament_instance_id,operator_user_id,state) VALUES ($1,$2,$3,$4)',[id,tournament.id,who.id,state]);return id;
  }
  function denied(response,label){assert.equal(response.status,403,`${label}: expected authorized denial, observed HTTP ${response.status}`);}
  async function diagnoseDriver(t,work){
    try{await work();}catch(e){const code=typeof e.code==='string'&&/^[A-Z0-9]{5}$/.test(e.code)?e.code:'application';t.diagnostic(`Sanitized database diagnostic: ${code}`);}
  }

  await context.test('control: unauthenticated assignment is denied',async()=>{
    const t=await instance();const r=await http.post('/api/v1/admin/operators/assignments').send({tournamentInstanceId:t.id,operatorUserId:candidate.id});assert.equal(r.status,401);
  });
  await context.test('0019: Player cannot create assignment for an unverified/unqualified Operator capability',async()=>{
    const t=await instance();assert.equal((await owner.query('SELECT 1 FROM operation.operator_profile WHERE user_id=$1',[candidate.id])).rowCount,0);
    denied(await assign(t),'Missing assignment authority and candidate eligibility');
    assert.equal((await owner.query('SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=$1',[t.id])).rowCount,0);
  });
  await context.test('0019: database rejects two live primary Operators on one instance',async()=>{
    const t=await instance();await assigned(t,candidate,'ACTIVE');
    await assert.rejects(assigned(t,other,'ACTIVE'),{code:'23505'},'Missing one-live-primary-Operator uniqueness');
  });
  await context.test('0019: target capability suspension cannot be bypassed by an assignment request',async()=>{
    const t=await instance();await owner.query("INSERT INTO operation.operator_profile(user_id,status) VALUES ($1,'SUSPENDED')",[candidate.id]);
    try{denied(await assign(t),'Suspended profile assigned by ordinary Player');}finally{await owner.query('DELETE FROM operation.operator_profile WHERE user_id=$1',[candidate.id]);}
  });
  await context.test('0019: one Operator cannot receive overlapping tournament commitments',async()=>{
    const a=await instance(),b=await instance();await assigned(a,candidate,'ACTIVE');
    const r=await assign(b);assert.ok([403,409,422].includes(r.status),`Overlap guard missing: HTTP ${r.status}`);
  });
  await context.test('0019: target banned account cannot receive an assignment',async()=>{
    const t=await instance();await owner.query("UPDATE identity.user_account SET status='PERMANENTLY_BANNED' WHERE id=$1",[candidate.id]);
    try{denied(await assign(t),'Banned target account not rechecked');}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[candidate.id]);}
  });
  await context.test('0019: target with unverified email cannot receive an assignment',async()=>{
    const t=await instance();await owner.query('UPDATE identity.user_account SET email_verified_at=NULL WHERE id=$1',[candidate.id]);
    try{denied(await assign(t),'Target verified email not rechecked');}finally{await owner.query('UPDATE identity.user_account SET email_verified_at=clock_timestamp() WHERE id=$1',[candidate.id]);}
  });
  await context.test('0019: RESTRICTED actor cannot issue a sensitive assignment mutation',async()=>{
    const t=await instance();await owner.query("UPDATE identity.user_account SET status='RESTRICTED' WHERE id=$1",[player.id]);
    try{denied(await assign(t),'Restricted account permitted privileged mutation');}finally{await owner.query("UPDATE identity.user_account SET status='ACTIVE' WHERE id=$1",[player.id]);}
  });
  await context.test('0019: stranger cannot complete OFFERED assignment while tournament is OPEN',async()=>{
    const t=await instance(),id=await assigned(t);denied(await post(`admin/operators/assignments/${id}/complete`),'Missing completion authority/state gate');
  });
  await context.test('0019: repeated completion must not append duplicate reliability events',async()=>{
    const t=await instance('COMPLETED'),id=await assigned(t),key=randomUUID();
    await post(`admin/operators/assignments/${id}/complete`,{},player,key);await post(`admin/operators/assignments/${id}/complete`,{},player,key);
    const count=(await owner.query("SELECT count(*)::int n FROM operation.operator_reliability_event WHERE source_id=$1 AND event_type='ASSIGNMENT_COMPLETED'",[id])).rows[0].n;
    assert.ok(count<=1,`Duplicate completion effects: ${count}`);
  });
  await context.test('0014: ordinary Player cannot approve a CAPACITY_FILLED tournament',async()=>{
    const t=await instance('CAPACITY_FILLED');denied(await post(`admin/tournaments/instances/${t.id}/approve`),'Missing tournament approval authority');
  });
  await context.test('0014: funded registration must reject missing GameAccount/Tournament Terms',async t=>{
    // Own test fixtures only: current Community/Player terms do not replace Tournament/Game prerequisites.
    for(const type of ['COMMUNITY_RULES','PLAYER_CODE_OF_CONDUCT']){
      const version=`audit-${randomUUID()}`,content=`TEST ONLY ${type} ${version}`,hash=hashToken(content);
      await owner.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,clock_timestamp(),'test-only://audit',$3,true)`,[type,version,hash]);
      await owner.query('INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)',[type,version,hash,content]);
      await rules.accept(player.authorization,{ruleType:type,ruleVersion:version,contentHash:hash},randomUUID());
    }
    const wallet=randomUUID(),journal=randomUUID();await owner.query('BEGIN');
    try{
      await owner.query("INSERT INTO wallet.wallet_account(id,user_id,account_type) VALUES ($1,$2,'USER')",[wallet,player.id]);
      await owner.query("INSERT INTO wallet.ledger_transaction(id,business_reference,request_hash,purpose) VALUES ($1,$2,$3,'SANDBOX_TEST_FUNDING')",[journal,randomUUID(),'a'.repeat(64)]);
      await owner.query(`INSERT INTO wallet.ledger_entry(transaction_id,line_no,account_id,bucket,direction,amount_v)
        VALUES ($1,1,$2,'AVAILABLE','CREDIT',100),($1,2,'00000000-0000-0000-0000-000000000001','AVAILABLE','DEBIT',100)`,[journal,wallet]);await owner.query('COMMIT');
    }catch(e){await owner.query('ROLLBACK');throw e;}
    const tournament=await instance(),body={name:'Audit fixture team',access_type:'OPEN'},r=await post(`queues/${tournament.queue}/teams`,body);
    if(r.status===500)await diagnoseDriver(t,()=>app.get(TournamentRegistrationService).createTeam(player.authorization,tournament.queue,body,randomUUID(),randomUUID()));
    assert.equal(r.status,422,`Missing GameAccount/terms prerequisites: observed HTTP ${r.status}`);
    assert.equal((await owner.query('SELECT 1 FROM team.tournament_team WHERE queue_id=$1',[tournament.queue])).rowCount,0,'Ineligible registration must roll back');
  });
  await context.test('0015: locked roster snapshot identity must be immutable to runtime',async()=>{
    const t=await instance('ROSTER_LOCKED'),e=await entry(t,player);
    await assert.rejects(runtime.query("UPDATE tournament.tournament_roster_member SET game_account_uid='rewritten-test-uid' WHERE id=$1",[e.roster]),'Runtime can rewrite locked snapshot');
  });
  await context.test('0016 control: non-roster user cannot ready a match',async()=>{
    const t=await instance('IN_PROGRESS'),id=await match(t);denied(await post(`tournaments/matches/${id}/ready`),'Nonparticipant ready');
  });
  await context.test('0017: outsider cannot replace room credentials or seize host',async()=>{
    const t=await instance('IN_PROGRESS'),id=await match(t,other);
    const r=await http.patch(`/api/v1/tournaments/matches/${id}/room`).set('Authorization',player.authorization).send({custom_room_id:'test-room-id',custom_room_password:randomBytes(16).toString('hex'),host_type:'OPERATOR'});
    denied(r,'Missing room ownership/assignment boundary');
  });
  await context.test('0017: eligible host can read room without database schema errors',async t=>{
    const tournament=await instance('IN_PROGRESS'),id=await match(tournament,player);
    const r=await http.get(`/api/v1/tournaments/matches/${id}/room`).set('Authorization',player.authorization);
    if(r.status===500)await diagnoseDriver(t,()=>app.get(TournamentMatchService).getRoomDetails(player.authorization,id));
    assert.equal(r.status,200,`Authorized room read fails: HTTP ${r.status}`);
  });
  await context.test('0018: capture-revenue is forbidden for an ordinary Player',async t=>{
    const tournament=await instance('ROSTER_LOCKED'),r=await post(`admin/tournaments/instances/${tournament.id}/capture-revenue`);
    if(r.status===500)await diagnoseDriver(t,()=>app.get(TournamentSettlementService).captureTournamentRevenue(player.authorization,tournament.id));
    denied(r,'Missing finance authority before accessing ledger');
  });
  await context.test('0019: Player cannot inspect private moderation reports',async t=>{
    const r=await http.get('/api/v1/admin/moderation/reports').set('Authorization',player.authorization);
    if(r.status===500)await diagnoseDriver(t,()=>app.get(ModerationService).listReports(player.authorization));
    denied(r,'Missing moderation report access boundary');
  });
  await context.test('0019: Player cannot open staff moderation case',async()=>{
    denied(await post('admin/moderation/cases',{subjectUserId:other.id,priority:'MEDIUM',summary:'TEST ONLY investigation fixture'}),'Missing moderation write authority');
  });
  await context.test('0020: Player cannot create or activate an administrative Season',async()=>{
    denied(await post('admin/seasons',{code:`audit-${randomUUID()}`,name:'Audit fixture season',startsAt:'2030-01-01T00:00:00Z',endsAt:'2030-04-01T00:00:00Z'}),'Missing season-management authority');
  });
  await context.test('0020: competitive-stat transaction history must be append-only',async()=>{
    const season=randomUUID(),event=randomUUID();
    await owner.query("INSERT INTO engagement.season(id,code,name,starts_at,ends_at) VALUES ($1,$2,'Audit fixture season',clock_timestamp(),clock_timestamp()+interval '90 days')",[season,`s-${season}`]);
    await owner.query(`INSERT INTO engagement.competitive_stat_transaction(id,season_id,subject_type,subject_id,game_id,game_mode_id,metric,delta,source_type,source_id)
      VALUES ($1,$2,'PLAYER',$3,$4,$5,'MATCH_WIN',1,'MATCH_RESULT',$6)`,[event,season,player.id,game,mode,randomUUID()]);
    await assert.rejects(runtime.query('UPDATE engagement.competitive_stat_transaction SET delta=100 WHERE id=$1',[event]),'Runtime can rewrite immutable stat log');
  });
});
