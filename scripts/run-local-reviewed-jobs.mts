import 'reflect-metadata';
import {setTimeout} from 'node:timers/promises';
import {NestFactory} from '@nestjs/core';
import {AppModule} from '../apps/api/src/app.module.js';
import {loadEnvironment} from '../apps/api/src/infrastructure/config/load-environment.js';
import {validateLocalAuth} from '../apps/api/src/modules/identity/infrastructure/local-auth-service.js';
import {DurableCommandQueue} from '../apps/api/src/infrastructure/persistence/durable-command-queue.js';
import {ProviderDeliveryService} from '../apps/api/src/modules/notification/infrastructure/provider-delivery-service.js';
import {FinalResultEffectsService} from '../apps/api/src/modules/tournament/application/final-result-effects-service.js';
import {TournamentDeadlineService} from '../apps/api/src/modules/tournament/application/tournament-deadline-service.js';

loadEnvironment();
const args=process.argv.slice(2);
if(args.length!==1||!['--once','--watch'].includes(args[0]!))throw new Error('Explicit --once or --watch required');
validateLocalAuth(process.env);
const target=new URL(process.env.DATABASE_URL??'invalid:');
if(process.env.AUTH_LOCAL_ENABLED!=='true'||!['development','test'].includes(process.env.NODE_ENV??'')||!['127.0.0.1','localhost'].includes(target.hostname)||!target.pathname.endsWith('_test')||target.username!=='tournament_runtime')throw new Error('Local runtime *_test database required; persistent tournament is not allowed');
const app=await NestFactory.createApplicationContext(AppModule,{logger:false});
let stopping=false;const stop=()=>{stopping=true;};process.on('SIGINT',stop);process.on('SIGTERM',stop);
try{
 const jobs=app.get(DurableCommandQueue),notifications=app.get(ProviderDeliveryService),results=app.get(FinalResultEffectsService),deadlines=app.get(TournamentDeadlineService);
 do{
  await deadlines.discover();
  const receipt=await jobs.runOne({SEND_NOTIFICATION:j=>notifications.send(j),PROCESS_NOTIFICATION_RECEIPT:j=>notifications.process(j),FINAL_RESULT_EFFECTS:async j=>{await results.consume(j.scope_id);},FINAL_LOCK_DEADLINE:j=>deadlines.execute(j),READINESS_DEADLINE:j=>deadlines.execute(j),ABSENCE_DEADLINE:j=>deadlines.execute(j)});
  console.log(JSON.stringify({scope:'local-reviewed-jobs',...receipt}));
  if(args[0]==='--once'||stopping)break;
  await setTimeout(1000);
 }while(!stopping);
}catch{console.error('Local reviewed command runner failed');process.exitCode=1;}
finally{process.off('SIGINT',stop);process.off('SIGTERM',stop);await app.close();}
