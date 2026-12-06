import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {draftFields,publishFields,LocalAdminRulesService} from '../src/modules/identity/infrastructure/local-admin-rules-service.js';
import {encryptAdminSecret,decryptAdminSecret} from '../src/modules/identity/infrastructure/local-admin-secret.js';
import {LocalAuthService} from '../src/modules/identity/infrastructure/local-auth-service.js';
test('Admin rule validation rejects actor injection, invalid revisions, oversized UTF8 and backdated date shapes',()=>{
  const body={rule_type:'COMMUNITY_RULES',rule_version:'v1',content:'Nội quy'};
  assert.equal(draftFields(body).content,body.content);
  for(const invalid of [{...body,actor_id:randomUUID()},{...body,content:' '},{...body,content:'ệ'.repeat(21000)},{...body,expected_revision:1}])assert.throws(()=>draftFields(invalid));
  assert.throws(()=>draftFields(body,true));
  assert.equal(draftFields({...body,expected_revision:2},true).revision,2);
  for(const invalid of [{expected_revision:1},{expected_revision:0,reason:'test'},{expected_revision:1,reason:'test',effective_from:'2026-02-31T00:00:00Z'},{expected_revision:1,reason:'test',effective_from:'2026-10-13'},{expected_revision:1,reason:'test',required:false}])assert.throws(()=>publishFields(invalid));
  assert.equal(publishFields({expected_revision:1,reason:'Approved'}).reason,'Approved');
});
test('Local Admin encryption authenticates ciphertext and binds it to the account',()=>{
  const env={...process.env};
  try{process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');
    const id=randomUUID(),secret='BASE32TEST';const cipher=encryptAdminSecret(secret,id);
    assert.equal(decryptAdminSecret(cipher,id),secret);assert.equal(cipher.includes(secret),false);
    assert.throws(()=>decryptAdminSecret(cipher,randomUUID()));assert.throws(()=>decryptAdminSecret((cipher[0]==='0'?'1':'0')+cipher.slice(1),id));
  }finally{process.env=env;}
});
test('Admin Rules remains disabled without explicit local mode',async()=>{
  const previous=process.env.AUTH_LOCAL_ENABLED;delete process.env.AUTH_LOCAL_ENABLED;
  const auth=new LocalAuthService();const service=new LocalAdminRulesService(auth);
  try{await assert.rejects(service.list(undefined),{status:404});}finally{if(previous!==undefined)process.env.AUTH_LOCAL_ENABLED=previous;await auth.onModuleDestroy();}
});
