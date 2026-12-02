"use client";

import React, { useState } from "react";
import { Loader2, PlusCircle, Sparkles, Zap } from "lucide-react";
import type { BountyPreset, ConsensusStage } from "@/types/bounty";

export const BOUNTY_PRESETS: BountyPreset[] = [
  {
    id: "genlayer-sdk-docs",
    label: "SDK Docs Audit",
    badge: "Live 200 Pass",
    title: "Verify GenLayerJS SDK README & Quickstart",
    description:
      "Deliver a public README or documentation page demonstrating how to install genlayer-js and initialize createClient for Intelligent Contracts.",
    acceptanceCriteria:
      "1) URL returns HTTP 200. 2) Content mentions genlayer-js installation (npm install genlayer-js) and createClient usage. 3) Examples show TypeScript/JavaScript contract interaction.",
    rewardAmount: "250 GEN",
    suggestedProofUrl:
      "https://raw.githubusercontent.com/genlayerlabs/genlayer-js/main/README.md",
    suggestedProofNotes:
      "Official genlayer-js README containing installation instructions, createClient setup, and readContract/writeContract examples.",
  },
  {
    id: "erc20-reference",
    label: "ERC-20 Reference",
    badge: "Solidity 200 Pass",
    title: "Deliver Audited ERC-20 Base Implementation",
    description:
      "Provide a clean, standard-compliant Solidity ERC-20 contract source file implementing balances, allowances, transfer, approve, and transferFrom.",
    acceptanceCriteria:
      "1) Public raw Solidity source URL returning HTTP 200. 2) Implements transfer, approve, transferFrom, and balanceOf. 3) Emits Transfer and Approval events.",
    rewardAmount: "500 USDC",
    suggestedProofUrl:
      "https://raw.githubusercontent.com/OpenZeppelin/openzeppelin-contracts/master/contracts/token/ERC20/ERC20.sol",
    suggestedProofNotes:
      "OpenZeppelin ERC20.sol standard implementation with balanceOf, transfer, approve, transferFrom, and events.",
  },
  {
    id: "api-404-dispute",
    label: "404 Dispute Test",
    badge: "Rejection Demo",
    title: "Publish Live JSON User Profile Endpoint",
    description:
      "Deploy a public REST JSON API endpoint returning a valid user profile payload (id, name, email) with HTTP 200 OK.",
    acceptanceCriteria:
      "1) Endpoint must respond with HTTP 200. 2) Response body must contain valid JSON user fields (name, email). 3) Broken or 404 endpoints must be rejected.",
    rewardAmount: "150 USDC",
    suggestedProofUrl: "https://jsonplaceholder.typicode.com/posts/999999",
    suggestedProofNotes:
      "Testing dispute rejection with a broken 404 endpoint (swap to https://jsonplaceholder.typicode.com/users/1 to pass!).",
  },
];

interface CreateBountyFormProps {
  disabled: boolean;
  isSubmitting: boolean;
  consensusStage: ConsensusStage;
  activeTxHash?: string;
  onCreateBounty: (payload: {
    title: string;
    description: string;
    rewardAmount: string;
    acceptanceCriteria: string;
  }) => Promise<boolean>;
}

const STAGE_LABEL: Partial<Record<ConsensusStage, string>> = {
  estimating: "Estimating consensus fees...",
  signing: "Signing transaction...",
  pending: "Queued for Optimistic Democracy...",
  proposing: "Leader proposing state transition...",
  committing: "Validators committing votes...",
  revealing: "Revealing validator consensus...",
  accepted: "Consensus accepted!",
  finalized: "Transaction finalized!",
};

