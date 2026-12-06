const base=new URL(process.env.FRONTEND_API_URL??'http://127.0.0.1:3000/api/v1');
const origin=process.env.FRONTEND_ORIGIN??'http://127.0.0.1:4200';
if(base.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||base.username||base.password||base.search||base.hash||!/^\/api\/v1\/?$/.test(base.pathname))throw new Error('Expected local /api/v1 API address');
const o=new URL(origin);if(o.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(o.hostname)||o.origin!==origin)throw new Error('Expected exact local frontend origin');
try{
 for(const path of ['/live','/ready']){const response=await fetch(base.toString().replace(/\/$/,'')+path,{signal:AbortSignal.timeout(5000),redirect:'error'}),data=await response.json();
  if(!response.ok||path==='/ready'&&(data.data?.postgres!=='ok'||data.data?.redis!=='ok'))throw new Error(path+' dependency/schema check failed');console.log('OK '+path);
 }
 const preflight=await fetch(base.toString().replace(/\/$/,'')+'/users/me',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,idempotency-key'},signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!preflight.ok||preflight.headers.get('access-control-allow-origin')!==origin)throw new Error('CORS preflight failed; check exact local origin and restart local API');console.log('OK local browser CORS; no credentials or mutations sent.');
}catch(error){console.error(error instanceof Error&&['/live dependency/schema check failed','/ready dependency/schema check failed','CORS preflight failed; check exact local origin and restart local API'].includes(error.message)?error.message:'Local API unavailable; verify dev:api and dependencies.');process.exitCode=1;}
