export type OperatorAssignmentState =
  | 'OFFERED'
  | 'CONFIRMED'
  | 'LOCKED'
  | 'CHECKED_IN'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'LATE_CANCELLED'
  | 'NO_SHOW'
  | 'REPLACED'
  | 'REMOVED';

export type OperatorTrustTier = 'PROBATION' | 'QUALIFIED' | 'TRUSTED';

export type OperatorReliabilityEventType =
  | 'ASSIGNMENT_COMPLETED'
  | 'ON_TIME_CHECK_IN'
  | 'LATE_CANCEL'
  | 'NO_SHOW'
  | 'DISPUTE_UPHELD'
  | 'SANCTION_RECORDED'
  | 'REVIEW_RECEIVED';

export interface AssignOperatorDto {
  tournamentInstanceId: string;
  operatorUserId: string;
}

export interface SubmitOperatorReviewDto {
  rating: number;
  comment?: string;
}

export interface OperatorReviewRecord {
  id: string;
  operatorAssignmentId: string;
  tournamentInstanceId: string;
  operatorUserId: string;
  reviewerUserId: string;
  rating: number;
  comment: string | null;
  moderationState: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN' | 'REMOVED';
  createdAt: string;
  updatedAt: string;
}

export interface OperatorReputationSnapshot {
  operatorUserId: string;
  totalAssignments: number;
  completedAssignments: number;
  noShowCount: number;
  lateCancelCount: number;
  averageRatingBp: number;
  reputationScore: number;
  tier: OperatorTrustTier;
  policyVersion: string;
  updatedAt: string;
}
