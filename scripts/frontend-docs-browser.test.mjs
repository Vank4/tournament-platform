import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from '@playwright/test';
import {createDocsServer} from './serve-api-docs.mjs';
test('Swagger renders local/approved profiles with no mutation control or external requests',{
 skip:process.env.RUN_FRONTEND_DOCS_BROWSER!=='1',timeout:45000,
},async t=>{
 const server=createDocsServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||undefined,headless:true});t.after(()=>browser.close());
 const page=await browser.newPage(),base='http://127.0.0.1:'+server.address().port,remote=[];
 page.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))remote.push(r.url());});
 await page.goto(base);await page.locator('.opblock').first().waitFor();assert.equal(await page.locator('.opblock').count(),98);
 await page.locator('.opblock-summary').first().click();assert.equal(await page.getByRole('button',{name:/try it out/i}).count(),0);
 await page.locator('.download-url-wrapper select').selectOption({label:'Approved bootstrap ONLY'});
 await page.waitForFunction(()=>document.querySelectorAll('.opblock').length===3);assert.equal(await page.locator('.opblock').count(),3);assert.deepEqual(remote,[]);
});
