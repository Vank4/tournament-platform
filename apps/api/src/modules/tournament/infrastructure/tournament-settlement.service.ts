import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
export interface TournamentFundRecord {
  id: string;
  tournament_instance_id: string;
  pricing_plan_id: string;
  gross_captured_v: string;
  platform_fee_v: string;
  operator_commission_v: string;
  prize_total_v: string;
  settlement_status: 'CAPTURED' | 'ALLOCATED' | 'SETTLED' | 'DISPUTED';
  ledger_transaction_id: string;
  settlement_transaction_id?: string | null;
  settled_at?: string | null;
}

export interface PrizeEntitlementRecord {
  id: string;
  tournament_instance_id: string;
  competition_entry_id: string;
  user_id: string;
  team_id?: string | null;
  placement: number;
  amount_v: string;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'FORFEITED';
  ledger_transaction_id?: string | null;
  paid_at?: string | null;
}

export interface OperatorCommissionRecord {
  id: string;
  tournament_instance_id: string;
  operator_user_id: string;
  amount_v: string;
  status: 'PENDING' | 'EARNED' | 'PAID' | 'FORFEITED';
  ledger_transaction_id?: string | null;
  paid_at?: string | null;
}

export interface TournamentSettlementSummary {
  fund: TournamentFundRecord;
  prizes: PrizeEntitlementRecord[];
  commission?: OperatorCommissionRecord | null;
  reconciliation: {
    status: 'RECONCILED' | 'DISCREPANCY';
    balanced: boolean;
    gross_captured_v: string;
    expected_gross_v: string;
    allocated_total_v: string;
    distributed_prizes_v: string;
    operator_commission_v: string;
    platform_revenue_v: string;
  };
}


@Injectable()
export class TournamentSettlementService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 private async blocked(authorization:string|undefined):Promise<never>{
  return this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
   throw new ApplicationError('FINANCIAL_FINALITY_REQUIRED');
  });
 }
 async captureTournamentRevenue(authorization:string|undefined,_instanceId:string,_correlationId?:string):Promise<TournamentFundRecord>{return this.blocked(authorization);}
 async finalizeTournamentSettlement(authorization:string|undefined,_instanceId:string,_correlationId?:string,_operatorUserId?:string):Promise<TournamentSettlementSummary>{return this.blocked(authorization);}
 async captureRevenueAsSystem(_instanceId:string,_correlationId?:string):Promise<TournamentFundRecord>{throw new ApplicationError('FINANCIAL_FINALITY_REQUIRED');}
 async finalizeSettlementAsSystem(_instanceId:string,_correlationId?:string,_operatorUserId?:string):Promise<TournamentSettlementSummary>{throw new ApplicationError('FINANCIAL_FINALITY_REQUIRED');}
  private async getTournamentFundSummaryWithin(
    tx: Transaction,
    instanceId: string,
  ): Promise<TournamentSettlementSummary> {
    const fundRes = await tx.query<TournamentFundRecord>(
      `SELECT * FROM wallet.tournament_fund WHERE tournament_instance_id = $1`,
      [instanceId],
    );
    const fund = fundRes.rows[0];
    if (!fund) {
      throw new NotFoundException('Tournament fund not found');
    }

    const prizesRes = await tx.query<PrizeEntitlementRecord>(
      `SELECT * FROM wallet.prize_entitlement
       WHERE tournament_instance_id = $1
       ORDER BY placement ASC, user_id ASC`,
      [instanceId],
    );

    const commRes = await tx.query<OperatorCommissionRecord>(
      `SELECT * FROM wallet.operator_commission_entitlement
       WHERE tournament_instance_id = $1`,
      [instanceId],
    );

    let distributedPrizesV = 0n;
    for (const p of prizesRes.rows) {
      distributedPrizesV += BigInt(p.amount_v);
    }

    const allocatedTotalV =
      BigInt(fund.platform_fee_v) + BigInt(fund.operator_commission_v) + BigInt(fund.prize_total_v);

    const isBalanced =
      BigInt(fund.gross_captured_v) === allocatedTotalV &&
      (fund.settlement_status !== 'SETTLED' || distributedPrizesV === BigInt(fund.prize_total_v));

    return {
      fund,
      prizes: prizesRes.rows,
      commission: commRes.rows[0] ?? null,
      reconciliation: {
        status: isBalanced ? 'RECONCILED' : 'DISCREPANCY',
        balanced: isBalanced,
        gross_captured_v: fund.gross_captured_v,
        expected_gross_v: allocatedTotalV.toString(),
        allocated_total_v: allocatedTotalV.toString(),
        distributed_prizes_v: distributedPrizesV.toString(),
        operator_commission_v: fund.operator_commission_v,
        platform_revenue_v: fund.platform_fee_v,
      },
    };
  }


 async getTournamentFundSummary(authorization:string|undefined,instanceId:string):Promise<TournamentSettlementSummary>{
  const id=uuid(instanceId);
  return this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{
   await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
   return this.getTournamentFundSummaryWithin(tx,id);
  });
 }
 async reconcileTournamentFund(authorization:string|undefined,instanceId:string){
  return (await this.getTournamentFundSummary(authorization,instanceId)).reconciliation;
 }
}

