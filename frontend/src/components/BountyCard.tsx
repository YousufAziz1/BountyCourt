"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gavel,
  Globe,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from "lucide-react";
import { BOUNTY_PRESETS } from "@/components/CreateBountyForm";
import { shortenAddress } from "@/lib/genlayer";
import type { Bounty, ConsensusStage, SubmissionAttempt } from "@/types/bounty";

interface BountyCardProps {
  bounty: Bounty;
  activeAddress: string | null;
  consensusStage: ConsensusStage;
  activeTxHash?: string;
  consensusError?: string | null;
  isBusy: boolean;
  onDismissConsensusError?: (bountyId: number) => void;
  onJudgeBounty: (payload: {
    bountyId: number;
    proofUrl: string;
    proofNotes: string;
  }) => Promise<void>;
  onReopenBounty: (bountyId: number) => Promise<void>;
}

const CONSENSUS_STEPS: Array<{ key: ConsensusStage[]; label: string }> = [
  { key: ["estimating", "signing"], label: "Sign & Fees" },
  { key: ["pending", "proposing"], label: "Leader Web + AI" },
  { key: ["committing"], label: "Validators Commit" },
  { key: ["revealing"], label: "Reveal Votes" },
  { key: ["accepted"], label: "Accepted -> Finalizing" },
  { key: ["finalized"], label: "Finalized" },
];

function getStepProgressIndex(stage: ConsensusStage): number {
  const idx = CONSENSUS_STEPS.findIndex((step) => step.key.includes(stage));
  return idx === -1 ? 0 : idx;
}

