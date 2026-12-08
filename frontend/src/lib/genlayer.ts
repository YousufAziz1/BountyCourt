import {
  createAccount,
  createClient,
  formatStakingAmount,
  generatePrivateKey,
  isSuccessful,
} from "genlayer-js";
import { localnet, studionet, testnetBradbury } from "genlayer-js/chains";
import {
  ExecutionResult,
  TransactionHashVariant,
  TransactionResult,
  TransactionStatus,
  executionResultNumberToName,
  transactionResultNumberToName,
  transactionsStatusNumberToName,
  type Account,
  type Address,
  type GenLayerChain,
  type GenLayerClient,
  type GenLayerTransaction,
  type TransactionFeeEstimate,
  type TransactionHash,
} from "genlayer-js/types";
import type {
  Bounty,
  BountyStats,
  BountyStatus,
  ConsensusStage,
  FeeEstimateSummary,
  GenLayerNetworkKey,
  SubmissionAttempt,
  WriteExecutionResult,
} from "@/types/bounty";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export interface NetworkOption {
  key: GenLayerNetworkKey;
  label: string;
  shortLabel: string;
  chain: GenLayerChain;
  rpcUrl: string;
  explorerUrl?: string;
}

export const NETWORK_OPTIONS: Record<GenLayerNetworkKey, NetworkOption> = {
  studionet: {
    key: "studionet",
    label: "GenLayer StudioNet",
    shortLabel: "StudioNet",
    chain: studionet,
    rpcUrl: studionet.rpcUrls.default.http[0],
    explorerUrl: studionet.blockExplorers?.default?.url,
  },
  testnetBradbury: {
    key: "testnetBradbury",
    label: "GenLayer Bradbury Testnet",
    shortLabel: "Bradbury",
    chain: testnetBradbury,
    rpcUrl: testnetBradbury.rpcUrls.default.http[0],
    explorerUrl: testnetBradbury.blockExplorers?.default?.url,
  },
  localnet: {
    key: "localnet",
    label: "GenLayer Localnet",
    shortLabel: "Localnet",
    chain: localnet,
    rpcUrl: localnet.rpcUrls.default.http[0],
    explorerUrl: localnet.blockExplorers?.default?.url,
  },
};

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const DEMO_PK_STORAGE_KEY = "bountycourt_demo_private_key";
const CUSTOM_CONTRACT_STORAGE_KEY = "bountycourt_contract_address";

export function resolveNetworkKey(raw?: string | null): GenLayerNetworkKey {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (
    normalized === "testnetbradbury" ||
    normalized === "testnet_bradbury" ||
    normalized === "bradbury"
  ) {
    return "testnetBradbury";
  }
  if (normalized === "localnet" || normalized === "local") {
    return "localnet";
  }
  return "studionet";
}

export function getDefaultNetworkKey(): GenLayerNetworkKey {
  return resolveNetworkKey(process.env.NEXT_PUBLIC_GENLAYER_NETWORK);
}

export function isValidContractAddress(address?: string | null): address is Address {
  if (!address) return false;
  const trimmed = address.trim();
  return /^0x[a-fA-F0-9]{40}$/.test(trimmed) && trimmed.toLowerCase() !== ZERO_ADDRESS;
}

export function getConfiguredContractAddress(): string {
  if (typeof window !== "undefined") {
    const override = window.localStorage.getItem(CUSTOM_CONTRACT_STORAGE_KEY)?.trim();
    if (isValidContractAddress(override)) {
      return override;
    }
  }
  return (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "").trim();
}

