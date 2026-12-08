export type BountyStatus = "OPEN" | "APPROVED" | "REJECTED";

export type AiVerdict = "PENDING" | "APPROVED" | "REJECTED";

export type GenLayerNetworkKey = "studionet" | "testnetBradbury" | "localnet";

export type SignerMode = "demo" | "wallet";

export type BountyFilterTab = "ALL" | BountyStatus;

export type ConsensusStage =
  | "idle"
  | "estimating"
  | "signing"
  | "pending"
  | "proposing"
  | "committing"
  | "revealing"
  | "accepted"
  | "finalized"
  | "error";

export interface SubmissionAttempt {
  attemptNumber: number;
  submitter: string;
  proofUrl: string;
  proofNotes: string;
  verdict: "APPROVED" | "REJECTED";
  score: number;
  summary: string;
  evidenceStatus: number;
  hasEvidence: boolean;
}

export interface Bounty {
  id: number;
  creator: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  rewardAmount: string;
  status: BountyStatus;
  winner: string;
  proofUrl: string;
  proofNotes: string;
  submitter: string;
  aiVerdict: AiVerdict;
  aiScore: number;
  aiSummary: string;
  evidenceStatus: number;
  submissionsCount: number;
  attempts: SubmissionAttempt[];
}

export interface BountyStats {
  total: number;
  open: number;
  approved: number;
  rejected: number;
}

export interface BountyPreset {
  id: string;
  label: string;
  badge: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  rewardAmount: string;
  suggestedProofUrl: string;
  suggestedProofNotes: string;
}

export interface FeeEstimateSummary {
  feeValueWei: bigint;
  feeFormattedGen: string;
  policyEnabled: boolean;
  hasDistribution: boolean;
}

export interface WriteExecutionResult<T = unknown> {
  txHash: string;
  receiptStatus: string;
  finalized: boolean;
  consensusAgreed: boolean;
  resultName?: string;
  data?: T;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  description?: string;
  txHash?: string;
}
