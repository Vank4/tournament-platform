import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import {HeadResultService} from './modules/tournament/infrastructure/head-result-service.js';
import {HeadResultCommandPort} from './modules/tournament/application/head-result-command-port.js';
import {FinalResultSourcePort} from './modules/tournament/application/final-result-source-port.js';
import {FinalResultEffectsService} from './modules/tournament/application/final-result-effects-service.js';
import {PostCompensationController} from './modules/wallet/presentation/post-compensation.controller.js';
import {TournamentDeadlineService} from './modules/tournament/application/tournament-deadline-service.js';
import {ResultCorrectionController} from './modules/tournament/presentation/result-correction.controller.js';
import {ResultCorrectionService} from './modules/tournament/infrastructure/result-correction-service.js';
import {PaidResultCorrectionPort} from './modules/tournament/application/paid-result-correction-port.js';
import {PaidResultAssessmentService} from './modules/wallet/infrastructure/paid-result-assessment-service.js';
import {PaidResultAssessmentController} from './modules/wallet/presentation/paid-result-assessment.controller.js';
import {PaidCorrectionPlanService} from './modules/wallet/infrastructure/paid-correction-plan-service.js';
import {PaidCorrectionPlanController} from './modules/wallet/presentation/paid-correction-plan.controller.js';
import {PaidCorrectionExecutionService} from './modules/wallet/infrastructure/paid-correction-execution-service.js';
import {PaidResultApplyPort} from './modules/tournament/application/paid-result-apply-port.js';
import {TeamRosterQueryPort} from './modules/team/application/team-roster-query-port.js';
import {PostCompensationService} from './modules/wallet/infrastructure/post-compensation-service.js';
import {PostCompensationSourcePort} from './modules/moderation/application/post-compensation-source-port.js';
import {CanonicalResultStatisticsPort} from './modules/engagement/application/canonical-result-statistics-port.js';
import {CanonicalStatisticsController} from './modules/engagement/presentation/canonical-statistics.controller.js';
import {ExceptionCaseController} from './modules/moderation/presentation/exception-case.controller.js';
import {BattleRoyaleResultController} from './modules/tournament/presentation/battle-royale-result.controller.js';
import {BattleRoyaleResultService} from './modules/tournament/infrastructure/battle-royale-result-service.js';
import {BackofficeQueryController} from './modules/operation/presentation/backoffice-query.controller.js';
import {AttendanceBoardPort} from './modules/tournament/application/attendance-board-port.js';
import {BackofficeGameQueryPort} from './modules/game/application/backoffice-game-query-port.js';
import {DisplayNamesPort} from './modules/identity/application/display-names-port.js';
import {BackofficeQueryService} from './modules/operation/application/backoffice-query-service.js';
import {BackofficeOperationQueryPort} from './modules/operation/application/backoffice-operation-query-port.js';
import {BackofficeWalletQueryPort} from './modules/wallet/application/backoffice-wallet-query-port.js';
import {BackofficeTournamentQueryPort} from './modules/tournament/application/backoffice-tournament-query-port.js';
import {DurableCommandQueue} from './infrastructure/persistence/durable-command-queue.js';
import {ProviderDeliveryService} from './modules/notification/infrastructure/provider-delivery-service.js';
import {ProviderDeliveryController} from './modules/notification/presentation/provider-delivery.controller.js';
import {NOTIFICATION_PROVIDER,UnconfiguredNotificationProvider} from './modules/notification/application/notification-provider-port.js';
import {ExceptionCaseService} from './modules/moderation/infrastructure/exception-case-service.js';
import {AbsenceCaseScopePort} from './modules/tournament/application/absence-case-scope-port.js';
import {ExceptionObligationReviewPort} from './modules/wallet/application/exception-obligation-review-port.js';
import {SandboxExceptionService} from './modules/wallet/infrastructure/sandbox-exception-service.js';
import {PostgresWalkoverFinalityPort} from './modules/tournament/application/postgres-walkover-finality-port.js';
import {WalkoverTerminalPort} from './modules/tournament/application/walkover-terminal-port.js';
import {WalkoverNoticePort} from './modules/notification/application/walkover-notice-port.js';
import {ExceptionReviewPort} from './modules/moderation/application/exception-review-port.js';
import {UnplayedOutcomePort} from './modules/engagement/application/unplayed-outcome-port.js';
import {WalkoverDistributionService} from './modules/wallet/infrastructure/walkover-distribution-service.js';
import {WalkoverDistributionController} from './modules/wallet/presentation/walkover-distribution.controller.js';
import {NoShowWalletStore} from './modules/wallet/infrastructure/no-show-wallet-store.js';
import {NoShowWalletService} from './modules/wallet/infrastructure/no-show-wallet-service.js';
import {NoShowWalletController} from './modules/wallet/presentation/no-show-wallet.controller.js';
import {NoShowOutcomeSource} from './modules/tournament/application/no-show-outcome-source.js';
import {NoShowOutcomeService} from './modules/tournament/infrastructure/no-show-outcome-service.js';
import {NoShowOutcomeController} from './modules/tournament/presentation/no-show-outcome.controller.js';
import {CriticalCheckinPort} from './modules/notification/application/critical-checkin-port.js';
import {CriticalInboxService} from './modules/notification/infrastructure/critical-inbox-service.js';
import {CriticalInboxController} from './modules/notification/presentation/critical-inbox.controller.js';
import {AbsenceReviewService} from './modules/tournament/infrastructure/absence-review-service.js';
import {AbsenceReviewController} from './modules/tournament/presentation/absence-review.controller.js';
import {ReadinessService as TournamentReadinessService} from './modules/tournament/infrastructure/readiness-service.js';
import {AttendanceService} from './modules/tournament/infrastructure/attendance-service.js';
import {TournamentAttendanceController} from './modules/tournament/presentation/attendance.controller.js';
import {TournamentReadinessController} from './modules/tournament/presentation/readiness.controller.js';
import {ReadinessNotificationPort} from './modules/notification/application/readiness-notification-port.js';
import {PenaltyObligationPort} from './modules/wallet/application/penalty-obligation-port.js';
import {PenaltyPaymentService} from './modules/wallet/infrastructure/penalty-payment-service.js';
import {ParticipationRestrictionsController} from './modules/wallet/presentation/participation-restrictions.controller.js';
import {ParticipationSanctionScopePort} from './modules/moderation/application/participation-sanction-scope-port.js';
import {REGISTRATION_GAME_ACCOUNT} from './modules/game/application/registration-game-account-port.js';
import {CanonicalRegistrationTransactions} from './modules/tournament/infrastructure/canonical-registration-transactions.js';
import {ParticipationHoldPort} from './modules/wallet/application/participation-hold-port.js';
import {RegistrationRestrictionPort} from './modules/moderation/application/registration-restriction-port.js';
import {ReviewedRegistrationPolicy} from './modules/tournament/infrastructure/reviewed-registration-policy.js';
import {CanonicalReviewedSourcePublisherService} from './modules/tournament/infrastructure/canonical-reviewed-source-publisher.service.js';
import {ReviewedRegistrationPolicyController} from './modules/tournament/presentation/reviewed-registration-policy.controller.js';
import {RegistrationConfigurationPort} from './modules/tournament/infrastructure/registration-configuration.js';
import {RegistrationFillFirst} from './modules/tournament/infrastructure/registration-fill-first.js';
import {SandboxSettlementSource} from './modules/tournament/application/sandbox-settlement-source.js';
import {SandboxCommissionPort} from './modules/operation/application/sandbox-commission-port.js';
import {SandboxSettlementStore} from './modules/wallet/infrastructure/sandbox-settlement-store.js';
import {SandboxSettlementService} from './modules/wallet/infrastructure/sandbox-settlement-service.js';
import {SandboxSettlementController} from './modules/wallet/presentation/sandbox-settlement.controller.js';
import {RegistrationLifecycle} from './modules/tournament/infrastructure/registration-lifecycle.js';
import {RegistrationLifecycleController} from './modules/tournament/presentation/registration-lifecycle.controller.js';
import {TournamentOperationLifecyclePort} from './modules/operation/application/tournament-operation-lifecycle-port.js';
import {TournamentFinancialFinalityPort} from './modules/wallet/application/tournament-financial-finality-port.js';
import {RegistrationGameScopePort} from './modules/game/application/registration-game-scope-port.js';
import {RegistrationTeamPort} from './modules/team/application/registration-team-port.js';
import {OwnedRegistrationGameAccount} from './modules/game/infrastructure/registration-game-account.js';
import {PlayerScheduleCommitmentPort} from './modules/operation/application/player-schedule-commitment-port.js';
import {QueueTermsReader} from './modules/tournament/infrastructure/queue-terms-reader.js';
import {QueueTermsService} from './modules/tournament/infrastructure/queue-terms-service.js';
import {QueueTermsController} from './modules/tournament/presentation/queue-terms.controller.js';
import {OperatorLobbyPort} from './modules/operation/application/operator-lobby-port.js';
import {LocalAssignmentService} from './modules/operation/infrastructure/local-assignment-service.js';
import {RegistrationPrerequisites} from './modules/tournament/application/registration-prerequisites.js';
import {PrivilegedSurfaceInterceptor} from './shared/security/privileged-surface.interceptor.js';
import {LocalStaffAccess} from './modules/identity/infrastructure/local-staff-access.js';
import {LocalStaffController} from './modules/identity/presentation/local-staff.controller.js';
import {IDENTITY_VERIFICATION_PORT,UnconfiguredIdentityVerification} from './modules/identity/application/identity-verification-port.js';
import {OperatorTournamentPort} from './modules/tournament/application/operator-tournament-port.js';
import {OperatorParticipationPort} from './modules/team/application/operator-participation-port.js';
import {OperatorSanctionPort} from './modules/moderation/application/operator-sanction-port.js';
import { HealthController } from './modules/health/presentation/health.controller.js';
import { RequestContextMiddleware } from './shared/observability/request-context.middleware.js';
import { ReadinessController, ReadinessService } from './modules/health/presentation/readiness.controller.js';
import { LocalAuthController } from './modules/identity/presentation/local-auth.controller.js';
import { LocalAuthService } from './modules/identity/infrastructure/local-auth-service.js';
import { LocalRulesController } from './modules/identity/presentation/local-rules.controller.js';
import { LocalRulesService } from './modules/identity/infrastructure/local-rules-service.js';
import { LocalAdminRulesService } from './modules/identity/infrastructure/local-admin-rules-service.js';
import { LocalAdminRulesController } from './modules/identity/presentation/local-admin-rules.controller.js';
import { LocalGameAccountService } from './modules/game/infrastructure/local-game-account-service.js';
import { LocalGameAccountController } from './modules/game/presentation/local-game-account.controller.js';
import { LocalWalletService } from './modules/wallet/infrastructure/local-wallet-service.js';
import { LocalWalletController } from './modules/wallet/presentation/local-wallet.controller.js';
import { LocalOperatorController } from './modules/operation/presentation/local-operator.controller.js';
import { LocalOperatorService } from './modules/operation/infrastructure/local-operator-service.js';
import { LocalOperatorReviewerAccess } from './modules/identity/infrastructure/local-operator-reviewer-access.js';
import { LocalQualificationService } from './modules/operation/infrastructure/local-qualification-service.js';
import { LocalQualificationController } from './modules/operation/presentation/local-qualification.controller.js';
import { LocalGameModeScope } from './modules/game/infrastructure/local-game-mode-scope.js';
import { LocalGameModeService } from './modules/game/infrastructure/local-game-mode-service.js';
import { TournamentRegistrationController } from './modules/tournament/presentation/tournament-registration.controller.js';
import { TournamentRegistrationService } from './modules/tournament/infrastructure/tournament-registration.service.js';
import { TournamentWindowService } from './modules/tournament/infrastructure/tournament-window.service.js';
import { TournamentMatchService } from './modules/tournament/infrastructure/tournament-match.service.js';
import { TournamentSettlementService } from './modules/tournament/infrastructure/tournament-settlement.service.js';
import { ModerationController } from './modules/moderation/presentation/moderation.controller.js';
import { ModerationService } from './modules/moderation/infrastructure/moderation.service.js';
import { OperatorReviewController } from './modules/operation/presentation/operator-review.controller.js';
import { OperatorReviewService } from './modules/operation/infrastructure/operator-review.service.js';
import { SeasonController } from './modules/engagement/presentation/season.controller.js';
import { LeaderboardController } from './modules/engagement/presentation/leaderboard.controller.js';
import { EventEngineController } from './modules/engagement/presentation/event-engine.controller.js';
import { SeasonalRewardController } from './modules/engagement/presentation/seasonal-reward.controller.js';
import { SeasonService } from './modules/engagement/infrastructure/season.service.js';
import { CompetitiveStatsService } from './modules/engagement/infrastructure/competitive-stats.service.js';
import { LeaderboardService } from './modules/engagement/infrastructure/leaderboard.service.js';
import { EventEngineService } from './modules/engagement/infrastructure/event-engine.service.js';
import { SeasonalRewardService } from './modules/engagement/infrastructure/seasonal-reward.service.js';
import { ComplianceController } from './modules/compliance/presentation/compliance.controller.js';
import { AdminAuditLogsController } from './modules/compliance/presentation/admin-audit-logs.controller.js';
import { AdminAssistantController } from './modules/assistant/presentation/admin-assistant.controller.js';
import { MikaLlmService } from './modules/assistant/infrastructure/mika-llm.service.js';
import { AdminWithdrawalAuditController } from './modules/wallet/presentation/admin-withdrawal-audit.controller.js';
import { AdminPricingPlanController } from './modules/tournament/presentation/admin-pricing-plan.controller.js';
import { AdminAccountsController } from './modules/identity/presentation/admin-accounts.controller.js';
import { AdminTeamsController } from './modules/team/presentation/admin-teams.controller.js';
import { AdminCommsSupportController } from './modules/notification/presentation/admin-comms-support.controller.js';
import { AdminAvatarFramesController } from './modules/engagement/presentation/admin-avatar-frames.controller.js';
import { ComplianceService } from './modules/compliance/infrastructure/compliance.service.js';
import { TaxAssessmentService } from './modules/compliance/infrastructure/tax-assessment.service.js';
import { PaymentProviderService } from './modules/compliance/infrastructure/payment-provider.service.js';