export function setCustomContractAddress(address: string): void {
  if (typeof window === "undefined") return;
  const trimmed = address.trim();
  if (!trimmed) {
    window.localStorage.removeItem(CUSTOM_CONTRACT_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(CUSTOM_CONTRACT_STORAGE_KEY, trimmed);
}

export function getOrCreateDemoAccount(): Account {
  if (typeof window === "undefined") {
    return createAccount();
  }
  const existing = window.localStorage.getItem(DEMO_PK_STORAGE_KEY);
  if (existing && /^0x[a-fA-F0-9]{64}$/.test(existing)) {
    return createAccount(existing as `0x${string}`);
  }
  const freshKey = generatePrivateKey();
  window.localStorage.setItem(DEMO_PK_STORAGE_KEY, freshKey);
  return createAccount(freshKey);
}

export function rotateDemoAccount(): Account {
  const freshKey = generatePrivateKey();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(DEMO_PK_STORAGE_KEY, freshKey);
  }
  return createAccount(freshKey);
}

export function shortenAddress(addr?: string | null): string {
  if (!addr) return "—";
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function createReadOnlyClient(
  networkKey: GenLayerNetworkKey
): GenLayerClient<GenLayerChain> {
  const network = NETWORK_OPTIONS[networkKey];
  return createClient({ chain: network.chain });
}

export function createSignerClient(params: {
  networkKey: GenLayerNetworkKey;
  account: Account | Address;
  provider?: Eip1193Provider;
}): GenLayerClient<GenLayerChain> {
  const network = NETWORK_OPTIONS[params.networkKey];
  type ClientConfigArg = NonNullable<Parameters<typeof createClient>[0]>;
  return createClient({
    chain: network.chain,
    account: params.account,
    ...(params.provider
      ? { provider: params.provider as ClientConfigArg["provider"] }
      : {}),
  });
}

export async function connectBrowserWallet(
  networkKey: GenLayerNetworkKey
): Promise<Address> {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error(
      "No EVM wallet detected. Install MetaMask or Rabby, or switch to the StudioNet Demo Signer."
    );
  }

  const accounts = (await window.ethereum.request({
    method: "eth_requestAccounts",
  })) as string[];

  if (!accounts || accounts.length === 0) {
    throw new Error("No wallet account authorized.");
  }

  const network = NETWORK_OPTIONS[networkKey];
  if (!network.chain.isStudio) {
    const targetHex = `0x${network.chain.id.toString(16)}`;
    const currentChainId = (await window.ethereum.request({
      method: "eth_chainId",
    })) as string;

    if (currentChainId?.toLowerCase() !== targetHex.toLowerCase()) {
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: targetHex }],
        });
      } catch (switchErr: unknown) {
        const code =
          typeof switchErr === "object" && switchErr !== null && "code" in switchErr
            ? (switchErr as { code: number }).code
            : undefined;
        if (code === 4902) {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: targetHex,
                chainName: network.chain.name,
                rpcUrls: [...network.chain.rpcUrls.default.http],
                nativeCurrency: network.chain.nativeCurrency,
                ...(network.explorerUrl ? { blockExplorerUrls: [network.explorerUrl] } : {}),
              },
            ],
          });
        } else {
          throw switchErr;
        }
      }
    }
  }

  return accounts[0] as Address;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value instanceof Map) {
    return Object.fromEntries(value.entries()) as Record<string, unknown>;
  }
  if (typeof value === "object" && value !== null) {
    return value as Record<string, unknown>;
  }
  return {};
}

function normalizeAttempt(raw: unknown, fallbackIndex: number): SubmissionAttempt | null {
  const rec = asRecord(raw);
  const rawVerdict = String(rec.verdict ?? "").toUpperCase();
  if (rawVerdict !== "APPROVED" && rawVerdict !== "REJECTED") {
    return null;
  }

  return {
    attemptNumber: Number(rec.attempt_number ?? fallbackIndex + 1),
    submitter: String(rec.submitter ?? ""),
    proofUrl: String(rec.proof_url ?? ""),
    proofNotes: String(rec.proof_notes ?? ""),
    verdict: rawVerdict,
    score: Number(rec.score ?? 0),
    summary: String(rec.summary ?? ""),
    evidenceStatus: Number(rec.evidence_status ?? 0),
    hasEvidence: Boolean(rec.has_evidence ?? false),
  };
}

