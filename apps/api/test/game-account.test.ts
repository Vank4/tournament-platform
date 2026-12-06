import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {GameAccountCommands,type GameAccountRepository} from '../src/modules/game/application/game-account-commands.js';
import {assertGameUid,normalizeIgn,type GameAccount} from '../src/modules/game/domain/game-account.js';
import {createGameAccountFields,updateGameAccountFields,idempotencyKey} from '../src/modules/game/infrastructure/local-game-account-service.js';

test('Game identity validation is bounded, case-preserving, Unicode-normalized and never a game password',()=>{
  assert.equal(normalizeIgn('  Nguyê\u0303n  '),'Nguyễn');
  for(const value of ['', ' ', 'a'.repeat(65),'name\nnext','name\u200b','\ud800'])assert.throws(()=>normalizeIgn(value));
  assertGameUid('00123','DECIMAL');assertGameUid('AbC_12-3','ASCII_TOKEN');
  for(const uid of [' 123','123 ','１２３','abc','1'.repeat(33)])assert.throws(()=>assertGameUid(uid,'DECIMAL'));
  const body={game_id:randomUUID(),server:'LOCAL',uid:'123',ign:'Player'};
  assert.equal(createGameAccountFields(body).uid,'123');
  for(const extra of [{user_id:randomUUID()},{verified:true},{verification_state:'VERIFIED'},{password:'private'},{created_at:new Date().toISOString()}])assert.throws(()=>createGameAccountFields({...body,...extra}));
  assert.throws(()=>updateGameAccountFields({ign:'Other',expected_revision:1,uid:'456'}));
  assert.throws(()=>updateGameAccountFields({ign:'Other',expected_revision:'1'}));
  for(const key of [undefined,'','a'.repeat(129),'contains space','\n'])assert.throws(()=>idempotencyKey(key));
});

function fixture() {
  const clock=new Date('2026-10-13T00:00:00Z'),actor=randomUUID(),id=randomUUID(),gameId=randomUUID();
  let saved:GameAccount|undefined;
  const effects:Array<{action:string;account:GameAccount}>=[];
  const repository:GameAccountRepository={
    policy:async()=>({version:'v1',kind:'DECIMAL'}),
    insert:async a=>{saved=a;},owned:async(account,owner)=>saved?.id===account&&saved.ownerId===owner?saved:undefined,
    updateIgn:async(account,owner,ign,revision,now)=>saved&&saved.id===account&&saved.ownerId===owner&&saved.revision===revision?(saved={...saved,ign,revision:revision+1,updatedAt:now}):undefined,
  };
  const commands=new GameAccountCommands(repository,{audit:async(action,account)=>{effects.push({action,account});}},{now:()=>clock},{newId:()=>id});
  return {commands,repository,actor,id,gameId,clock,effects,saved:()=>saved};
}
test('GameAccount create uses server IDs/time, stores ownership and returns a non-PII unverified receipt',async()=>{
  const f=fixture();const receipt=await f.commands.create(f.actor,{gameId:f.gameId,server:'LOCAL',uid:'123',ign:' Name '});
  assert.deepEqual(receipt,{id:f.id,revision:1,verification_state:'UNVERIFIED'});
  assert.equal(f.saved()!.ownerId,f.actor);assert.equal(f.saved()!.createdAt,f.clock);
  assert.equal(f.saved()!.ign,'Name');assert.equal(f.saved()!.policyVersion,'v1');
  assert.equal(f.effects.length,1);assert.equal(f.effects[0]!.action,'GAME_ACCOUNT_CREATED');
});
test('Missing policy or invalid UID cannot persist an account or audit',async()=>{
  const f=fixture(),input={gameId:f.gameId,server:'LOCAL',uid:'ABC',ign:'Name'};
  await assert.rejects(f.commands.create(f.actor,input),{kind:'INVALID_IDENTIFIER'});
  f.repository.policy=async()=>undefined;
  await assert.rejects(f.commands.create(f.actor,input),{kind:'CONFIG_UNAVAILABLE'});
  assert.equal(f.saved(),undefined);assert.equal(f.effects.length,0);
});
test('Only owned current revision may change IGN; no identity tuple or verification change',async()=>{
  const f=fixture();await f.commands.create(f.actor,{gameId:f.gameId,server:'LOCAL',uid:'123',ign:'Name'});
  await assert.rejects(f.commands.update(randomUUID(),f.id,{ign:'Other',expectedRevision:1}),{kind:'NOT_FOUND'});
  await assert.rejects(f.commands.update(f.actor,f.id,{ign:'Other',expectedRevision:2}),{kind:'REVISION_CONFLICT'});
  const before={...f.saved()!};const receipt=await f.commands.update(f.actor,f.id,{ign:'New name',expectedRevision:1});
  assert.equal(receipt.revision,2);assert.equal(receipt.verification_state,'UNVERIFIED');
  for(const key of ['id','ownerId','gameId','server','uid','policyVersion','createdAt'] as const)assert.equal(f.saved()![key],before[key]);
  assert.equal(f.effects[1]!.action,'GAME_ACCOUNT_IGN_UPDATED');
});
