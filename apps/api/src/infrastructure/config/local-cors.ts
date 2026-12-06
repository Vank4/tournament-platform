/** Local browser integration only. CORS is not authentication or a production policy. */
export function localCorsOptions(env:NodeJS.ProcessEnv){
 if(env.AUTH_LOCAL_ENABLED!=='true'||!['development','test'].includes(env.NODE_ENV??''))return undefined;
 const configured=env.LOCAL_FRONTEND_ORIGINS??'http://127.0.0.1:4100,http://localhost:4100,http://127.0.0.1:4200,http://localhost:4200,http://127.0.0.1:4300,http://localhost:4300';
 const origins=configured.split(',').map(s=>s.trim()).filter(Boolean);if(origins.length>16)throw new Error('Invalid LOCAL_FRONTEND_ORIGINS');
 for(const origin of origins){let u;try{u=new URL(origin);}catch{throw new Error('Invalid LOCAL_FRONTEND_ORIGINS');}
  if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.origin!==origin||u.username||u.password)throw new Error('LOCAL_FRONTEND_ORIGINS must contain exact loopback HTTP origins');
 }
 return {origin:origins,credentials:false,methods:['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization','Idempotency-Key','X-Request-Id','X-Correlation-Id'],exposedHeaders:['X-Request-Id','X-Correlation-Id'],maxAge:600};
}
