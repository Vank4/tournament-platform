import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {INT64_MAX,exactAmount,validateJournal,type SandboxJournal} from '../src/modules/wallet/domain/sandbox-journal.js';
import {emptyWalletBody,ledgerCursor} from '../src/modules/wallet/infrastructure/local-wallet-service.js';
import {SandboxLedgerPort} from '../src/modules/wallet/infrastructure/sandbox-ledger-port.js';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {AppModule} from '../src/app.module.js';
import {HttpExceptionFilter} from '../src/shared/errors/http-exception.filter.js';
import {PostSandboxJournal} from '../src/modules/wallet/application/post-sandbox-journal.js';
test('Sandbox amounts preserve integers above JS safe range and reject float/coercion/overflow',()=>{
  assert.equal(exactAmount('9007199254740993'),9007199254740993n);assert.equal(exactAmount(INT64_MAX.toString()),INT64_MAX);
  for(const value of ['0','-1','1.5','1e3','01',' 1',(INT64_MAX+1n).toString()])assert.throws(()=>exactAmount(value));
  assert.throws(()=>exactAmount(1 as any));
});
test('Sandbox journal validates exactly balanced bounded lines without framework or floating point',()=>{
  const journal:SandboxJournal={reference:randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
    {accountId:randomUUID(),bucket:'AVAILABLE',direction:'DEBIT',amountV:'9007199254740993'},
    {accountId:randomUUID(),bucket:'HELD',direction:'CREDIT',amountV:'9007199254740993'},
  ]};
  validateJournal(journal);
  assert.throws(()=>validateJournal({...journal,lines:[journal.lines[0]!]}));
  assert.throws(()=>validateJournal({...journal,lines:journal.lines.map((l,i)=>({...l,amountV:i?'1':l.amountV}))}));
  assert.throws(()=>validateJournal({...journal,lines:Array(102).fill(journal.lines[0])}));
  assert.throws(()=>validateJournal({...journal,purpose:'TOP_UP' as any}));
});
test('Wallet initialization accepts no client financial/ownership fields; cursor is exact and bounded',()=>{
  emptyWalletBody({});
  for(const body of [null,[],{amount_v:'100'},{user_id:randomUUID()},{currency:'VND'},{balance:'1'}])assert.throws(()=>emptyWalletBody(body));
  assert.equal(ledgerCursor({}),undefined);assert.equal(ledgerCursor({cursor:INT64_MAX.toString()}),INT64_MAX.toString());
  for(const q of [{user_id:randomUUID()},{cursor:'0'},{cursor:'1e3'},{cursor:['1']},{cursor:(INT64_MAX+1n).toString()}])assert.throws(()=>ledgerCursor(q));
});
test('Sandbox application audits only first posting and propagates effect failures to outer transaction',async()=>{
  const id=randomUUID(),journal:SandboxJournal={reference:randomUUID(),purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
    {accountId:randomUUID(),bucket:'AVAILABLE',direction:'DEBIT',amountV:'1'},
    {accountId:randomUUID(),bucket:'HELD',direction:'CREDIT',amountV:'1'},
  ]};let audits=0,created=true;
  const command=new PostSandboxJournal({postOnce:async()=>({id,created}),audit:async()=>{audits++;}});
  assert.deepEqual(await command.execute(journal),{id});created=false;await command.execute(journal);assert.equal(audits,1);
  await assert.rejects(new PostSandboxJournal({postOnce:async()=>({id,created:true}),audit:async()=>{throw new Error('Effect failure');}}).execute(journal),/Effect failure/);
});
test('Internal sandbox ledger rejects off and production before touching SQL',async()=>{
  const previous={...process.env};let calls=0;
  const tx={query:async()=>{calls++;throw new Error('SQL must not execute');}};
  const journal:SandboxJournal={reference:randomUUID(),purpose:'SANDBOX_TEST_FUNDING',lines:[]};
  try {
    delete process.env.AUTH_LOCAL_ENABLED;
    await assert.rejects(new SandboxLedgerPort().postWithin(tx as any,{} as any,randomUUID(),randomUUID(),journal),/disabled/);
    process.env.AUTH_LOCAL_ENABLED='true';process.env.NODE_ENV='production';
    await assert.rejects(new SandboxLedgerPort().postWithin(tx as any,{} as any,randomUUID(),randomUUID(),journal),/development\/test/);
    assert.equal(calls,0);
  }finally{process.env=previous;}
});
test('Fake Wallet HTTP is disabled by default and never exposes client balance mutation',async()=>{
  const previous=process.env.AUTH_LOCAL_ENABLED;delete process.env.AUTH_LOCAL_ENABLED;
  const module=await Test.createTestingModule({imports:[AppModule]}).compile(),app=module.createNestApplication({logger:false});
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  try {
    await app.init();
    const server = app.getHttpServer();
    for (const path of ['/api/v1/wallet', '/api/v1/wallet/ledger']) {
      const res = await request(server).get(path);
      assert.equal(res.status, 404);
      assert.equal(res.headers['cache-control'], 'no-store');
    }
    const postRes = await request(server).post('/api/v1/wallet').send({ amount_v: '999' });
    assert.equal(postRes.status, 404);
    assert.equal(postRes.headers['cache-control'], 'no-store');
  } finally {
    await app.close();
    if (previous !== undefined) process.env.AUTH_LOCAL_ENABLED = previous;
  }
});
