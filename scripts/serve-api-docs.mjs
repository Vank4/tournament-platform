import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {swaggerUI} from '../tools/api-tooling/index.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const assets=new Map([
 ['/swagger-ui.css',[resolve(swaggerUI.getAbsoluteFSPath(),'swagger-ui.css'),'text/css']],
 ['/swagger-ui-bundle.js',[resolve(swaggerUI.getAbsoluteFSPath(),'swagger-ui-bundle.js'),'text/javascript']],
 ['/swagger-ui-standalone-preset.js',[resolve(swaggerUI.getAbsoluteFSPath(),'swagger-ui-standalone-preset.js'),'text/javascript']],
 ['/openapi.local.json',[resolve(root,'docs/api/generated/openapi.local.json'),'application/json']],
 ['/openapi.approved.yaml',[resolve(root,'docs/api/openapi.yaml'),'application/yaml']],
 ['/catalog.json',[resolve(root,'docs/api/generated/catalog.json'),'application/json']],
 ['/http-coverage.json',[resolve(root,'docs/api/generated/http-coverage.json'),'application/json']],
]);
export const docsHtml=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Tournament API — LOCAL ONLY</title><link rel="stylesheet" href="/swagger-ui.css"><body><p>LOCAL draft contracts, not production approval. Blocked/unimplemented APIs are excluded. <a href="/catalog.json">Full integration inventory and exclusions</a>. Try it out is disabled; use the typed SDK with your own session.</p><div id="swagger-ui"></div><script src="/swagger-ui-bundle.js"></script><script src="/swagger-ui-standalone-preset.js"></script><script src="/init.js"></script></body></html>`;
export const initScript=`SwaggerUIBundle({urls:[{url:'/openapi.local.json',name:'LOCAL integration — experimental'},{url:'/openapi.approved.yaml',name:'Approved bootstrap ONLY'}],dom_id:'#swagger-ui',presets:[SwaggerUIBundle.presets.apis,SwaggerUIStandalonePreset],layout:'StandaloneLayout',deepLinking:true,filter:true,displayOperationId:true,persistAuthorization:false,validatorUrl:null,supportedSubmitMethods:[],queryConfigEnabled:false});`;
export function createDocsServer(){return http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 try{let body,type;if(path==='/'){body=docsHtml;type='text/html';}else if(path==='/init.js'){body=initScript;type='text/javascript';}else{const entry=assets.get(path);if(!entry){res.writeHead(404);res.end();return;}body=await readFile(entry[0]);type=entry[1];}
  res.setHeader('Content-Type',type+'; charset=utf-8');res.writeHead(200);res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(503);res.end('Generate API artifacts first.');}
 });}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const port=Number(process.env.API_DOCS_PORT??3300);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid API_DOCS_PORT');
 const server=createDocsServer();server.on('error',()=>{console.error('Cannot start API docs; check API_DOCS_PORT ownership.');process.exitCode=1;});server.listen(port,'127.0.0.1',()=>console.log(`Local Swagger UI: http://127.0.0.1:${port} (read-only, no CDN)`));
}
