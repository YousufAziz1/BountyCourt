"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Gavel,
  Info,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import type { Account, Address } from "genlayer-js/types";
import { BountyCard } from "@/components/BountyCard";
import { CreateBountyForm } from "@/components/CreateBountyForm";
import { Navbar } from "@/components/Navbar";
import { StatsBar } from "@/components/StatsBar";
import {
  NETWORK_OPTIONS,
  connectBrowserWallet,
  executeContractWrite,
  fetchBounties,
  fetchBountyStats,
  formatGenLayerError,
  getConfiguredContractAddress,
  getDefaultNetworkKey,
  getOrCreateDemoAccount,
  isValidContractAddress,
  rotateDemoAccount,
  setCustomContractAddress,
} from "@/lib/genlayer";
import type {
  Bounty,
  BountyFilterTab,
  BountyStats,
  ConsensusStage,
  GenLayerNetworkKey,
  SignerMode,
  ToastMessage,
} from "@/types/bounty";

export default function HomePage() {
  const [networkKey, setNetworkKey] = useState<GenLayerNetworkKey>(() =>
    getDefaultNetworkKey()
  );
  const [contractAddress, setContractAddress] = useState<string>("");
  const [signerMode, setSignerMode] = useState<SignerMode>("demo");
  const [demoAccount, setDemoAccount] = useState<Account | null>(null);
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [isConnectingWallet, setIsConnectingWallet] = useState(false);

  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [stats, setStats] = useState<BountyStats>({
    total: 0,
    open: 0,
    approved: 0,
    rejected: 0,
  });
  const [isLoadingBounties, setIsLoadingBounties] = useState(false);

  const [activeTab, setActiveTab] = useState<BountyFilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [isCreating, setIsCreating] = useState(false);
  const [createStage, setCreateStage] = useState<ConsensusStage>("idle");
  const [createTxHash, setCreateTxHash] = useState<string | undefined>();

  const [busyBountyId, setBusyBountyId] = useState<number | null>(null);
  const [judgeStage, setJudgeStage] = useState<ConsensusStage>("idle");
  const [judgeTxHash, setJudgeTxHash] = useState<string | undefined>();
  const [judgeError, setJudgeError] = useState<{
    bountyId: number;
    message: string;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [inlineContractInput, setInlineContractInput] = useState("");

  const addToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 6500);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  // Initialize persisted demo signer and contract address client-side
  useEffect(() => {
    const initialAddress = getConfiguredContractAddress();
    setContractAddress(initialAddress);
    setInlineContractInput(initialAddress);
    setDemoAccount(getOrCreateDemoAccount());
  }, []);

  const activeAddress = useMemo(() => {
    if (signerMode === "wallet") {
      return walletAddress ?? null;
    }
    return demoAccount?.address ?? null;
  }, [signerMode, walletAddress, demoAccount]);

  const hasValidContract = isValidContractAddress(contractAddress);

  const loadDocket = useCallback(
    async (silent = false) => {
      if (!isValidContractAddress(contractAddress)) {
        setBounties([]);
        setStats({ total: 0, open: 0, approved: 0, rejected: 0 });
        return;
      }

      if (!silent) {
        setIsLoadingBounties(true);
      }

      try {
        const [items, liveStats] = await Promise.all([
          fetchBounties(networkKey, contractAddress),
          fetchBountyStats(networkKey, contractAddress),
        ]);
        setBounties(items);
        setStats(liveStats);
      } catch (err) {
        addToast({
          type: "error",
          title: "Failed to load on-chain docket",
          description: formatGenLayerError(err),
        });
      } finally {
        setIsLoadingBounties(false);
      }
    },
    [contractAddress, networkKey, addToast]
  );

  useEffect(() => {
    void loadDocket();
  }, [loadDocket]);

  const handleSaveContractAddress = (address: string) => {
    const trimmed = address.trim();
    if (trimmed && !isValidContractAddress(trimmed)) {
      addToast({
        type: "error",
        title: "Invalid contract address",
        description: "Provide a valid 42-character 0x contract address.",
      });
      return;
    }
    setCustomContractAddress(trimmed);
    setContractAddress(trimmed);
    setInlineContractInput(trimmed);
    addToast({
      type: "info",
      title: trimmed ? "Contract address updated" : "Cleared custom contract address",
      description: trimmed || "Reverted to environment configuration.",
    });
  };

  const handleConnectWallet = async () => {
    setIsConnectingWallet(true);
    try {
      const addr = await connectBrowserWallet(networkKey);
      setWalletAddress(addr);
      setSignerMode("wallet");
      addToast({
        type: "success",
        title: "Browser wallet connected",
        description: `Signing as ${addr.slice(0, 6)}...${addr.slice(-4)} on ${NETWORK_OPTIONS[networkKey].shortLabel}.`,
      });
    } catch (err) {
      setSignerMode("demo");
      addToast({
        type: "error",
        title: "Wallet connection failed",
        description: formatGenLayerError(err),
      });
    } finally {
      setIsConnectingWallet(false);
    }
  };

  const handleRotateDemoKey = () => {
    const next = rotateDemoAccount();
    setDemoAccount(next);
    addToast({
      type: "info",
      title: "Rotated StudioNet Demo Signer",
      description: `New active signer: ${next.address.slice(0, 6)}...${next.address.slice(-4)}`,
    });
  };

  const resolveActiveSigner = async (): Promise<{
    account: Account | Address;
    provider?: typeof window.ethereum;
  }> => {
    if (signerMode === "wallet") {
      if (!walletAddress || typeof window === "undefined" || !window.ethereum) {
        const connected = await connectBrowserWallet(networkKey);
        setWalletAddress(connected);
        return { account: connected, provider: window.ethereum };
      }
      return { account: walletAddress, provider: window.ethereum };
    }
    const account = demoAccount ?? getOrCreateDemoAccount();
    if (!demoAccount) setDemoAccount(account);
    return { account };
  };

  const handleCreateBounty = async (payload: {
    title: string;
    description: string;
    rewardAmount: string;
    acceptanceCriteria: string;
  }): Promise<boolean> => {
    setIsCreating(true);
    setCreateStage("estimating");
    setCreateTxHash(undefined);

    try {
      const { account, provider } = await resolveActiveSigner();
      const result = await executeContractWrite({
        networkKey,
        contractAddress,
        account,
        provider,
        functionName: "create_bounty",
        args: [
          payload.title,
          payload.description,
          payload.rewardAmount,
          payload.acceptanceCriteria,
        ],
        onStageChange: (stage, txHash) => {
          setCreateStage(stage);
          if (txHash) setCreateTxHash(txHash);
        },
      });

      addToast({
        type: "success",
        title: "Bounty published on GenLayer",
        description: `"${payload.title}" reached ${result.receiptStatus} consensus.`,
        txHash: result.txHash,
      });

      await loadDocket(true);
      return true;
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to publish bounty",
        description: formatGenLayerError(err),
      });
      return false;
    } finally {
      setIsCreating(false);
      setCreateStage("idle");
      setCreateTxHash(undefined);
    }
  };

  const handleJudgeBounty = async (payload: {
    bountyId: number;
    proofUrl: string;
    proofNotes: string;
  }) => {
    setBusyBountyId(payload.bountyId);
    setJudgeStage("estimating");
    setJudgeTxHash(undefined);
    setJudgeError((prev) => (prev?.bountyId === payload.bountyId ? null : prev));

    try {
      const { account, provider } = await resolveActiveSigner();
      const result = await executeContractWrite({
        networkKey,
        contractAddress,
        account,
        provider,
        functionName: "submit_proof",
        args: [payload.bountyId, payload.proofUrl, payload.proofNotes],
        onStageChange: (stage, txHash) => {
          setJudgeStage(stage);
          if (txHash) setJudgeTxHash(txHash);
        },
      });

      if (!result.finalized || !result.consensusAgreed) {
        throw new Error(
          `Transaction ended in ${result.receiptStatus} without finalized agreeing consensus.`
        );
      }

      addToast({
        type: "success",
        title: `AI Court ruling finalized on Bounty #${payload.bountyId}`,
        description: `Consensus ${result.receiptStatus}${
          result.resultName ? ` (${result.resultName})` : ""
        }. Fetching finalized state.`,
        txHash: result.txHash,
      });

      await loadDocket(true);
    } catch (err) {
      const message = formatGenLayerError(err);
      setJudgeError({ bountyId: payload.bountyId, message });
      addToast({
        type: "error",
        title: `Ruling not settled for Bounty #${payload.bountyId}`,
        description: message,
      });
    } finally {
      setBusyBountyId(null);
      setJudgeStage("idle");
      setJudgeTxHash(undefined);
    }
  };

  const handleReopenBounty = async (bountyId: number) => {
    setBusyBountyId(bountyId);
    setJudgeStage("estimating");
    setJudgeTxHash(undefined);

    try {
      const { account, provider } = await resolveActiveSigner();
      const result = await executeContractWrite({
        networkKey,
        contractAddress,
        account,
        provider,
        functionName: "reopen_bounty",
        args: [bountyId],
        onStageChange: (stage, txHash) => {
          setJudgeStage(stage);
          if (txHash) setJudgeTxHash(txHash);
        },
      });

      addToast({
        type: "info",
        title: `Bounty #${bountyId} reopened`,
        description: `Contract state updated (${result.receiptStatus}). Ready for revised proof.`,
        txHash: result.txHash,
      });

      await loadDocket(true);
    } catch (err) {
      addToast({
        type: "error",
        title: `Could not reopen Bounty #${bountyId}`,
        description: formatGenLayerError(err),
      });
    } finally {
      setBusyBountyId(null);
      setJudgeStage("idle");
      setJudgeTxHash(undefined);
    }
  };

  const hasRejectedAttempt = useCallback((item: Bounty): boolean => {
    if (item.status === "REJECTED") return true;
    if (item.attempts.some((attempt) => attempt.verdict === "REJECTED")) {
      return true;
    }
    return item.attempts.length === 0 && item.aiVerdict === "REJECTED";
  }, []);

  const filteredBounties = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return bounties.filter((item) => {
      if (activeTab === "OPEN" && item.status !== "OPEN") {
        return false;
      }
      if (activeTab === "APPROVED" && item.status !== "APPROVED") {
        return false;
      }
      if (activeTab === "REJECTED" && !hasRejectedAttempt(item)) {
        return false;
      }
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.rewardAmount.toLowerCase().includes(query) ||
        item.creator.toLowerCase().includes(query) ||
        String(item.id) === query
      );
    });
  }, [bounties, activeTab, searchQuery, hasRejectedAttempt]);

  const rejectedBountiesCount = useMemo(
    () => (bounties.length > 0 ? bounties.filter(hasRejectedAttempt).length : stats.rejected),
    [bounties, hasRejectedAttempt, stats.rejected]
  );

  const filterTabs: Array<{ key: BountyFilterTab; label: string; count: number }> = [
    { key: "ALL", label: "All", count: stats.total },
    { key: "OPEN", label: "Open", count: stats.open },
    { key: "APPROVED", label: "Approved", count: stats.approved },
    { key: "REJECTED", label: "Rejected", count: rejectedBountiesCount },
  ];

  return (
    <div className="min-h-screen">
      <Navbar
        networkKey={networkKey}
        onNetworkChange={(next) => {
          setNetworkKey(next);
          addToast({
            type: "info",
            title: `Switched to ${NETWORK_OPTIONS[next].label}`,
            description: NETWORK_OPTIONS[next].rpcUrl,
          });
        }}
        contractAddress={contractAddress}
        onContractAddressSave={handleSaveContractAddress}
        signerMode={signerMode}
        activeAddress={activeAddress}
        onToggleSignerMode={setSignerMode}
        onRotateDemoKey={handleRotateDemoKey}
        onConnectWallet={handleConnectWallet}
        isConnectingWallet={isConnectingWallet}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Hero Banner */}
        <section className="glass-panel relative overflow-hidden rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                <Gavel className="h-3.5 w-3.5" />
                <span>Autonomous On-Chain AI Court • GenLayer Intelligent Contracts</span>
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Verify freelance deliverables with live web proofs &amp; AI consensus.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Post a bounty with natural-language acceptance criteria. Contributors submit a
                public URL, and GenLayer validators independently fetch the live deliverable and
                adjudicate under Optimistic Democracy.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <a
                href="https://studio.genlayer.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <span>Open GenLayer Studio</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* Contract Setup Prompt when NEXT_PUBLIC_CONTRACT_ADDRESS is unset */}
        {!hasValidContract && (
          <section className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                <div>
                  <h2 className="text-sm font-semibold text-amber-200">
                    Connect a deployed BountyCourt Intelligent Contract
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-amber-200/80">
                    Deploy <code className="font-mono text-amber-100">contracts/bounty_court.py</code>{" "}
                    in GenLayer Studio, then paste the contract address below or set{" "}
                    <code className="font-mono text-amber-100">NEXT_PUBLIC_CONTRACT_ADDRESS</code>{" "}
                    in <code className="font-mono text-amber-100">frontend/.env.local</code>.
                  </p>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveContractAddress(inlineContractInput);
                }}
                className="flex w-full max-w-md items-center gap-2"
              >
                <input
                  type="text"
                  value={inlineContractInput}
                  onChange={(e) => setInlineContractInput(e.target.value)}
                  placeholder="0x... paste deployed contract address"
                  className="w-full rounded-xl border border-amber-500/30 bg-slate-950/80 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  Connect
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Live Counters */}
        <StatsBar stats={stats} isLoading={isLoadingBounties} />

        {/* Main Workspace Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Create Bounty Form */}
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="lg:sticky lg:top-20">
              <CreateBountyForm
                disabled={!hasValidContract}
                isSubmitting={isCreating}
                consensusStage={createStage}
                activeTxHash={createTxHash}
                onCreateBounty={handleCreateBounty}
              />
            </div>
          </div>

          {/* Right Column: Docket Controls & Bounty Cards */}
          <section className="space-y-4 lg:col-span-7 xl:col-span-8">
            <div className="glass-panel flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
              {/* Filter Tabs */}
              <div
                role="tablist"
                aria-label="Filter bounties by status"
                className="flex flex-wrap items-center gap-1.5"
              >
                {filterTabs.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                          : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                          active ? "bg-emerald-500/20 text-emerald-200" : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search & Refresh */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-48">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search bounties..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-950/70 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadDocket()}
                  disabled={isLoadingBounties || !hasValidContract}
                  title="Refresh on-chain state"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingBounties ? "animate-spin text-emerald-400" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Bounty Feed */}
            {!hasValidContract ? (
              <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
                <ShieldAlert className="h-10 w-10 text-amber-400/80" />
                <h3 className="mt-3 text-base font-semibold text-white">
                  Awaiting Contract Connection
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  Once your BountyCourt contract address is connected above, all on-chain bounties,
                  live proof submissions, and AI verdicts will appear here.
                </p>
              </div>
            ) : isLoadingBounties && bounties.length === 0 ? (
              <div className="space-y-4">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="glass-panel h-52 animate-pulse rounded-2xl border border-slate-800/80 p-5"
                  />
                ))}
              </div>
            ) : filteredBounties.length === 0 ? (
              <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
                <Gavel className="h-10 w-10 text-slate-600" />
                <h3 className="mt-3 text-base font-semibold text-slate-200">
                  {bounties.length === 0
                    ? "No bounties on the docket yet"
                    : "No bounties match your filter"}
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  {bounties.length === 0
                    ? "Pick any 1-click preset template on the left to publish your first bounty in 5 seconds."
                    : "Try switching filter tabs or clearing your search query."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredBounties.map((bounty) => (
                  <BountyCard
                    key={bounty.id}
                    bounty={bounty}
                    activeAddress={activeAddress}
                    consensusStage={busyBountyId === bounty.id ? judgeStage : "idle"}
                    activeTxHash={busyBountyId === bounty.id ? judgeTxHash : undefined}
                    consensusError={
                      judgeError?.bountyId === bounty.id ? judgeError.message : null
                    }
                    isBusy={busyBountyId === bounty.id}
                    onDismissConsensusError={(id) =>
                      setJudgeError((prev) => (prev?.bountyId === id ? null : prev))
                    }
                    onJudgeBounty={handleJudgeBounty}
                    onReopenBounty={handleReopenBounty}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Toast Notification Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === "success"
              ? CheckCircle2
              : toast.type === "error"
              ? XCircle
              : Info;
          const tone =
            toast.type === "success"
              ? "border-emerald-500/40 bg-slate-900/95 text-emerald-300"
              : toast.type === "error"
              ? "border-rose-500/40 bg-slate-900/95 text-rose-300"
              : "border-indigo-500/40 bg-slate-900/95 text-indigo-300";

          return (
            <div
              key={toast.id}
              className={`flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl ${tone}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 break-words text-xs text-slate-300">
                    {toast.description}
                  </p>
                )}
                {toast.txHash && (
                  <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                    Tx: {toast.txHash}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-md p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
