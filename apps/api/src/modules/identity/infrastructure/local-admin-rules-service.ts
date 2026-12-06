import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as OTPAuth from 'otpauth';
import { LocalAuthService, fields, hashToken } from './local-auth-service.js';
import { decryptAdminSecret } from './local-admin-secret.js';
import { ruleTypes } from './local-rules-service.js';
import type { FoundationStore, Transaction } from '../../../infrastructure/persistence/foundation-store.js';

export function draftFields(body: unknown, update = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
  const data = body as Record<string,unknown>;
  const { expected_revision, ...text } = data;
  if (update ? !Number.isSafeInteger(expected_revision) || Number(expected_revision)<1 : Object.hasOwn(data,'expected_revision')) throw new BadRequestException();
  const v = fields(text,{rule_type:[1,64],rule_version:[1,128],content:[1,60000]});
  if (!ruleTypes.includes(v.rule_type as typeof ruleTypes[number]) || !v.content!.trim() || Buffer.byteLength(v.content!,'utf8')>60000 || !v.rule_version!.trim()) throw new BadRequestException();
  return { type:v.rule_type!,version:v.rule_version!,content:v.content!,revision:Number(expected_revision) };
}
export function publishFields(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
  const v = body as Record<string,unknown>;
  if (Object.keys(v).some(k=>!['expected_revision','effective_from','reason'].includes(k)) || !Number.isSafeInteger(v.expected_revision) || Number(v.expected_revision)<1 || typeof v.reason!=='string' || !v.reason.trim() || v.reason.length>500) throw new BadRequestException();
  if (v.effective_from !== undefined && (typeof v.effective_from !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v.effective_from) || !Number.isFinite(Date.parse(v.effective_from)))) throw new BadRequestException();
  if (typeof v.effective_from==='string') {
    const [year,month,day]=v.effective_from.slice(0,10).split('-').map(Number);
    if (month!<1 || month!>12 || day!<1 || day!>new Date(Date.UTC(year!,month!,0)).getUTCDate()) throw new BadRequestException();
  }
  return { revision:Number(v.expected_revision),effective:v.effective_from as string|undefined,reason:v.reason.trim() };
}
type Draft = { id:string; rule_type:string; rule_version:string; content:string; revision:number; published_at:Date|null; effective_from:Date|null; updated_at:Date };
const projection = 'id,rule_type,rule_version,content,revision,published_at,effective_from,updated_at';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
@Injectable()
export class LocalAdminRulesService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService) {}
  private async audit(tx:Transaction,store:FoundationStore,actor:string,action:string,id:string,correlation:string,metadata:Record<string,unknown>={}) {
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action,resourceType:'RULE',resourceId:id,correlationId:correlation,metadata});
  }
  private async grant(tx:Transaction,actor:string) {
    const active = (await tx.query('SELECT 1 FROM identity.user_account WHERE id=$1 AND status=\'ACTIVE\'',[actor])).rowCount;
    const row = (await tx.query<{secret_cipher:string;last_step:string}>(
      'SELECT secret_cipher,last_step FROM identity.local_rules_admin WHERE user_id=$1 AND revoked_at IS NULL FOR UPDATE',[actor])).rows[0];
    if (!active || !row) throw new ForbiddenException('Admin permission required');
    return row;
  }
  async stepUp(authorization:string|undefined,body:unknown,correlation:string) {
    const {code} = fields(body,{code:[6,6]});
    if (!/^\d{6}$/.test(code!)) throw new BadRequestException();
    return this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{
      const grant = await this.grant(tx,actor);
      const now = (await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now.getTime();
      const totp = new OTPAuth.TOTP({algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(decryptAdminSecret(grant.secret_cipher,actor))});
      const delta = totp.validate({token:code!,timestamp:now,window:1});
      const step = Math.floor(now/30000)+(delta??0);
      if (delta===null || step<=Number(grant.last_step)) throw new ForbiddenException('MFA invalid or already used');
      await tx.query('UPDATE identity.local_rules_admin SET last_step=$2 WHERE user_id=$1',[actor,step]);
      const proof = await tx.query(`INSERT INTO identity.local_admin_session(session_id,verified_until) VALUES ($1,clock_timestamp()+interval '15 minutes')
        ON CONFLICT(session_id) DO UPDATE SET verified_until=EXCLUDED.verified_until RETURNING verified_until`,[sid]);
      await this.audit(tx,store,actor,'LOCAL_ADMIN_MFA_VERIFIED',sid,correlation);
      return {capability:'RULES_ADMIN',verified_until:proof.rows[0]!.verified_until};
    });
  }
  private run<T>(authorization:string|undefined,work:(tx:Transaction,actor:string,store:FoundationStore)=>Promise<T>) {
    return this.auth.withSessionActor(authorization,async(tx,actor,store,sid)=>{
      await this.grant(tx,actor);
      if (!(await tx.query('SELECT 1 FROM identity.local_admin_session WHERE session_id=$1 AND verified_until>clock_timestamp()',[sid])).rowCount) throw new ForbiddenException('Fresh Admin MFA required');
      return work(tx,actor,store);
    });
  }
  list(authorization:string|undefined) {
    return this.run(authorization,async(tx)=> (await tx.query(`SELECT ${projection} FROM identity.rule_draft ORDER BY updated_at DESC LIMIT 100`)).rows);
  }
  versions(authorization:string|undefined) {
    return this.run(authorization,async(tx)=>(await tx.query(`SELECT d.rule_type,d.version AS rule_version,d.content_hash,d.effective_from,d.required,c.content
      FROM identity.rule_document d LEFT JOIN identity.rule_document_content c ON c.rule_type=d.rule_type AND c.rule_version=d.version
      ORDER BY d.effective_from DESC,d.rule_type LIMIT 100`)).rows);
  }
  create(authorization:string|undefined,input:ReturnType<typeof draftFields>,correlation:string) {
    return this.run(authorization,async(tx,actor,store)=>{
      const id=randomUUID();
      const row=(await tx.query(`INSERT INTO identity.rule_draft(id,rule_type,rule_version,content,created_by,updated_by)
        VALUES ($1,$2,$3,$4,$5,$5) RETURNING ${projection}`,[id,input.type,input.version,input.content,actor])).rows[0];
      await this.audit(tx,store,actor,'LOCAL_RULE_DRAFT_CREATED',id,correlation);
      return row;
    });
  }
  update(authorization:string|undefined,id:string,input:ReturnType<typeof draftFields>,correlation:string) {
    if (!uuid.test(id)) throw new BadRequestException();
    return this.run(authorization,async(tx,actor,store)=>{
      const result=await tx.query(`UPDATE identity.rule_draft SET rule_type=$2,rule_version=$3,content=$4,revision=revision+1,updated_by=$5,updated_at=clock_timestamp()
        WHERE id=$1 AND revision=$6 AND published_at IS NULL RETURNING ${projection}`,[id,input.type,input.version,input.content,actor,input.revision]);
      if (!result.rowCount) throw new ConflictException('Draft changed or already published; reload');
      await this.audit(tx,store,actor,'LOCAL_RULE_DRAFT_UPDATED',id,correlation);
      return result.rows[0];
    });
  }
  publish(authorization:string|undefined,id:string,input:ReturnType<typeof publishFields>,correlation:string) {
    if (!uuid.test(id)) throw new BadRequestException();
    return this.run(authorization,async(tx,actor,store)=>{
      const draft=(await tx.query<Draft>(`SELECT ${projection} FROM identity.rule_draft WHERE id=$1 FOR UPDATE`,[id])).rows[0];
      if (!draft) throw new NotFoundException();
      if (draft.revision!==input.revision) throw new ConflictException('Draft changed; reload');
      if (draft.published_at) {
        if (input.effective && new Date(input.effective).getTime()!==draft.effective_from!.getTime()) throw new ConflictException('Published effective time cannot change');
        return draft; // Retry is safe; no duplicate audit/version.
      }
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('identity-rule:' || $1::text,0))",[draft.rule_type]);
      const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
      const effective=input.effective?new Date(input.effective):now;
      if (effective<now) throw new BadRequestException('Cannot backdate publication');
      const collision=await tx.query(`SELECT 1 FROM identity.rule_document WHERE rule_type=$1 AND (version=$2 OR effective_from>=$3)`,[draft.rule_type,draft.rule_version,effective]);
      if (collision.rowCount) throw new ConflictException('Version exists or effective time must follow all published versions');
      const hash=hashToken(draft.content);
      await tx.query(`INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES ($1,$2,$3,$4,$5,true)`,
        [draft.rule_type,draft.rule_version,effective,`local-admin-draft:${id}`,hash]);
      await tx.query(`INSERT INTO identity.rule_document_content(rule_type,rule_version,content_hash,content) VALUES ($1,$2,$3,$4)`,[draft.rule_type,draft.rule_version,hash,draft.content]);
      const result=await tx.query(`UPDATE identity.rule_draft SET published_at=clock_timestamp(),effective_from=$2,updated_by=$3,updated_at=clock_timestamp() WHERE id=$1 RETURNING ${projection}`,[id,effective,actor]);
      await this.audit(tx,store,actor,'LOCAL_RULE_PUBLISHED',id,correlation,{rule_type:draft.rule_type,rule_version:draft.rule_version,content_hash:hash,effective_from:effective.toISOString(),revision:draft.revision,reason:input.reason});
      return result.rows[0];
    });
  }
}