function normalizeBounty(raw: unknown): Bounty {
  const rec = asRecord(raw);
  const rawStatus = String(rec.status ?? "OPEN").toUpperCase();
  const status: BountyStatus =
    rawStatus === "APPROVED" || rawStatus === "REJECTED" ? rawStatus : "OPEN";

  const rawVerdict = String(rec.ai_verdict ?? "PENDING").toUpperCase();
  const aiVerdict =
    rawVerdict === "APPROVED" || rawVerdict === "REJECTED" ? rawVerdict : "PENDING";

  const rawAttempts = Array.isArray(rec.attempts) ? rec.attempts : [];
  const attempts = rawAttempts
    .map((item, idx) => normalizeAttempt(item, idx))
    .filter((item): item is SubmissionAttempt => item !== null);

  return {
    id: Number(rec.id ?? 0),
    creator: String(rec.creator ?? ""),
    title: String(rec.title ?? ""),
    description: String(rec.description ?? ""),
    acceptanceCriteria: String(rec.acceptance_criteria ?? ""),
    rewardAmount: String(rec.reward_amount ?? ""),
    status,
    winner: String(rec.winner ?? ""),
    proofUrl: String(rec.proof_url ?? ""),
    proofNotes: String(rec.proof_notes ?? ""),
    submitter: String(rec.submitter ?? ""),
    aiVerdict,
    aiScore: Number(rec.ai_score ?? 0),
    aiSummary: String(rec.ai_summary ?? ""),
    evidenceStatus: Number(rec.evidence_status ?? 0),
    submissionsCount: Number(rec.submissions_count ?? 0),
    attempts,
  };
}

export async function fetchBounties(
  networkKey: GenLayerNetworkKey,
  contractAddress: string
): Promise<Bounty[]> {
  if (!isValidContractAddress(contractAddress)) {
    return [];
  }
  const client = createReadOnlyClient(networkKey);
  const raw = await client.readContract({
    address: contractAddress.trim() as Address,
    functionName: "get_bounties",
    args: [],
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  });
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(normalizeBounty);
}

export async function fetchBountyStats(
  networkKey: GenLayerNetworkKey,
  contractAddress: string
): Promise<BountyStats> {
  if (!isValidContractAddress(contractAddress)) {
    return { total: 0, open: 0, approved: 0, rejected: 0 };
  }
  const client = createReadOnlyClient(networkKey);
  const raw = await client.readContract({
    address: contractAddress.trim() as Address,
    functionName: "get_stats",
    args: [],
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  });
  const rec = asRecord(raw);
  return {
    total: Number(rec.total ?? 0),
    open: Number(rec.open ?? 0),
    approved: Number(rec.approved ?? 0),
    rejected: Number(rec.rejected ?? 0),
  };
}

export async function estimateWriteFees(params: {
  client: GenLayerClient<GenLayerChain>;
  contractAddress: Address;
  functionName: string;
  args: Array<string | number | boolean>;
}): Promise<{
  estimate?: TransactionFeeEstimate;
  summary: FeeEstimateSummary;
}> {
  const { client, contractAddress, functionName, args } = params;

  let policyEnabled = false;
  try {
    const policy = await client.getCurrentFeePolicy();
    policyEnabled = Boolean(policy.enabled);
  } catch {
    policyEnabled = false;
  }

  try {
    const estimate = await client.estimateTransactionFeesForWrite({
      address: contractAddress,
      functionName,
      args,
    });
    return {
      estimate,
      summary: {
        feeValueWei: estimate.feeValue,
        feeFormattedGen: formatStakingAmount(estimate.feeValue),
        policyEnabled,
        hasDistribution: true,
      },
    };
  } catch (err) {
    // Surface genuine contract validation errors (UserError) immediately
    const msg = formatGenLayerError(err);
    const isUnsupportedEstimate =
      /method not found|not supported|sim_estimateTransactionFees/i.test(msg);

    if (!policyEnabled && isUnsupportedEstimate) {
      return {
        summary: {
          feeValueWei: 0n,
          feeFormattedGen: "0 GEN",
          policyEnabled: false,
          hasDistribution: false,
        },
      };
    }

    if (policyEnabled && isUnsupportedEstimate) {
      const fallback = await client.estimateTransactionFees();
      return {
        estimate: fallback,
        summary: {
          feeValueWei: fallback.feeValue,
          feeFormattedGen: formatStakingAmount(fallback.feeValue),
          policyEnabled: true,
          hasDistribution: true,
        },
      };
    }

    // If fee estimation failed because the write simulation itself reverted, rethrow!
    if (
      /UserError|Bounty #\d+ not found|is required|not open for judgment|Only the bounty creator|Only rejected bounties|Proof URL/i.test(
        msg
      )
    ) {
      throw new Error(msg);
    }

    // Otherwise fall back to policy-based estimate when fee policy is enabled
    if (policyEnabled) {
      const fallback = await client.estimateTransactionFees();
      return {
        estimate: fallback,
        summary: {
          feeValueWei: fallback.feeValue,
          feeFormattedGen: formatStakingAmount(fallback.feeValue),
          policyEnabled: true,
          hasDistribution: true,
        },
      };
    }

    return {
      summary: {
        feeValueWei: 0n,
        feeFormattedGen: "0 GEN",
        policyEnabled: false,
        hasDistribution: false,
      },
    };
  }
}

