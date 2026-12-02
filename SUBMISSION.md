# BountyCourt — GenLayer Builder Portal Submission

## Project Name
**BountyCourt**

## Tagline
Autonomous AI-powered freelance and bounty dispute adjudicator on GenLayer—verifying live web deliverables with Optimistic Democracy consensus.

## Category
AI Agents / Dispute Resolution / Decentralized Governance / Developer Tooling

---

## Problem Statement
Freelance marketplaces, Web3 grant programs, and open-source bounty boards face a persistent bottleneck: **deliverable verification**. Smart contract escrows can hold and release funds deterministically, but they cannot read a GitHub repository, inspect a live API endpoint, or judge whether submitted work satisfies natural-language acceptance criteria. As a result, platforms fall back to centralized moderators, multi-sig committees, or slow human arbitration.

## Solution Overview
**BountyCourt** moves deliverable verification and dispute adjudication directly on-chain using **GenLayer Intelligent Contracts**:
- **Natural-Language Acceptance Rubrics**: Bounty creators define deliverables, reward metadata, and plain-English acceptance criteria on-chain (`create_bounty`).
- **Live Web Proof Fetching**: Contributors submit any public proof URL (raw GitHub source, README, documentation, or JSON endpoint) via `submit_proof`.
- **Two-Stage Optimistic Democracy Consensus**:
  1. **Web Reachability Check (`gl.eq_principle.strict_eq` + `gl.nondet.web.get`)**: Validators fetch the submitted proof URL and reach strict consensus on the HTTP response status.
  2. **AI Adjudication (`gl.vm.run_nondet` + `gl.nondet.exec_prompt`)**: The leader extracts clean readable content from the live HTTP response and evaluates it against the bounty rubric, returning a structured JSON ruling (`verdict`, `score`, `summary`). Validators independently fetch and judge the same evidence, confirming identical verdict (`APPROVED` vs `REJECTED`) and score consistency (`<= 25` points variance).
- **Fair Creator Reopen Workflow**: If a submission is `REJECTED` (e.g., broken link or incomplete deliverable), the bounty creator can call `reopen_bounty` so the contributor can fix issues and submit revised proof, while `APPROVED` verdicts remain permanently settled.

---

## Technical Architecture & Stack
- **Intelligent Contract**: Python (`contracts/bounty_court.py`) targeting GenLayer Studio v0.123.3 (`v0.4.0`) using `gl.contract.Contract`, `gl.storage.TreeMap`, `gl.storage.DynArray`, `gl.nondet.web.get`, `gl.nondet.exec_prompt`, `gl.eq_principle.strict_eq`, `gl.vm.run_nondet`, and `gl.vm.UserError`.
- **Contract Testing**: `genlayer-test` (`gltest`) Direct Mode test suite (`tests/test_bounty_court.py`) using `direct_vm`, `direct_deploy`, `mock_web`, `mock_llm`, `expect_revert`, and `run_validator` to verify both happy-path consensus and dishonest/divergent leader rejection.
- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, and `genlayer-js` (`studionet`, `testnetBradbury`, and `localnet` support), featuring:
  - Instant **StudioNet Demo Signer** (`createAccount` persisted in `localStorage`) + **Browser Wallet** (`window.ethereum`) toggle
  - Live **Fee Estimation** (`estimateTransactionFeesForWrite`) & multi-stage **Optimistic Democracy Consensus Loader**
  - **3 One-Click Preset Templates** with real live HTTP 200 / HTTP 404 test URLs for a 30-second end-to-end walkthrough
  - Live docket metrics (`StatsBar`), filter tabs (`All` / `Open` / `Approved` / `Rejected`), search, and toast notifications

---

## How to Test Live
- **Repository**: https://github.com/YousufAziz1/BountyCourt
- **Deployed StudioNet Contract**: `0xC5ee58381d1203E071e455B563cc5B795fDC147C`

1. Deploy `contracts/bounty_court.py` on **GenLayer Studio** (`studio.genlayer.com`) with zero constructor arguments (or connect to `0xC5ee58381d1203E071e455B563cc5B795fDC147C` on `studionet`).
2. Run the Next.js frontend (`cd frontend && npm install && npm run dev`) or deploy `frontend/` to Vercel with `NEXT_PUBLIC_CONTRACT_ADDRESS` and `NEXT_PUBLIC_GENLAYER_NETWORK=studionet`.
3. Click the **SDK Docs Audit** preset → **Publish Bounty On-Chain** → **Fill Preset Proof URL** → **Submit Proof & Judge with GenLayer AI** to observe live web fetching, LLM adjudication, and validator consensus end-to-end.
