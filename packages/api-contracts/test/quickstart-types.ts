import {createTournamentClient} from '../src/index.js';
/** Type-check the documented example without issuing requests. */
async function quickstart(email:string,password:string){
 let accessToken:string|undefined;
 const api=createTournamentClient({baseUrl:process.env.NEXT_PUBLIC_API_BASE_URL,getAccessToken:()=>accessToken});
 const login=await api.POST('/auth/login',{body:{email,password}});if(!login.data)throw new Error('Login failed');accessToken=login.data.data.access_token;
 const profile=await api.GET('/users/me');
 const initialized=await api.POST('/wallet',{params:{header:{'Idempotency-Key':crypto.randomUUID()}},body:{}});
 const balance=await api.GET('/wallet');return {profile,initialized,balance};
}
void quickstart;