function resolveStatusName(tx: GenLayerTransaction): TransactionStatus | undefined {
  if (tx.statusName && tx.statusName in TransactionStatus) {
    return tx.statusName;
  }
  if (typeof tx.status === "string" && tx.status in TransactionStatus) {
    return tx.status as TransactionStatus;
  }
  if (tx.status !== undefined && tx.status !== null) {
    const statusMap: Record<string, TransactionStatus> = transactionsStatusNumberToName;
    return statusMap[String(tx.status)];
  }
  return undefined;
}

function mapStatusToConsensusStage(statusName?: TransactionStatus): ConsensusStage {
  switch (statusName) {
    case TransactionStatus.UNINITIALIZED:
    case TransactionStatus.PENDING:
      return "pending";
    case TransactionStatus.PROPOSING:
      return "proposing";
    case TransactionStatus.COMMITTING:
    case TransactionStatus.APPEAL_COMMITTING:
      return "committing";
    case TransactionStatus.REVEALING:
    case TransactionStatus.LEADER_REVEALING:
    case TransactionStatus.APPEAL_REVEALING:
      return "revealing";
    case TransactionStatus.ACCEPTED:
      return "accepted";
    case TransactionStatus.FINALIZED:
      return "finalized";
    case TransactionStatus.UNDETERMINED:
    case TransactionStatus.CANCELED:
    case TransactionStatus.VALIDATORS_TIMEOUT:
    case TransactionStatus.LEADER_TIMEOUT:
      return "error";
    default:
      return "pending";
  }
}

function resolveExecutionResultName(tx: GenLayerTransaction): ExecutionResult | undefined {
  if (tx.txExecutionResultName) {
    return tx.txExecutionResultName;
  }
  if (tx.txExecutionResult !== undefined && tx.txExecutionResult !== null) {
    const map: Record<string, ExecutionResult> = executionResultNumberToName;
    return map[String(tx.txExecutionResult)];
  }
  return undefined;
}

function resolveTransactionResultName(tx: GenLayerTransaction): TransactionResult | undefined {
  if (tx.resultName) {
    return tx.resultName;
  }
  const map: Record<string, TransactionResult> = transactionResultNumberToName;
  if (tx.result !== undefined && tx.result !== null && String(tx.result) in map) {
    return map[String(tx.result)];
  }
  if (
    tx.lastRound?.result !== undefined &&
    tx.lastRound?.result !== null &&
    String(tx.lastRound.result) in map
  ) {
    return map[String(tx.lastRound.result)];
  }
  return undefined;
}

function hasAgreeingVotes(tx: GenLayerTransaction): boolean | null {
  const consensusData = asRecord(
    (tx as unknown as { consensus_data?: unknown }).consensus_data
  );
  const rawVotes = consensusData.votes;
  if (rawVotes && typeof rawVotes === "object" && !Array.isArray(rawVotes)) {
    const entries = Object.values(rawVotes as Record<string, unknown>)
      .map((v) => String(v).trim().toLowerCase())
      .filter((v) => v !== "" && v !== "idle");
    if (entries.length > 0) {
      const agreeCount = entries.filter(
        (v) => v === "agree" || v === "majority_agree" || v === "finished_with_return"
      ).length;
      return agreeCount * 2 > entries.length;
    }
  }
  const roundVotes = tx.lastRound?.validatorVotesName;
  if (Array.isArray(roundVotes) && roundVotes.length > 0) {
    const agreeCount = roundVotes.filter(
      (v) => String(v).toUpperCase() === "FINISHED_WITH_RETURN"
    ).length;
    return agreeCount * 2 > roundVotes.length;
  }
  return null;
}

