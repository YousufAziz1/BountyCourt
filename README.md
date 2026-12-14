# BountyCourt — AI Freelance & Bounty Dispute Adjudicator on GenLayer

**BountyCourt** is a decentralized freelance and bounty dispute resolution dApp built with **GenLayer Intelligent Contracts**, **GenLayerJS (`genlayer-js`)**, and **Next.js 15 (App Router)**.

Instead of relying on centralized moderators or slow human arbitration panels, BountyCourt enables anyone to publish a bounty with natural-language acceptance criteria on-chain. When a contributor submits a deliverable proof URL (GitHub raw code, README, documentation page, or live REST API endpoint), GenLayer validators independently fetch the live web evidence and evaluate compliance using LLMs under **Optimistic Democracy** consensus.

- **Live StudioNet Contract**: `0xC91928dd84284DCf5aBc34a34CBF7f98195842C0`
- **Repository**: [https://github.com/YousufAziz1/BountyCourt](https://github.com/YousufAziz1/BountyCourt)

---

## Architecture

```mermaid
flowchart TD
    U["Client or Freelancer Browser"] -->|"genlayer-js: Demo Signer or Browser Wallet"| FE["Next.js 15 Frontend App"]
    FE -->|"create_bounty / submit_proof / reopen_bounty"| RPC["GenLayer RPC (StudioNet / Bradbury / Localnet)"]
    RPC -->|"Execute Intelligent Contract"| BC["contracts/bounty_court.py (BountyCourt)"]
    BC -->|"Stage 1: gl.eq_principle.strict_eq"| WEB["gl.nondet.web.get(proof_url)"]
    WEB -->|"HTTP Status Consensus"| BC
    BC -->|"Stage 2: gl.vm.run_nondet"| LLM["gl.nondet.exec_prompt(rubric + live evidence)"]
    LLM -->|"Validator Checks Verdict + Score Band"| OD["Optimistic Democracy Consensus"]
    OD -->|"Commit AI Verdict, Score (0-100), Summary"| STATE["On-Chain TreeMap & DynArray Storage"]
    STATE -->|"get_bounties / get_stats"| FE
```

### How Two-Stage Optimistic Democracy Consensus Works
1. **Stage 1 — Deterministic Web Reachability (`gl.eq_principle.strict_eq` + `gl.nondet.web.get`)**: Validators independently fetch the submitted `proof_url` and reach strict consensus on the observed HTTP status code.
2. **Stage 2 — AI Deliverable Adjudication (`gl.vm.run_nondet` + `gl.nondet.exec_prompt`)**: The leader extracts clean readable content from the live HTTP response, evaluates it against the bounty's scope and acceptance rubric, and proposes a JSON ruling (`verdict`, `score`, `summary`). Validators independently fetch and evaluate the same proof and verify that the leader returned valid structured fields, agrees on `"APPROVED"` vs `"REJECTED"`, and stays within a `25`-point score tolerance.

---

### Corrected-Flow Guarantees
- **Separate attempt outcomes**: every submission is recorded as its own attempt. A REJECTED attempt never closes the bounty — it stays `OPEN` for legitimate contributors, so an unrelated failing submission cannot close another person's bounty. Only an APPROVED attempt settles it.
- **Deterministic approval gate**: contract code overrides the model — `APPROVED` only for readable 2xx evidence, AI score at least 70, and APPROVED consensus verdict. Regression tests cover unreachable high-score APPROVED output, empty-body evidence, and reachable low-score APPROVED output, all forced `REJECTED`.
- **Finalized agreeing consensus**: the frontend presents a ruling as settled only after the transaction reaches `FINALIZED` status with successful agreeing consensus; intermediate states keep polling and are shown as not settled.

## Repository Structure

```text
BountyCourt/
├── contracts/
│   └── bounty_court.py            # GenLayer Python Intelligent Contract
├── tests/
│   └── test_bounty_court.py       # Direct Mode unit tests via genlayer-test (gltest)
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css        # Dark-mode Web3 theme & glassmorphism styles
│   │   │   ├── layout.tsx         # Root layout & Google Fonts (Inter + JetBrains Mono)
│   │   │   └── page.tsx           # Main dashboard, filters, search, and toast notifications
│   │   ├── components/
│   │   │   ├── BountyCard.tsx     # Inline proof submission, live consensus loader, AI verdict
│   │   │   ├── CreateBountyForm.tsx # Bounty creation form + 3 one-click preset templates
│   │   │   ├── Navbar.tsx         # Network switcher, contract pill, Demo Signer / Wallet toggle
│   │   │   └── StatsBar.tsx       # Live docket metrics (Total, Open, Approved, Rejected)
│   │   ├── lib/
│   │   │   └── genlayer.ts        # GenLayerJS client, fee estimation, tx polling, read/write helpers
│   │   └── types/
│   │       └── bounty.ts          # Strict TypeScript domain interfaces
│   ├── .env.local.example         # Environment variable template
│   ├── next.config.ts
│   ├── package.json
│   ├── postcss.config.mjs
│   └── tsconfig.json
├── .gitignore
├── README.md
└── SUBMISSION.md
```

---

## Quick Start: Local Development & Contract Testing

### 1. Run Intelligent Contract Unit Tests (`genlayer-test`)
Create a Python virtual environment, install `genlayer-test`, and run the fast in-memory Direct Mode test suite (mocking `gl.nondet.web.get` and `gl.nondet.exec_prompt`):

```bash
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1

pip install genlayer-test
pytest tests/test_bounty_court.py -v
```

### 2. Run the Next.js 15 Frontend Locally
```bash
cd frontend
npm install
cp .env.local.example .env.local
# Edit frontend/.env.local and set NEXT_PUBLIC_CONTRACT_ADDRESS to your deployed address
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Step-by-Step GenLayer Studio Deployment Guide

1. Open [https://studio.genlayer.com](https://studio.genlayer.com).
2. Create a new contract file named `bounty_court.py` and paste the full contents of [`contracts/bounty_court.py`](contracts/bounty_court.py).
3. Ensure the top dependency header remains intact for GenLayer Studio `v0.123.3` (`v0.4.0`):
   ```python
   # v0.4.0
   # { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }
   ```
4. Click **Deploy** (the `__init__` constructor requires **zero arguments**).
5. Wait for the deployment transaction to reach `ACCEPTED` / `FINALIZED` and copy the deployed `0x...` contract address.
6. Paste the address into `frontend/.env.local`:
   ```env
   NEXT_PUBLIC_CONTRACT_ADDRESS=0xYourDeployedContractAddress
   NEXT_PUBLIC_GENLAYER_NETWORK=studionet
   ```
   *(Tip: You can also paste your contract address directly into the top Navbar or setup banner in the live web app without rebuilding.)*

---

## Vercel Frontend Deployment Guide

1. Push this repository to GitHub.
2. Go to [https://vercel.com/new](https://vercel.com/new) and import the repository.
3. Set **Root Directory** to `frontend`.
4. Keep the default **Framework Preset** (`Next.js`).
5. Configure Environment Variables in Vercel:
   - `NEXT_PUBLIC_CONTRACT_ADDRESS`: Your deployed StudioNet or Bradbury Testnet contract address (`0x...`)
   - `NEXT_PUBLIC_GENLAYER_NETWORK`: `studionet` (or `testnetBradbury` / `localnet`)
6. Click **Deploy**.

---

## Live Demo Instructions (Test in 30 Seconds)

1. Open the app and confirm the top Navbar shows **StudioNet** and **Demo Signer** selected (instant ephemeral local keypair—no faucet or wallet popup needed on StudioNet).
2. In the **Create Bounty** panel, click **SDK Docs Audit** (one-click preset template) and click **Publish Bounty On-Chain**.
3. Once the new bounty card appears under **Open**, click **Fill Preset Proof URL** (`https://raw.githubusercontent.com/genlayerlabs/genlayer-js/main/README.md`) and click **Submit Proof & Judge with GenLayer AI**.
4. Watch the live **Optimistic Democracy Consensus** tracker step through `Sign & Fees` → `Leader Web + AI` → `Validators Commit` → `Reveal Votes` → `Verdict Final`.
5. Inspect the on-chain **AI Verdict (`APPROVED`)**, **Score (`0–100`)**, **HTTP Status (`200`)**, and **AI Ruling Summary**.
6. Want to test a failed dispute? Use the **404 Dispute Test** preset and submit its broken URL (`https://jsonplaceholder.typicode.com/posts/999999`): it is recorded as a separate `REJECTED` attempt and the bounty stays `OPEN` (a failing submission cannot close it). Then submit `https://jsonplaceholder.typicode.com/users/1` as a new attempt to pass and settle it.

## Corrected-Flow Evidence (StudioNet, 2026-12-15)

Bounty #5 on corrected contract `0xC91928dd84284DCf5aBc34a34CBF7f98195842C0`,
run with three distinct wallets — creator `0xCE3bFcb8C1175F4DBd59befC5F86e0caB75451A9`,
unrelated submitter `0x85dD80E0d4f7e1Adcb45621714445121C18F87D1`, contributor `0xDE35d10F15390f751e393Bd588fb395Fd4eC6239`.
Each transaction was awaited to `FINALIZED`. Both attempts remain recorded on the bounty.

| Step | Execution | Transaction |
|---|---|---|
| Creator opens bounty #5 (ERC-20 reference) | `FINISHED_WITH_RETURN` | [0xd891cf9d…](https://explorer-studio.genlayer.com/tx/0xd891cf9df9b5b2b25fdf80e08c0133d612cad77fec50d3244b2f70e0dff7647c) |
| Unrelated wallet submits 404 proof -> separate REJECTED attempt (score 0, HTTP 404), bounty stays OPEN | `FINISHED_WITH_RETURN` | [0x061eebe1…](https://explorer-studio.genlayer.com/tx/0x061eebe13545e7d9b0228d3942ce16d304f86b21258e2df2aa65530176c5beac) |
| Legitimate contributor submits readable HTTP 200 ERC-20 source -> APPROVED (score 95), bounty settles, winner = contributor | `FINISHED_WITH_RETURN` | [0x5d838d92…](https://explorer-studio.genlayer.com/tx/0x5d838d9285944777ce69b2661b5a0f1ccfa75eeaad9b0033e710adbb7ad1a197) |