export function BountyCard({
  bounty,
  activeAddress,
  consensusStage,
  activeTxHash,
  consensusError,
  isBusy,
  onDismissConsensusError,
  onJudgeBounty,
  onReopenBounty,
}: BountyCardProps) {
  const [proofUrl, setProofUrl] = useState("");
  const [proofNotes, setProofNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const rejectedAttempts = useMemo<SubmissionAttempt[]>(() => {
    const attempts = bounty.attempts ?? [];
    const rejected = attempts.filter((item) => item.verdict === "REJECTED");
    if (rejected.length > 0) {
      return [...rejected].reverse();
    }
    if (attempts.length === 0 && bounty.aiVerdict === "REJECTED" && bounty.proofUrl) {
      return [
        {
          attemptNumber: Math.max(1, bounty.submissionsCount),
          submitter: bounty.submitter,
          proofUrl: bounty.proofUrl,
          proofNotes: bounty.proofNotes,
          verdict: "REJECTED",
          score: bounty.aiScore,
          summary: bounty.aiSummary,
          evidenceStatus: bounty.evidenceStatus,
          hasEvidence: bounty.evidenceStatus >= 200 && bounty.evidenceStatus < 300,
        },
      ];
    }
    return [];
  }, [bounty]);

  const matchingPreset = useMemo(
    () =>
      BOUNTY_PRESETS.find(
        (preset) => preset.title.toLowerCase() === bounty.title.toLowerCase()
      ),
    [bounty.title]
  );

  const isCreator =
    Boolean(activeAddress) &&
    bounty.creator.toLowerCase() === activeAddress?.toLowerCase();

  const isSubmitter =
    Boolean(activeAddress) &&
    Boolean(bounty.submitter) &&
    bounty.submitter.toLowerCase() === activeAddress?.toLowerCase();

  const statusStyles = {
    OPEN: {
      badge: "border-amber-500/30 bg-amber-500/15 text-amber-300",
      cardBorder: "border-slate-800/80 hover:border-amber-500/40",
      icon: Clock,
      label: "Open for Proof",
    },
    APPROVED: {
      badge: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
      cardBorder: "border-emerald-500/30 hover:border-emerald-500/50",
      icon: CheckCircle2,
      label: "Approved",
    },
    REJECTED: {
      badge: "border-rose-500/35 bg-rose-500/15 text-rose-300",
      cardBorder: "border-rose-500/30 hover:border-rose-500/50",
      icon: XCircle,
      label: "Rejected",
    },
  }[bounty.status];

  const StatusIcon = statusStyles.icon;

  const handleJudgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = proofUrl.trim();
    if (!trimmed) {
      setFormError("Please enter a public proof URL (https://...).");
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(trimmed)) {
      setFormError("Proof URL must start with http:// or https:// without spaces.");
      return;
    }
    setFormError(null);
    await onJudgeBounty({
      bountyId: bounty.id,
      proofUrl: trimmed,
      proofNotes: proofNotes.trim(),
    });
  };

  const applySampleProof = (url: string, notes: string) => {
    setProofUrl(url);
    setProofNotes(notes);
    setFormError(null);
  };

  const activeStepIdx = getStepProgressIndex(consensusStage);

  return (
    <article
      className={`glass-panel rounded-2xl border p-5 transition duration-200 ${statusStyles.cardBorder}`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-slate-300">
            #{bounty.id}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusStyles.badge}`}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            {statusStyles.label}
          </span>
          {bounty.submissionsCount > 0 && (
            <span className="rounded-full border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-[11px] text-slate-400">
              {bounty.submissionsCount}{" "}
              {bounty.submissionsCount === 1 ? "ruling" : "rulings"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            {bounty.rewardAmount}
          </span>
        </div>
      </div>

      {/* Title & Metadata */}
      <div className="mt-3">
        <h3 className="text-lg font-semibold tracking-tight text-white">{bounty.title}</h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1 font-mono">
            <User className="h-3.5 w-3.5 text-slate-500" />
            Creator: {shortenAddress(bounty.creator)}
            {isCreator && (
              <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-emerald-300">
                You
              </span>
            )}
          </span>
          {(bounty.winner || bounty.submitter) && (
            <span className="inline-flex items-center gap-1 font-mono">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
              {bounty.status === "APPROVED" ? "Winner" : "Latest Submitter"}:{" "}
              {shortenAddress(bounty.winner || bounty.submitter)}
              {isSubmitter && (
                <span className="ml-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-indigo-300">
                  You
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Scope & Criteria */}
      <p className="mt-3 text-sm leading-relaxed text-slate-300">{bounty.description}</p>

      {bounty.acceptanceCriteria && (
        <div className="mt-3 rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Acceptance Rubric
          </span>
          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-300">
            {bounty.acceptanceCriteria}
          </p>
        </div>
      )}

      {/* OPEN: Inline Proof Submission + Optimistic Democracy Consensus Loader */}
      {bounty.status === "OPEN" && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Gavel className="h-3.5 w-3.5" />
              Submit Deliverable Proof
            </h4>

            <div className="flex flex-wrap items-center gap-1.5">
              {matchingPreset ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    applySampleProof(
                      matchingPreset.suggestedProofUrl,
                      matchingPreset.suggestedProofNotes
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  Fill Preset Proof URL
                </button>
              ) : null}
              {matchingPreset?.id === "api-404-dispute" && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    applySampleProof(
                      "https://jsonplaceholder.typicode.com/users/1",
                      "Live HTTP 200 JSON user profile endpoint returning valid id, name, and email."
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-300 transition hover:bg-indigo-500/20 disabled:opacity-50"
                >
                  Use Valid 200 URL
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleJudgeSubmit} className="mt-3 space-y-3">
            <div>
              <input
                type="url"
                value={proofUrl}
                onChange={(e) => setProofUrl(e.target.value)}
                disabled={isBusy}
                placeholder="https://raw.githubusercontent.com/... or live endpoint URL"
                className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
              />
            </div>

            <div>
              <textarea
                rows={2}
                maxLength={2000}
                value={proofNotes}
                onChange={(e) => setProofNotes(e.target.value)}
                disabled={isBusy}
                placeholder="Optional contributor notes explaining how the URL fulfills the bounty criteria..."
                className="w-full resize-none rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
              />
            </div>

            {formError && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                {formError}
              </p>
            )}

            {consensusError && !isBusy && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div>
                      <p className="font-semibold text-rose-200">
                        Ruling Not Settled — Failed Finalized Agreeing Consensus
                      </p>
                      <p className="mt-1 leading-relaxed text-rose-300/90">
                        {consensusError}
                      </p>
                      <p className="mt-1 text-[11px] text-rose-400/90">
                        The transaction did not reach FINALIZED agreeing consensus, so no outcome was marked as settled. You can inspect details and retry.
                      </p>
                    </div>
                  </div>
                  {onDismissConsensusError && (
                    <button
                      type="button"
                      onClick={() => onDismissConsensusError(bounty.id)}
                      className="shrink-0 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Live Optimistic Democracy Consensus Status Loader */}
            {isBusy && consensusStage !== "idle" && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-200">
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    Awaiting FINALIZED Agreeing Consensus
                  </span>
                  <span className="font-mono text-[11px] uppercase text-amber-300">
                    {consensusStage}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {CONSENSUS_STEPS.map((step, index) => {
                    const completed = index < activeStepIdx;
                    const current = index === activeStepIdx;
                    return (
                      <div key={step.label} className="space-y-1">
                        <div
                          className={`h-1.5 w-full rounded-full transition-all ${
                            completed
                              ? "bg-emerald-400"
                              : current
                              ? "animate-pulse bg-amber-400"
                              : "bg-slate-800"
                          }`}
                        />
                        <p
                          className={`truncate text-center text-[10px] ${
                            completed
                              ? "text-emerald-300"
                              : current
                              ? "font-semibold text-amber-200"
                              : "text-slate-500"
                          }`}
                        >
                          {step.label}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {activeTxHash && (
                  <p className="mt-2 truncate font-mono text-[11px] text-slate-400">
                    Tx: {activeTxHash}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-950 shadow-lg shadow-amber-950/40 transition hover:from-amber-400 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Judging Deliverable via GenLayer Consensus...</span>
                </>
              ) : (
                <>
                  <Gavel className="h-4 w-4" />
                  <span>Submit Proof &amp; Judge with GenLayer AI</span>
                </>
              )}
            </button>
          </form>

          {/* Past Rejected Attempts (Bounty stays OPEN for legitimate contributors) */}
          {rejectedAttempts.length > 0 && (
            <div className="mt-4 space-y-2.5 border-t border-slate-800/80 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                  <XCircle className="h-3.5 w-3.5" />
                  Prior Rejected {rejectedAttempts.length === 1 ? "Attempt" : "Attempts"} (
                  {rejectedAttempts.length}) — Bounty Still Open
                </span>
                <span className="text-[11px] text-slate-400">
                  Failed attempts do not close open bounties
                </span>
              </div>

              {rejectedAttempts.slice(0, 3).map((attempt) => (
                <div
                  key={`${attempt.attemptNumber}-${attempt.proofUrl}`}
                  className="rounded-xl border border-rose-500/25 bg-rose-950/20 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                        Attempt #{attempt.attemptNumber}: REJECTED
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        <Globe className="h-2.5 w-2.5 text-slate-400" />
                        HTTP {attempt.evidenceStatus > 0 ? attempt.evidenceStatus : "ERR"}
                      </span>
                      {attempt.submitter && (
                        <span className="font-mono text-[11px] text-slate-400">
                          by {shortenAddress(attempt.submitter)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-rose-400"
                          style={{
                            width: `${Math.max(0, Math.min(100, attempt.score))}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs font-bold text-rose-300">
                        {attempt.score}/100
                      </span>
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-200">
                    {attempt.summary}
                  </p>

                  {attempt.proofUrl && (
                    <a
                      href={attempt.proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-slate-400 underline decoration-slate-700 underline-offset-4 transition hover:text-rose-300"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span className="truncate">{attempt.proofUrl}</span>
                    </a>
                  )}
                </div>
              ))}
              {rejectedAttempts.length > 3 && (
                <p className="text-[11px] text-slate-500">
                  + {rejectedAttempts.length - 3} earlier rejected submission(s) recorded on-chain.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* APPROVED / Legacy REJECTED: Finalized On-Chain AI Verdict + Score + Summary */}
      {bounty.status !== "OPEN" && (
        <div
          className={`mt-4 rounded-xl border p-4 ${
            bounty.status === "APPROVED"
              ? "border-emerald-500/30 bg-emerald-950/20"
              : "border-rose-500/30 bg-rose-950/20"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  bounty.status === "APPROVED"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                <Gavel className="h-3.5 w-3.5" />
                Finalized Verdict: {bounty.aiVerdict}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1 font-mono text-[11px] text-slate-300">
                <Globe className="h-3 w-3 text-slate-400" />
                HTTP {bounty.evidenceStatus > 0 ? bounty.evidenceStatus : "ERR"}
              </span>
            </div>

            {/* Score Gauge */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-slate-400">AI Score</span>
              <div className="flex items-center gap-2">
                <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      bounty.aiScore >= 70 ? "bg-emerald-400" : "bg-rose-400"
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, bounty.aiScore))}%` }}
                  />
                </div>
                <span
                  className={`font-mono text-sm font-bold ${
                    bounty.aiScore >= 70 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {bounty.aiScore}/100
                </span>
              </div>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-slate-200">{bounty.aiSummary}</p>

          {bounty.proofUrl && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-3 text-xs">
              <a
                href={bounty.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-slate-300 underline decoration-slate-700 underline-offset-4 transition hover:text-emerald-300 hover:decoration-emerald-500"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{bounty.proofUrl}</span>
              </a>

              {bounty.status === "REJECTED" && isCreator && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onReopenBounty(bounty.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-50"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  <span>Reopen Bounty</span>
                </button>
              )}
            </div>
          )}

          {bounty.proofNotes && (
            <p className="mt-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">Contributor notes:</span>{" "}
              {bounty.proofNotes}
            </p>
          )}

          {bounty.status === "APPROVED" && rejectedAttempts.length > 0 && (
            <p className="mt-2 text-[11px] text-slate-400">
              Settled after {bounty.submissionsCount} submission(s) (including{" "}
              {rejectedAttempts.length} prior rejected attempt
              {rejectedAttempts.length === 1 ? "" : "s"}).
            </p>
          )}
        </div>
      )}
    </article>
  );
}
