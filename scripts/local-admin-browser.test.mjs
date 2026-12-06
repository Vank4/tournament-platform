import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {mkdirSync} from 'node:fs';
import {once} from 'node:events';
import pg from 'pg';
import * as argon2 from 'argon2';
import * as OTPAuth from 'otpauth';
import {chromium} from '@playwright/test';
import {Test} from '@nestjs/testing';
import {AppModule} from '../apps/api/src/app.module.ts';
import {HttpExceptionFilter} from '../apps/api/src/shared/errors/http-exception.filter.ts';
import {LocalAuthService} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.ts';
import {encryptAdminSecret} from '../apps/api/src/modules/identity/infrastructure/local-admin-secret.ts';

test('Chrome real Admin UI: MFA, draft preview/edit/publish, immutable history and logout',{
  skip:process.env.RUN_LOCAL_ADMIN_BROWSER!=='1',timeout:60000,
},async()=>{
  assert.ok(new URL(process.env.MIGRATION_DATABASE_URL).pathname.endsWith('_test'));
  assert.ok(new URL(process.env.DATABASE_URL).pathname.endsWith('_test'));
  process.env.NODE_ENV='test';process.env.AUTH_LOCAL_ENABLED='true';process.env.AUTH_LOCAL_SIGNING_KEY=randomBytes(32).toString('hex');process.env.REDIS_URL='redis://127.0.0.1:6379';
  const owner=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL});
  let app,next,browser;
  try {
    await owner.connect();
    const id=randomUUID(),email=`ui-${id}@example.com`,password=randomBytes(24).toString('hex');
    const otp=new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:new OTPAuth.Secret({size:20})});
    await owner.query(`INSERT INTO identity.user_account(id,canonical_email,email,username,email_verified_at,status) VALUES ($1,$2,$2,'ui_admin',now(),'ACTIVE')`,[id,email]);
    await owner.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)',[id,await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1})]);
    await owner.query('INSERT INTO identity.local_rules_admin(user_id,secret_cipher) VALUES ($1,$2)',[id,encryptAdminSecret(otp.secret.base32,id)]);
    const module=await Test.createTestingModule({imports:[AppModule]}).compile();
    app=module.createNestApplication({logger:false});app.setGlobalPrefix('api/v1');app.useGlobalFilters(new HttpExceptionFilter());
    const auth=app.get(LocalAuthService),limit=auth.limit.bind(auth);auth.limit=(action,ip)=>limit(action,`${id}:${ip}`);
    await app.listen(0,'127.0.0.1');
    const apiPort=app.getHttpServer().address().port;
    const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
    const origin=`http://127.0.0.1:${port}`;
    next=spawn(process.execPath,[fileURLToPath(new URL('../node_modules/next/dist/bin/next',import.meta.url)),'start','-H','127.0.0.1','-p',String(port)],{
      cwd:fileURLToPath(new URL('../apps/admin_web/',import.meta.url)),windowsHide:true,stdio:['ignore','pipe','pipe'],
      env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,NODE_ENV:'production',LOCAL_RULES_API_URL:`http://127.0.0.1:${apiPort}/api/v1`},
    });
    next.stdout.on('data',()=>{});next.stderr.on('data',()=>{});
    for(let attempt=0;attempt<40;attempt++) {const up=await fetch(`${origin}/rules`).catch(()=>null);if(up?.ok)break;assert.equal(next.exitCode,null);await new Promise(r=>setTimeout(r,250));}
    browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    const consoleErrors=[],statuses=[];page.on('pageerror',error=>consoleErrors.push(error.message));
    page.on('response',async r=>{if(new URL(r.url()).pathname.startsWith('/api/rules-admin/'))statuses.push({path:new URL(r.url()).pathname,status:r.status(),...(r.status()>=400?{error:(await r.json().catch(()=>({}))).error?.message}:{})});});
    await page.goto(`${origin}/rules`);
    await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Mật khẩu',{exact:true}).fill(password);await page.getByLabel('Mã xác thực MFA').fill(otp.generate());
    await page.getByRole('button',{name:'Đăng nhập và xác minh MFA'}).click();
    await page.getByRole('button',{name:'Đăng xuất',exact:true}).waitFor({timeout:7000}).catch(async()=>{mkdirSync('.cache',{recursive:true});await page.screenshot({path:'.cache/admin-rules-failure.png'});throw new Error(`Login UI failed: ${JSON.stringify(statuses)}; ${await page.getByRole('alert').first().textContent({timeout:1000}).catch(()=> 'No alert')}; ${consoleErrors.join(';')}`);});
    assert.equal(await page.evaluate(()=>localStorage.length),0,'No token stored in localStorage');
    const version=`ui-${randomUUID()}`,content='TEST ONLY – không phải nội quy pháp lý.\nĐiều 1: Chơi công bằng.\n<script>alert("unsafe")</script>';
    await page.getByLabel('Loại nội quy').selectOption('OPERATOR_CODE_OF_CONDUCT');
    await page.getByLabel('Phiên bản',{exact:true}).fill(version);await page.getByLabel('Nội dung (').fill(content);
    await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Đã lưu bản nháp'}).waitFor();
    await page.getByRole('button',{name:'Xem trước',exact:true}).click();
    assert.equal(await page.locator('article pre').textContent(),content,'Raw text preview, no HTML execution');
    assert.equal(await page.getByRole('button',{name:'Xuất bản phiên bản',exact:true}).isEnabled(),false);
    await page.getByLabel('Nội dung (').fill(content+'\nĐiều 2: Tôn trọng đối thủ.');
    await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Đã lưu bản nháp'}).waitFor();
    await page.getByLabel('Lý do / mã yêu cầu thay đổi').fill('Browser test review');
    await page.getByLabel('Đã duyệt nội dung').check();
    // Isolated HTTP suite already scheduled this type; use a later future time.
    const effective=new Date(Date.now()+2*86400000);effective.setSeconds(0,0);
    const local=new Date(effective.getTime()-effective.getTimezoneOffset()*60000).toISOString().slice(0,16);
    await page.getByLabel('Hiệu lực từ').fill(local);
    await page.getByRole('button',{name:'Xuất bản phiên bản',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Đã xuất bản phiên bản mới'}).waitFor();
    assert.equal(await page.getByLabel('Nội dung (').isDisabled(),true);
    const saved=(await owner.query('SELECT content FROM identity.rule_document_content WHERE rule_type=$1 AND rule_version=$2',['OPERATOR_CODE_OF_CONDUCT',version])).rows[0];
    assert.equal(saved.content,content+'\nĐiều 2: Tôn trọng đối thủ.');
    assert.deepEqual(consoleErrors,[]);
    mkdirSync('.cache',{recursive:true});
    await page.screenshot({path:'.cache/admin-rules-desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'No horizontal overflow at mobile width');
    await page.screenshot({path:'.cache/admin-rules-mobile.png',fullPage:true});
    await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();
    await page.getByRole('button',{name:'Đăng nhập và xác minh MFA'}).waitFor();
    assert.equal((await fetch(`${origin}/api/rules-admin/drafts`,{headers:{Origin:'https://untrusted.example'}})).status,403);
    assert.equal((await fetch(`${origin}/api/rules-admin/unallowed`,{method:'POST',headers:{Origin:origin}})).status,404);
  } finally {
    await browser?.close();
    if(next&&next.exitCode===null){const stopped=once(next,'exit');next.kill();await stopped;}
    await app?.close();await owner.end();
  }
});