@Module({
  controllers: [
    CanonicalStatisticsController,
    ExceptionCaseController,
    PostCompensationController,
    ResultCorrectionController,
    PaidResultAssessmentController,
    PaidCorrectionPlanController,
    BattleRoyaleResultController,
    BackofficeQueryController,
    ProviderDeliveryController,
    WalkoverDistributionController,
    NoShowWalletController,
    NoShowOutcomeController,
    CriticalInboxController,AbsenceReviewController,
    TournamentReadinessController,
    TournamentAttendanceController,
    ParticipationRestrictionsController,
    SandboxSettlementController,
    RegistrationLifecycleController,
    ReviewedRegistrationPolicyController,
    QueueTermsController,
    LocalStaffController,
    HealthController,
    ReadinessController,
    LocalAuthController,
    LocalRulesController,
    LocalAdminRulesController,
    LocalGameAccountController,
    LocalWalletController,
    LocalOperatorController,
    LocalQualificationController,
    TournamentRegistrationController,
    ModerationController,
    OperatorReviewController,
    SeasonController,
    LeaderboardController,
    EventEngineController,
    SeasonalRewardController,
    ComplianceController,
    AdminAuditLogsController,
    AdminAssistantController,
    AdminWithdrawalAuditController,
    AdminPricingPlanController,
    AdminAccountsController,
    AdminTeamsController,
    AdminCommsSupportController,
    AdminAvatarFramesController,
  ],
  providers: [
    HeadResultService,HeadResultCommandPort,
    FinalResultSourcePort,FinalResultEffectsService,CanonicalResultStatisticsPort,PostCompensationService,PostCompensationSourcePort,TournamentDeadlineService,ResultCorrectionService,TeamRosterQueryPort,PaidResultCorrectionPort,PaidResultAssessmentService,PaidCorrectionPlanService,PaidCorrectionExecutionService,PaidResultApplyPort,
    BattleRoyaleResultService,
    BackofficeQueryService,BackofficeOperationQueryPort,BackofficeWalletQueryPort,BackofficeTournamentQueryPort,AttendanceBoardPort,BackofficeGameQueryPort,DisplayNamesPort,
    DurableCommandQueue,ProviderDeliveryService,{provide:NOTIFICATION_PROVIDER,useClass:UnconfiguredNotificationProvider},
    ExceptionCaseService,AbsenceCaseScopePort,ExceptionObligationReviewPort,
    SandboxExceptionService,PostgresWalkoverFinalityPort,WalkoverTerminalPort,WalkoverNoticePort,ExceptionReviewPort,UnplayedOutcomePort,
    WalkoverDistributionService,
    NoShowWalletStore,NoShowWalletService,
    NoShowOutcomeSource,NoShowOutcomeService,
    CriticalCheckinPort,CriticalInboxService,AbsenceReviewService,
    TournamentReadinessService,ReadinessNotificationPort,
    AttendanceService,
    PenaltyObligationPort,PenaltyPaymentService,ParticipationSanctionScopePort,
    SandboxSettlementSource,SandboxCommissionPort,SandboxSettlementStore,SandboxSettlementService,
    RegistrationLifecycle,TournamentOperationLifecyclePort,TournamentFinancialFinalityPort,
    {provide:REGISTRATION_GAME_ACCOUNT,useExisting:OwnedRegistrationGameAccount},
    CanonicalRegistrationTransactions,RegistrationFillFirst,ParticipationHoldPort,RegistrationRestrictionPort,
    ReviewedRegistrationPolicy,CanonicalReviewedSourcePublisherService,RegistrationConfigurationPort,RegistrationGameScopePort,RegistrationTeamPort,
    OwnedRegistrationGameAccount,PlayerScheduleCommitmentPort,QueueTermsReader,QueueTermsService,
    RegistrationPrerequisites,
    PrivilegedSurfaceInterceptor,
    LocalAssignmentService,LocalStaffAccess,OperatorTournamentPort,OperatorParticipationPort,OperatorSanctionPort,OperatorLobbyPort,
    {provide:IDENTITY_VERIFICATION_PORT,useClass:UnconfiguredIdentityVerification},
    ReadinessService,
    LocalAuthService,
    LocalRulesService,
    LocalAdminRulesService,
    LocalGameAccountService,
    LocalWalletService,
    LocalOperatorService,
    LocalOperatorReviewerAccess,
    LocalQualificationService,
    LocalGameModeScope,
    LocalGameModeService,
    TournamentRegistrationService,
    TournamentWindowService,
    TournamentMatchService,
    TournamentSettlementService,
    ModerationService,
    OperatorReviewService,
    SeasonService,
    CompetitiveStatsService,
    LeaderboardService,
    EventEngineService,
    SeasonalRewardService,
    ComplianceService,
    TaxAssessmentService,
    PaymentProviderService,
    MikaLlmService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}

