import {NextRequest,NextResponse} from 'next/server';

const fixed:Record<string,string>={login:'auth/login',mfa:'admin/auth/step-up',logout:'auth/logout',drafts:'admin/rules/drafts',versions:'admin/rules/versions'};
async function proxy(request:NextRequest,context:{params:Promise<{path:string[]}>}) {
  const {path}=await context.params;
  const name=path.join('/');
  const id=/^drafts\/([a-f0-9-]{36})(\/publish)?$/i.exec(name);
  const target=fixed[name]??(id?`admin/rules/drafts/${id[1]}${id[2]??''}`:undefined);
  const allowed=name==='drafts'?['GET','POST']:name==='versions'?['GET']:id?(id[2]?['POST']:['PATCH']):['POST'];
  const headers={'Cache-Control':'no-store'};
  if (!target || !allowed.includes(request.method)) return NextResponse.json({error:{message:'Not found'}},{status:404,headers});
  // Only same-origin requests; no configurable remote forwarding target.
  const origin=request.headers.get('origin');
  const host=request.headers.get('host')??'';
  // Next's internal request URL can use localhost while the browser uses 127.0.0.1.
  // Validate the actual Host against loopback, then compare the complete origin.
  const localHost=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host);
  if (!localHost || (origin!==`http://${host}` && !(request.method==='GET' && !origin && request.headers.get('sec-fetch-site')==='same-origin')) || request.headers.get('sec-fetch-site')==='cross-site') return NextResponse.json({error:{message:'Origin denied'}},{status:403,headers});
  const configured=process.env.LOCAL_RULES_API_URL??'http://127.0.0.1:3000/api/v1';
  const base=new URL(configured);
  if (base.protocol!=='http:' || !['127.0.0.1','localhost','[::1]'].includes(base.hostname) || base.username || base.password || base.search || base.hash) return NextResponse.json({error:{message:'Local API configuration invalid'}},{status:503,headers});
  try {
    const body=request.method==='GET'?undefined:await request.text();
    if (body && Buffer.byteLength(body)>90000) return NextResponse.json({error:{message:'Request too large'}},{status:413,headers});
    const upstream=await fetch(`${base.toString().replace(/\/$/,'')}/${target}`,{method:request.method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json',...(request.headers.get('authorization')?{Authorization:request.headers.get('authorization')!}:{})},body});
    return new NextResponse(await upstream.text(),{status:upstream.status,headers:{...headers,'Content-Type':'application/json'}});
  } catch {return NextResponse.json({error:{message:'API local không kết nối được. Kiểm tra dev:api và Redis.'}},{status:503,headers});}
}
export {proxy as GET,proxy as POST,proxy as PATCH};