export function CreateBountyForm({
  disabled,
  isSubmitting,
  consensusStage,
  activeTxHash,
  onCreateBounty,
}: CreateBountyFormProps) {
  const [title, setTitle] = useState("");
  const [rewardAmount, setRewardAmount] = useState("");
  const [description, setDescription] = useState("");
  const [acceptanceCriteria, setAcceptanceCriteria] = useState("");
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const applyPreset = (preset: BountyPreset) => {
    setActivePresetId(preset.id);
    setTitle(preset.title);
    setRewardAmount(preset.rewardAmount);
    setDescription(preset.description);
    setAcceptanceCriteria(preset.acceptanceCriteria);
    setValidationError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !rewardAmount.trim()) {
      setValidationError("Title, reward amount, and description are required.");
      return;
    }
    setValidationError(null);
    const ok = await onCreateBounty({
      title: title.trim(),
      description: description.trim(),
      rewardAmount: rewardAmount.trim(),
      acceptanceCriteria: acceptanceCriteria.trim(),
    });
    if (ok) {
      setTitle("");
      setRewardAmount("");
      setDescription("");
      setAcceptanceCriteria("");
      setActivePresetId(null);
    }
  };

  return (
    <aside className="glass-panel rounded-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <PlusCircle className="h-4 w-4 text-emerald-400" />
            Create Bounty
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Post deliverables & rubric on-chain for AI dispute adjudication.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300">
          <Zap className="h-3 w-3" />
          5s Presets
        </span>
      </div>

      {/* One-Click Preset Templates */}
      <div className="mt-4">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          One-Click Test Templates
        </span>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {BOUNTY_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isSubmitting}
                onClick={() => applyPreset(preset)}
                className={`group flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                  isActive
                    ? "border-emerald-500/60 bg-emerald-500/10"
                    : "border-slate-800 bg-slate-900/70 hover:border-slate-700 hover:bg-slate-900"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-slate-100 group-hover:text-emerald-300">
                    {preset.label}
                  </span>
                  <Sparkles className="h-3 w-3 text-emerald-400/70" />
                </div>
                <span className="mt-1 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                  {preset.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="bounty-title" className="block text-xs font-medium text-slate-300">
            Bounty Title
          </label>
          <input
            id="bounty-title"
            type="text"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Build ERC-20 Staking Contract"
            disabled={isSubmitting}
            className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="bounty-reward" className="block text-xs font-medium text-slate-300">
            Reward Amount
          </label>
          <input
            id="bounty-reward"
            type="text"
            maxLength={64}
            value={rewardAmount}
            onChange={(e) => setRewardAmount(e.target.value)}
            placeholder="e.g., 500 USDC or 250 GEN"
            disabled={isSubmitting}
            className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="bounty-description" className="block text-xs font-medium text-slate-300">
            Deliverable Scope
          </label>
          <textarea
            id="bounty-description"
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the exact deliverable to be verified from the proof URL..."
            disabled={isSubmitting}
            className="mt-1.5 w-full resize-none rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="bounty-criteria" className="block text-xs font-medium text-slate-300">
            Acceptance Criteria <span className="text-slate-500">(AI Rubric)</span>
          </label>
          <textarea
            id="bounty-criteria"
            rows={3}
            maxLength={2000}
            value={acceptanceCriteria}
            onChange={(e) => setAcceptanceCriteria(e.target.value)}
            placeholder="e.g., 1) Returns HTTP 200. 2) Contains working TypeScript code and tests."
            disabled={isSubmitting}
            className="mt-1.5 w-full resize-none rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
          />
        </div>

        {validationError && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {validationError}
          </p>
        )}

        {isSubmitting && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <div className="flex items-center gap-2 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              <span>{STAGE_LABEL[consensusStage] ?? "Submitting bounty on-chain..."}</span>
            </div>
            {activeTxHash && (
              <p className="mt-1 truncate font-mono text-[11px] text-amber-300/80">
                Tx: {activeTxHash}
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={disabled || isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-950/50 transition hover:from-emerald-400 hover:to-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Publishing Bounty...</span>
            </>
          ) : (
            <>
              <PlusCircle className="h-4 w-4" />
              <span>Publish Bounty On-Chain</span>
            </>
          )}
        </button>
      </form>
    </aside>
  );
}
