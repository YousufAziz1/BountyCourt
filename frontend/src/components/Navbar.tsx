"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Edit3,
  Globe,
  RefreshCw,
  Scale,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import {
  NETWORK_OPTIONS,
  isValidContractAddress,
  shortenAddress,
} from "@/lib/genlayer";
import type { GenLayerNetworkKey, SignerMode } from "@/types/bounty";

interface NavbarProps {
  networkKey: GenLayerNetworkKey;
  onNetworkChange: (network: GenLayerNetworkKey) => void;
  contractAddress: string;
  onContractAddressSave: (address: string) => void;
  signerMode: SignerMode;
  activeAddress: string | null;
  onToggleSignerMode: (mode: SignerMode) => void;
  onRotateDemoKey: () => void;
  onConnectWallet: () => Promise<void>;
  isConnectingWallet: boolean;
}

export function Navbar({
  networkKey,
  onNetworkChange,
  contractAddress,
  onContractAddressSave,
  signerMode,
  activeAddress,
  onToggleSignerMode,
  onRotateDemoKey,
  onConnectWallet,
  isConnectingWallet,
}: NavbarProps) {
  const [copied, setCopied] = useState(false);
  const [editingContract, setEditingContract] = useState(false);
  const [draftAddress, setDraftAddress] = useState(contractAddress);

  const hasValidAddress = isValidContractAddress(contractAddress);
  const currentNetwork = NETWORK_OPTIONS[networkKey];

  const handleCopyContract = async () => {
    if (!hasValidAddress) return;
    try {
      await navigator.clipboard.writeText(contractAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    onContractAddressSave(draftAddress.trim());
    setEditingContract(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Logo */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-indigo-500/20 ring-1 ring-emerald-500/40 shadow-lg shadow-emerald-950/40">
            <Scale className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                Bounty<span className="text-emerald-400">Court</span>
              </span>
              <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-block">
                AI Arbitrator
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Optimistic Democracy Dispute Resolution on GenLayer
            </p>
          </div>
        </div>

        {/* Network, Contract Pill, Signer Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Network Badge & Selector */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <Globe className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Select GenLayer Network"
              value={networkKey}
              onChange={(e) => onNetworkChange(e.target.value as GenLayerNetworkKey)}
              className="cursor-pointer bg-transparent font-medium text-slate-200 focus:outline-none"
            >
              {Object.values(NETWORK_OPTIONS).map((net) => (
                <option key={net.key} value={net.key} className="bg-slate-900 text-slate-100">
                  {net.shortLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Contract Address Copy / Edit Pill */}
          {editingContract ? (
            <form
              onSubmit={handleSaveAddress}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-slate-900 px-2 py-1"
            >
              <input
                type="text"
                value={draftAddress}
                onChange={(e) => setDraftAddress(e.target.value)}
                placeholder="0x... deployed contract"
                className="w-44 bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none sm:w-56"
              />
              <button
                type="submit"
                title="Save contract address"
                className="rounded-lg bg-emerald-500/20 p-1 text-emerald-300 hover:bg-emerald-500/30"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Cancel"
                onClick={() => {
                  setDraftAddress(contractAddress);
                  setEditingContract(false);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs">
              <span className="text-slate-500">Contract:</span>
              {hasValidAddress ? (
                <button
                  type="button"
                  onClick={handleCopyContract}
                  title={`Copy ${contractAddress}`}
                  className="flex items-center gap-1.5 font-mono text-slate-200 transition hover:text-emerald-300"
                >
                  <span>{shortenAddress(contractAddress)}</span>
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>
              ) : (
                <span className="font-mono text-amber-400">Not set</span>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraftAddress(contractAddress);
                  setEditingContract(true);
                }}
                title="Set deployed contract address"
                className="ml-1 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
              >
                <Edit3 className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Signer Mode Toggle: Instant StudioNet Demo Signer vs Browser Wallet */}
          <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900/90 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onToggleSignerMode("demo")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                signerMode === "demo"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Demo Signer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (signerMode !== "wallet") {
                  onToggleSignerMode("wallet");
                }
                if (!activeAddress || signerMode !== "wallet") {
                  void onConnectWallet();
                }
              }}
              disabled={isConnectingWallet}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                signerMode === "wallet"
                  ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>
                {isConnectingWallet
                  ? "Connecting..."
                  : signerMode === "wallet" && activeAddress
                  ? shortenAddress(activeAddress)
                  : "Connect Wallet"}
              </span>
            </button>
          </div>

          {/* Active Demo Address + Rotate Key */}
          {signerMode === "demo" && activeAddress && (
            <div className="hidden items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5 text-xs lg:flex">
              <span className="text-slate-500" title={`${currentNetwork.label} Ephemeral Signer`}>
                Signer:
              </span>
              <span className="font-mono text-emerald-300">{shortenAddress(activeAddress)}</span>
              <button
                type="button"
                onClick={onRotateDemoKey}
                title="Generate new StudioNet demo signer address"
                className="rounded p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