function formatReasonValue(val: unknown): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function extractTxFailureReason(tx: GenLayerTransaction): string {
  const statusName = resolveStatusName(tx);
  const execName = resolveExecutionResultName(tx);
  const resultName = resolveTransactionResultName(tx);
  const dataRecord = asRecord(tx.data);
  const consensusData = asRecord(
    (tx as unknown as { consensus_data?: unknown }).consensus_data
  );
  const leaderReceipts = consensusData.leader_receipt;
  const firstReceipt = Array.isArray(leaderReceipts)
    ? asRecord(leaderReceipts[0])
    : asRecord(leaderReceipts);

  const lifecycleOutcome =
    tx.lifecycle && "outcome" in tx.lifecycle ? tx.lifecycle.outcome : undefined;

  const possibleError =
    firstReceipt.error ||
    dataRecord.error ||
    (execName && execName !== ExecutionResult.FINISHED_WITH_RETURN ? execName : undefined) ||
    (resultName &&
    resultName !== TransactionResult.AGREE &&
    resultName !== TransactionResult.MAJORITY_AGREE
      ? resultName
      : undefined) ||
    (lifecycleOutcome && lifecycleOutcome !== "accepted" ? lifecycleOutcome : undefined) ||
    statusName;

  return possibleError
    ? `Ruling not settled (${statusName ?? "UNKNOWN"}): ${formatReasonValue(possibleError)}`
    : `Transaction did not reach finalized agreeing consensus (${statusName ?? "UNKNOWN"}).`;
}

const FAILED_TERMINAL_STATUSES = new Set<TransactionStatus>([
  TransactionStatus.UNDETERMINED,
  TransactionStatus.CANCELED,
  TransactionStatus.VALIDATORS_TIMEOUT,
  TransactionStatus.LEADER_TIMEOUT,
]);

const FAILED_EXECUTION_RESULTS = new Set<ExecutionResult>([
  ExecutionResult.FINISHED_WITH_ERROR,
  ExecutionResult.TIMEOUT,
  ExecutionResult.NONDET_DISAGREE,
  ExecutionResult.DETERMINISTIC_VIOLATION,
]);

const DISAGREEING_TX_RESULTS = new Set<TransactionResult>([
  TransactionResult.DISAGREE,
  TransactionResult.MAJORITY_DISAGREE,
  TransactionResult.NO_MAJORITY,
  TransactionResult.DETERMINISTIC_VIOLATION,
  TransactionResult.TIMEOUT,
  TransactionResult.MAJORITY_TIMEOUT,
]);

