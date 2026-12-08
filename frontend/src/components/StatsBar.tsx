"use client";

import React from "react";
import { CheckCircle2, Clock, Gavel, XCircle } from "lucide-react";
import type { BountyStats } from "@/types/bounty";

interface StatsBarProps {
  stats: BountyStats;
  isLoading: boolean;
}

export function StatsBar({ stats, isLoading }: StatsBarProps) {
  const decidedCount = stats.approved + stats.rejected;
  const approvalRate =
    decidedCount > 0 ? Math.round((stats.approved / decidedCount) * 100) : null;

  const cards = [
    {
      label: "Total Bounties",
      value: stats.total,
      sublabel: decidedCount > 0 ? `${decidedCount} adjudicated` : "On-chain docket",
      icon: Gavel,
      accent: "text-slate-200",
      badgeBg: "bg-slate-800/80 text-slate-300 ring-slate-700/80",
      borderHover: "hover:border-slate-700",
    },
    {
      label: "Open",
      value: stats.open,
      sublabel: "Awaiting proof & AI verdict",
      icon: Clock,
      accent: "text-amber-400",
      badgeBg: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
      borderHover: "hover:border-amber-500/40",
    },
    {
      label: "Approved",
      value: stats.approved,
      sublabel: approvalRate !== null ? `${approvalRate}% approval rate` : "Verified deliverables",
      icon: CheckCircle2,
      accent: "text-emerald-400",
      badgeBg: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
      borderHover: "hover:border-emerald-500/40",
    },
    {
      label: "Rejected",
      value: stats.rejected,
      sublabel: "Rejected proof attempts (open bounties stay open)",
      icon: XCircle,
      accent: "text-rose-400",
      badgeBg: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
      borderHover: "hover:border-rose-500/40",
    },
  ];

  return (
    <section aria-label="BountyCourt live metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`glass-panel rounded-2xl p-4 transition duration-200 ${card.borderHover}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl ring-1 ${card.badgeBg}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              {isLoading ? (
                <div className="h-8 w-14 animate-pulse rounded-lg bg-slate-800" />
              ) : (
                <span className={`text-2xl font-bold tabular-nums sm:text-3xl ${card.accent}`}>
                  {card.value}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">{card.sublabel}</p>
          </div>
        );
      })}
    </section>
  );
}
