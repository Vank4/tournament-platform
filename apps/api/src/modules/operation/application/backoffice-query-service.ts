import {ForbiddenException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {BackofficeWalletQueryPort} from '../../wallet/application/backoffice-wallet-query-port.js';
import {BackofficeTournamentQueryPort} from '../../tournament/application/backoffice-tournament-query-port.js';
import {BackofficeOperationQueryPort} from './backoffice-operation-query-port.js';
import {OperatorLobbyPort} from './operator-lobby-port.js';
import {OperatorSanctionPort} from '../../moderation/application/operator-sanction-port.js';
import {AttendanceBoardPort} from '../../tournament/application/attendance-board-port.js';
import {BackofficeGameQueryPort} from '../../game/application/backoffice-game-query-port.js';
import {queryPage,noQuery} from '../../../shared/validation/query-page.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class BackofficeQueryService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,
 @Inject(BackofficeWalletQueryPort) private readonly wallet:BackofficeWalletQueryPort,
 @Inject(BackofficeTournamentQueryPort) private readonly tournaments:BackofficeTournamentQueryPort,
 @Inject(BackofficeOperationQueryPort) private readonly operations:BackofficeOperationQueryPort,
 @Inject(OperatorLobbyPort) private readonly lobby:OperatorLobbyPort,
 @Inject(OperatorSanctionPort) private readonly sanctions:OperatorSanctionPort,
 @Inject(AttendanceBoardPort) private readonly attendance:AttendanceBoardPort,
 @Inject(BackofficeGameQueryPort) private readonly games:BackofficeGameQueryPort){}
 private self<T>(authorization:string|undefined,work:(tx:Transaction,actor:string)=>Promise<T>){return this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.auth.requireVerifiedActiveActor(tx,actor);await this.operations.requireActiveWithin(tx,actor);if(await this.sanctions.blockedWithin(tx,actor))throw new ForbiddenException();return work(tx,actor);});}
 private async enrich(tx:Transaction,page:{items:Record<string,unknown>[];total:string;page:number;limit:number}){
 const ids=page.items.map(i=>String(i.id)),queues=page.items.flatMap(i=>typeof i.queueId==='string'?[i.queueId]:[]);
 const assignments=await this.operations.occupiedWithin(tx,ids),holds=await this.wallet.heldWithin(tx,queues),modes=await this.games.modesWithin(tx,page.items.map(i=>String(i.gameModeId)));
 for(const item of page.items){item.game=modes.find(m=>m.id===item.gameModeId)?.game??null;const assigned=assignments.filter(a=>a.instance_id===item.id);item.operators=await Promise.all(assigned.map(async a=>({id:a.operator_user_id,name:await this.auth.displayNameWithin(tx,a.operator_user_id),state:a.state})));item.totalEscrowHeld=holds.find(h=>h.queue_id===item.queueId)?.amount??'0';}
 return page;
 }
 instances(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query,'status');return this.auth.withStaffActor(auth,'TOURNAMENT_OPERATIONS',async tx=>this.enrich(tx,await this.tournaments.instancesWithin(tx,p)));}
 ledger(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query,'referenceType',50);return this.auth.withStaffActor(auth,'FINANCE',tx=>this.wallet.ledgerWithin(tx,p));}
 operators(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query);return this.auth.withStaffActor(auth,'OPERATOR_ASSIGNMENT',async tx=>{const result=await this.operations.directoryWithin(tx,p);for(const item of result.items){item.name=await this.auth.displayNameWithin(tx,String(item.id));item.certifications??=[];}return result;});}
 metrics(auth:string|undefined,query:Record<string,unknown>){noQuery(query);return this.auth.withSessionActor(auth,async(tx,actor,_store,sid)=>{
  const caps=await this.auth.staffCapabilitiesWithin(tx,actor,sid,['TOURNAMENT_OPERATIONS','FINANCE','MODERATION','OPERATOR_ASSIGNMENT','AUDIT']);
  const canOps=caps.includes('TOURNAMENT_OPERATIONS');
  const canFinance=caps.includes('FINANCE');
  const canMod=caps.includes('MODERATION');
  const canOpReview=caps.includes('OPERATOR_ASSIGNMENT');
  const tMetrics=canOps?await this.tournaments.metricsWithin(tx):null;
  const allocation=canOps?await this.tournaments.allocationWithin(tx):[];
  const modes=allocation.length>0?await this.games.modesWithin(tx,allocation.map(a=>a.mode_id)):[];
  const grouped=new Map<string,{gameId:string;name:string;tournaments:bigint}>();
  for(const row of allocation){const mode=modes.find(m=>m.id===row.mode_id);if(mode){const item=grouped.get(mode.game_id)??{gameId:mode.game_id,name:mode.game,tournaments:0n};item.tournaments+=BigInt(row.count);grouped.set(mode.game_id,item);}}
  const total=[...grouped.values()].reduce((n,r)=>n+r.tournaments,0n),gameAllocation=[...grouped.values()].sort((a,b)=>a.gameId.localeCompare(b.gameId)).map(r=>({...r,tournaments:r.tournaments.toString(),pct:total===0n?0:Number(r.tournaments*10000n/total)/100}));
  const prizeBreakdown=canOps?await this.tournaments.prizeBreakdownWithin(tx):null;
  const funnelCounts=canOps?await this.tournaments.funnelWithin(tx):null;
  const escrowHeldV=canFinance?await this.wallet.totalHeldWithin(tx):null;
  const ledgerHealth=canFinance?await this.wallet.ledgerHealthWithin(tx):null;
  const recentLedger=canFinance?await this.wallet.recentLedgerSummaryWithin(tx,12):[];
  const pendingPayoutGroups=canFinance?await this.wallet.pendingPayoutGroupsWithin(tx,6):[];
  const pendingApprovalRows=canOps?await this.tournaments.pendingApprovalsSummaryWithin(tx,6):[];
  const openDisputeRows=(canOps||canMod)?await this.tournaments.openDisputesSummaryWithin(tx,6):[];
  const pendingSanctions=canMod?await this.sanctions.pendingSanctionsWithin(tx,6):{count:0,items:[]};
  const pendingApps=canOpReview?await this.operations.pendingApplicationsWithin(tx,6):{count:0,items:[]};
  const userGrowth=await this.operations.userGrowthStatsWithin(tx);
  const cashflow=canFinance?await this.wallet.cashflowSeriesWithin(tx):null;
  const operatorWorkforce=(canOps||canOpReview)?await this.operations.workforceStatsWithin(tx):null;
  const moderationHealth=canMod?await this.sanctions.moderationHealthWithin(tx):null;
  const enrichedGameAllocation=gameAllocation.map(g=>({...g,linkedAccounts:userGrowth.linkedByGame.find(l=>l.gameId===g.gameId)?.linkedAccounts??0}));
  const attentionQueue:Array<{rawId:string;displayCode:string;category:'DEPOSIT_SLA_24H'|'TOURNAMENT_APPROVAL'|'DISPUTE_L2'|'MAKER_CHECKER_BAN'|'OPERATOR_APPLICATION'|'PAYOUT_BATCH';group:'FINANCE'|'TOURNAMENT'|'MODERATION';priorityRank:number;priorityTone:'danger'|'warning'|'gold'|'info';priorityLabel:string;title:string;subtitle:string;createdAt:string;targetTab:string;targetSubTab:string;meta:Record<string,string>}>=[];
  for(const d of ledgerHealth?.pendingDepositItems??[]){
   attentionQueue.push({rawId:d.rawId,displayCode:`DEP-${d.rawId.slice(0,6).toUpperCase()}`,category:'DEPOSIT_SLA_24H',group:'FINANCE',priorityRank:1,priorityTone:'danger',priorityLabel:'NẠP V • SLA 24H',title:`Đơn nạp ${Number(d.amountV||0).toLocaleString()} V chờ đối soát sao kê`,subtitle:d.bankRefCode?`Mã CK: ${d.bankRefCode} • Đối chiếu sao kê thủ công tại Tài Chính`:'Chờ kiểm tra sao kê ngân hàng & cộng ví thủ công',createdAt:d.createdAt,targetTab:'finance',targetSubTab:'deposits',meta:{amountV:d.amountV,bankRefCode:d.bankRefCode||'—'}});
  }
  for(const s of pendingSanctions.items){
   attentionQueue.push({rawId:s.rawId,displayCode:`SANC-${s.rawId.slice(0,6).toUpperCase()}`,category:'MAKER_CHECKER_BAN',group:'MODERATION',priorityRank:2,priorityTone:'danger',priorityLabel:'DUYỆT KÉP KHÓA TK',title:`${s.sanctionType==='ACCOUNT_PERMANENT_BAN'?'Khóa vĩnh viễn':'Chế tài'} ${s.subjectUsername||s.subjectUserId.slice(0,8)}`,subtitle:s.reason,createdAt:s.createdAt instanceof Date?s.createdAt.toISOString():String(s.createdAt),targetTab:'moderation',targetSubTab:'sanctions',meta:{sanctionType:s.sanctionType,caseId:s.caseId,subject:s.subjectUsername||s.subjectUserId}});
  }
  for(const d of openDisputeRows){
   attentionQueue.push({rawId:d.rawId,displayCode:`DISP-${d.rawId.slice(0,6).toUpperCase()}`,category:'DISPUTE_L2',group:'MODERATION',priorityRank:3,priorityTone:'warning',priorityLabel:'TRANH CHẤP L2',title:`Khiếu nại kết quả • ${d.tournamentName}`,subtitle:`${d.roundName?`${d.roundName} — `:''}${d.reason}`,createdAt:d.createdAt instanceof Date?d.createdAt.toISOString():String(d.createdAt),targetTab:'moderation',targetSubTab:'disputes',meta:{matchId:d.matchId,instanceId:d.instanceId,status:d.status}});
  }
  for(const i of pendingApprovalRows){
   attentionQueue.push({rawId:i.rawId,displayCode:i.templateCode||`INST-${i.rawId.slice(0,6).toUpperCase()}`,category:'TOURNAMENT_APPROVAL',group:'TOURNAMENT',priorityRank:4,priorityTone:'gold',priorityLabel:'PHÊ DUYỆT GIẢI',title:i.name,subtitle:`${i.readyTeams}/${i.capacityTeams} đội sẵn sàng • Quỹ thưởng ${Number(i.prizeTotalV||0).toLocaleString()} V`,createdAt:i.startsAt instanceof Date?i.startsAt.toISOString():new Date().toISOString(),targetTab:'instances',targetSubTab:'approvals',meta:{status:i.status,readyTeams:`${i.readyTeams}/${i.capacityTeams}`,prizeTotalV:i.prizeTotalV}});
  }
  for(const p of pendingPayoutGroups){
   attentionQueue.push({rawId:p.rawId,displayCode:`PAY-${p.rawId.slice(0,6).toUpperCase()}`,category:'PAYOUT_BATCH',group:'FINANCE',priorityRank:5,priorityTone:'gold',priorityLabel:'GIẢI NGÂN ESCROW',title:`Chi trả thưởng • ${p.tournamentName}`,subtitle:`${p.recipientCount} người nhận • Tổng ${Number(p.totalAmountV||0).toLocaleString()} V chờ tất toán`,createdAt:p.oldestCreatedAt instanceof Date?p.oldestCreatedAt.toISOString():String(p.oldestCreatedAt),targetTab:'finance',targetSubTab:'payouts',meta:{recipientCount:String(p.recipientCount),totalAmountV:p.totalAmountV}});
  }
  for(const a of pendingApps.items){
   attentionQueue.push({rawId:a.rawId,displayCode:`OPAPP-${a.rawId.slice(0,6).toUpperCase()}`,category:'OPERATOR_APPLICATION',group:'MODERATION',priorityRank:6,priorityTone:'info',priorityLabel:'ĐƠN TRỌNG TÀI',title:`Hồ sơ trọng tài • ${a.username||a.userId.slice(0,8)}`,subtitle:`Trạng thái: ${a.state} • Chờ thẩm định chứng chỉ & lý lịch`,createdAt:a.submittedAt instanceof Date?a.submittedAt.toISOString():String(a.submittedAt),targetTab:'operators',targetSubTab:'applications',meta:{userId:a.userId,state:a.state}});
  }
  attentionQueue.sort((a,b)=>a.priorityRank-b.priorityRank||a.createdAt.localeCompare(b.createdAt));
  return {
   kpiCounters:{
    activeTournaments:tMetrics?.activeTournaments??'0',
    totalTournaments:tMetrics?.totalTournaments??'0',
    pendingApprovals:tMetrics?.pendingApprovals??'0',
    lockedTournaments:tMetrics?.lockedTournaments??'0',
    openTournaments:tMetrics?.openTournaments??'0',
    activePlayers:tMetrics?.activePlayers??'0',
    pendingDisputes:tMetrics?.pendingDisputes??'0',
    completedMatches:tMetrics?.completedMatches??'0',
    resolvedDisputes:tMetrics?.resolvedDisputes??'0',
    escrowHeldV:escrowHeldV??'0',
    heldCount:ledgerHealth?.heldCount??0,
    pendingDeposits:ledgerHealth?.pendingDeposits??0,
    pendingPayouts:ledgerHealth?.pendingPayouts??0,
    pendingSanctions:pendingSanctions.count,
    pendingOperatorApps:pendingApps.count,
    ledgerTxCount:ledgerHealth?.ledgerTxCount??0,
    ledgerDeltaV:ledgerHealth?.ledgerDeltaV??'0',
   },
   grantedScopes:caps,
   generatedAt:new Date().toISOString(),
   hourlyEngagement:[],
   gameAllocation:enrichedGameAllocation,
   prizeBreakdown,
   funnelCounts,
   userGrowth,
   cashflow,
   operatorWorkforce,
   moderationHealth,
   attentionQueue,
   recentLedger:recentLedger.map(r=>({...r,timestamp:r.timestamp instanceof Date?r.timestamp.toISOString():String(r.timestamp)})),
   operatorSlaPerformance:[],
   unavailableMetrics:[],
  };
 });}
 assignments(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query);return this.self(auth,(tx,actor)=>this.operations.assignmentsWithin(tx,actor,p));}
 attention(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query);return this.self(auth,async(tx,actor)=>this.tournaments.attentionWithin(tx,await this.operations.activeInstancesWithin(tx,actor),p));}
 kpis(auth:string|undefined,query:Record<string,unknown>){noQuery(query);return this.self(auth,async(tx,actor)=>{const ids=await this.operations.activeInstancesWithin(tx,actor);return {...await this.operations.summaryWithin(tx,actor),activeShiftsToday:await this.tournaments.todayWithin(tx,ids),commissionEntitlements:await this.wallet.commissionWithin(tx,actor),remunerationTrend:await this.wallet.remunerationWithin(tx,actor),unavailableMetrics:['slaRate']};});}
 shifts(auth:string|undefined,query:Record<string,unknown>){const p=queryPage(query);return this.self(auth,async tx=>{const candidates=await this.operations.scopeCandidatesWithin(tx);if(candidates.length>1000)throw new ServiceUnavailableException('Shift candidate scan bound exceeded');return this.tournaments.openWithin(tx,candidates.map(c=>c.instance_id),p);});}
 checkin(auth:string|undefined,id:string,query:Record<string,unknown>){noQuery(query);return this.attendance.read(auth,uuid(id));}
 br(auth:string|undefined,id:string,query:Record<string,unknown>){noQuery(query);const match=uuid(id);return this.auth.withSessionActor(auth,async(tx,actor,_store,sid)=>{await this.auth.requireVerifiedActiveActor(tx,actor);const scope=await this.tournaments.brScopeWithin(tx,match);
 if(!await this.lobby.allowedWithin(tx,actor,scope.instance_id))await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');else if(await this.sanctions.blockedWithin(tx,actor))throw new ForbiddenException();
 const snapshot=await this.tournaments.brSnapshotWithin(tx,match,actor);if(snapshot)return snapshot;
 const items=await this.tournaments.brWithin(tx,match);if(items.length>128)throw new ServiceUnavailableException('BR participant bound exceeded');return {matchId:match,state:scope.state,scoringReady:false,canSubmit:false,items};});}
}