export function evaluateFinalizedConsensus(tx: GenLayerTransaction): {
  finalized: boolean;
  agreed: boolean;
  stage: ConsensusStage;
  statusName?: TransactionStatus;
  resultName?: string;
  reason?: string;
} {
  const statusName = resolveStatusName(tx);
  const execName = resolveExecutionResultName(tx);
  const resultName = resolveTransactionResultName(tx);
  const consensusData = asRecord(
    (tx as unknown as { consensus_data?: unknown }).consensus_data
  );
  const leaderReceipts = consensusData.leader_receipt;
  const firstReceipt = Array.isArray(leaderReceipts)
    ? asRecord(leaderReceipts[0])
    : asRecord(leaderReceipts);

  if (statusName && FAILED_TERMINAL_STATUSES.has(statusName)) {
    return {
      finalized: false,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  if (tx.lifecycle?.state === "canceled") {
    return {
      finalized: false,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  // Keep polling while in any intermediate state (PENDING, PROPOSING, COMMITTING, REVEALING, ACCEPTED, etc.)
  if (statusName !== TransactionStatus.FINALIZED) {
    return {
      finalized: false,
      agreed: false,
      stage: mapStatusToConsensusStage(statusName),
      statusName,
      resultName,
    };
  }

  if (
    tx.lifecycle?.state === "finalized" &&
    tx.lifecycle.outcome &&
    tx.lifecycle.outcome !== "accepted"
  ) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  if (execName && FAILED_EXECUTION_RESULTS.has(execName)) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  if (resultName && DISAGREEING_TX_RESULTS.has(resultName)) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  const leaderExecResult = String(firstReceipt.execution_result ?? "").toUpperCase();
  if (
    firstReceipt.error ||
    leaderExecResult === "ERROR" ||
    leaderExecResult === "FINISHED_WITH_ERROR" ||
    leaderExecResult === "TIMEOUT" ||
    leaderExecResult === "NONDET_DISAGREE"
  ) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  // Strictly require BOTH FINALIZED status AND successful agreeing execution
  if (execName !== ExecutionResult.FINISHED_WITH_RETURN || !isSuccessful(tx)) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: extractTxFailureReason(tx),
    };
  }

  if (consensusData.final === false) {
    return {
      finalized: false,
      agreed: false,
      stage: "accepted",
      statusName,
      resultName,
    };
  }

  const explicitAgree =
    resultName === TransactionResult.AGREE ||
    resultName === TransactionResult.MAJORITY_AGREE;
  const voteCheck = hasAgreeingVotes(tx);

  if (!explicitAgree && voteCheck !== true) {
    return {
      finalized: true,
      agreed: false,
      stage: "error",
      statusName,
      resultName,
      reason: `Finalized transaction did not confirm agreeing consensus (result=${resultName ?? "UNVERIFIED"}).`,
    };
  }

  return {
    finalized: true,
    agreed: true,
    stage: "finalized",
    statusName,
    resultName: resultName ?? (voteCheck ? TransactionResult.MAJORITY_AGREE : undefined),
  };
}

export async function pollTransactionConsensus(params: {
  client: GenLayerClient<GenLayerChain>;
  hash: TransactionHash;
  onStageChange?: (stage: ConsensusStage, tx?: GenLayerTransaction) => void;
  intervalMs?: number;
  maxAttempts?: number;
}): Promise<GenLayerTransaction> {
  const {
    client,
    hash,
    onStageChange,
    intervalMs = 2000,
    maxAttempts = 150,
  } = params;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tx = await client.getTransaction({ hash });
    if (tx) {
      const check = evaluateFinalizedConsensus(tx);
      onStageChange?.(check.stage, tx);

      if (check.stage === "error") {
        throw new Error(check.reason ?? extractTxFailureReason(tx));
      }

      if (check.finalized && check.agreed) {
        return tx;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  onStageChange?.("error");
  throw new Error(
    `Timed out waiting for FINALIZED agreeing consensus on transaction ${hash}. Ruling is not settled — please verify status and retry.`
  );
}

export async function executeContractWrite(params: {
  networkKey: GenLayerNetworkKey;
  contractAddress: string;
  account: Account | Address;
  provider?: Eip1193Provider;
  functionName: string;
  args: Array<string | number | boolean>;
  onStageChange?: (stage: ConsensusStage, txHash?: string) => void;
}): Promise<WriteExecutionResult> {
  const {
    networkKey,
    contractAddress,
    account,
    provider,
    functionName,
    args,
    onStageChange,
  } = params;

  if (!isValidContractAddress(contractAddress)) {
    throw new Error(
      "Contract address is not configured. Set NEXT_PUBLIC_CONTRACT_ADDRESS or paste a deployed address in the top bar."
    );
  }

  const validatedAddress = contractAddress.trim() as Address;
  const client = createSignerClient({ networkKey, account, provider });

  onStageChange?.("estimating");
  const { estimate } = await estimateWriteFees({
    client,
    contractAddress: validatedAddress,
    functionName,
    args,
  });

  onStageChange?.("signing");
  const txHash = (await client.writeContract({
    address: validatedAddress,
    functionName,
    args,
    ...(estimate
      ? {
          fees: {
            distribution: estimate.distribution,
            messageAllocations: estimate.messageAllocations,
            feeValue: estimate.feeValue,
          },
        }
      : {}),
  })) as TransactionHash;

  onStageChange?.("pending", txHash);
  const receipt = await pollTransactionConsensus({
    client,
    hash: txHash,
    onStageChange: (stage) => onStageChange?.(stage, txHash),
  });

  const verification = evaluateFinalizedConsensus(receipt);
  if (!verification.finalized || !verification.agreed) {
    throw new Error(
      verification.reason ??
        "Transaction did not reach FINALIZED agreeing Optimistic Democracy consensus."
    );
  }

  return {
    txHash,
    receiptStatus: String(verification.statusName ?? TransactionStatus.FINALIZED),
    finalized: true,
    consensusAgreed: true,
    resultName: verification.resultName,
    data: receipt.data,
  };
}

export function formatGenLayerError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "object" && error !== null) {
    const obj = error as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
    if (typeof obj.shortMessage === "string") return obj.shortMessage;
    return JSON.stringify(obj);
  }
  return String(error);
}
