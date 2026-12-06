import 'reflect-metadata';
import {randomUUID} from 'node:crypto';
import {NestFactory} from '@nestjs/core';
import {AppModule} from '../apps/api/src/app.module.js';
import {loadEnvironment} from '../apps/api/src/infrastructure/config/load-environment.js';
import {validateLocalAuth} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.js';
import {AbsenceReviewService} from '../apps/api/src/modules/tournament/infrastructure/absence-review-service.js';

// Explicit one-shot local job, never an always-on scheduler, adjudicator or financial worker.
loadEnvironment();
const args=process.argv.slice(2);
if(args.length!==1||args[0]!=='--confirm-local-notifications')throw new Error('Explicit --confirm-local-notifications required');
validateLocalAuth(process.env);
const target=new URL(process.env.DATABASE_URL??'invalid:');
if(process.env.AUTH_LOCAL_ENABLED!=='true'||!['development','test'].includes(process.env.NODE_ENV??'')||!['127.0.0.1','localhost'].includes(target.hostname)||!target.pathname.endsWith('_test')||target.username!=='tournament_runtime')throw new Error('Reviewed local runtime *_test database required; persistent tournament is not allowed');
const app=await NestFactory.createApplicationContext(AppModule,{logger:false});
try{
 const result=await app.get(AbsenceReviewService).runDueBatch(randomUUID());
 const jobs=result.items as Array<{status:string;requested?:number;delivered?:number;failed?:number}>;
 console.log(JSON.stringify({scope:'local-test-one-shot',instances:jobs.length,job_failures:jobs.filter(j=>j.status==='FAILED').length,requested:jobs.reduce((n,j)=>n+(j.requested??0),0),in_app_delivered:jobs.reduce((n,j)=>n+(j.delivered??0),0),push_failed:jobs.reduce((n,j)=>n+(j.failed??0),0),registration_gate:'CLOSED',player_fault_gate:'CLOSED_NO_PUSH_TRANSPORT'}));
 if(jobs.some(j=>j.status==='FAILED'))process.exitCode=1;
}catch{console.error('Local critical-notification job failed; no provider or financial authority enabled');process.exitCode=1;}finally{await app.close();}
