# v0.4.0
# { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }

import json
import re
import typing

import genlayer as gl


class BountyCourt(gl.contract.Contract):
    """
    AI-powered Freelance & Bounty Dispute Adjudicator built on GenLayer.

    Stores bounties as serialized JSON records in `TreeMap[str, str]` indexed by
    bounty ID, and adjudicates deliverable proof URLs using `gl.nondet.web.get`,
    `gl.nondet.exec_prompt`, `gl.eq_principle.strict_eq`, and `gl.vm.run_nondet`.
    """

    next_bounty_id: gl.u256
    bounties: gl.storage.TreeMap[str, str]
    bounty_ids: gl.storage.DynArray[str]

    def __init__(self):
        self.next_bounty_id = gl.u256(1)

    @gl.public.write
    def create_bounty(
        self,
        title: str,
        description: str,
        reward_amount: str,
        acceptance_criteria: str = "",
    ) -> int:
        clean_title = title.strip()
        clean_desc = description.strip()
        clean_reward = reward_amount.strip()
        clean_criteria = acceptance_criteria.strip()

        if not clean_title:
            raise gl.vm.UserError("Bounty title is required")
        if len(clean_title) > 160:
            raise gl.vm.UserError("Bounty title must be 160 characters or fewer")
        if not clean_desc:
            raise gl.vm.UserError("Bounty description is required")
        if len(clean_desc) > 2000:
            raise gl.vm.UserError("Bounty description must be 2000 characters or fewer")
        if not clean_reward:
            raise gl.vm.UserError("Reward amount is required")
        if len(clean_reward) > 64:
            raise gl.vm.UserError("Reward amount must be 64 characters or fewer")
        if len(clean_criteria) > 2000:
            raise gl.vm.UserError("Acceptance criteria must be 2000 characters or fewer")

        bounty_num = int(self.next_bounty_id)
        key = str(bounty_num)

        record: dict[str, typing.Any] = {
            "id": bounty_num,
            "creator": gl.message.sender_address.as_hex,
            "title": clean_title,
            "description": clean_desc,
            "acceptance_criteria": clean_criteria,
            "reward_amount": clean_reward,
            "status": "OPEN",
            "winner": "",
            "proof_url": "",
            "proof_notes": "",
            "submitter": "",
            "ai_verdict": "PENDING",
            "ai_score": 0,
            "ai_summary": "",
            "evidence_status": 0,
            "submissions_count": 0,
            "attempts": [],
        }

        self.bounties[key] = json.dumps(record, separators=(",", ":"))
        self.bounty_ids.append(key)
        self.next_bounty_id = gl.u256(bounty_num + 1)

        return bounty_num

    @gl.public.write
    def submit_proof(
        self,
        bounty_id: int,
        proof_url: str,
        proof_notes: str = "",
    ) -> dict[str, typing.Any]:
        if bounty_id < 1:
            raise gl.vm.UserError("Invalid bounty ID")

        key = str(bounty_id)
        if key not in self.bounties:
            raise gl.vm.UserError(f"Bounty #{bounty_id} not found")

        bounty = json.loads(self.bounties[key])
        if bounty["status"] != "OPEN":
            raise gl.vm.UserError(
                f"Bounty #{bounty_id} is {bounty['status']} and not open for judgment"
            )

        clean_url = proof_url.strip()
        clean_notes = proof_notes.strip()

        if not clean_url:
            raise gl.vm.UserError("Proof URL is required")
        if not (clean_url.startswith("http://") or clean_url.startswith("https://")):
            raise gl.vm.UserError("Proof URL must start with http:// or https://")
        if len(clean_url) > 500:
            raise gl.vm.UserError("Proof URL must be 500 characters or fewer")
        if any(ch.isspace() for ch in clean_url):
            raise gl.vm.UserError("Proof URL must not contain whitespace")
        if len(clean_notes) > 2000:
            raise gl.vm.UserError("Proof notes must be 2000 characters or fewer")

        b_title = str(bounty["title"])
        b_desc = str(bounty["description"])
        b_criteria = str(bounty["acceptance_criteria"])
        b_reward = str(bounty["reward_amount"])

        # Stage 1: Strict-equality consensus on live HTTP reachability/status of proof URL
        def verify_proof_status() -> int:
            try:
                response = gl.nondet.web.get(
                    clean_url,
                    headers={
                        "User-Agent": "BountyCourt-GenLayer/1.0",
                        "Accept": "application/json, text/html, text/plain",
                    },
                )
                return int(response.status)
            except Exception as exc:
                if type(exc).__name__ == "MockNotFoundError":
                    raise
                return 0

        evidence_status = int(gl.eq_principle.strict_eq(verify_proof_status))

        # Stage 2: Optimistic Democracy AI adjudication over fetched proof + bounty criteria
        def evaluate_submission() -> str:
            fetched_status = evidence_status
            evidence_text = ""
            fetch_error = ""

            try:
                response = gl.nondet.web.get(
                    clean_url,
                    headers={
                        "User-Agent": "BountyCourt-GenLayer/1.0",
                        "Accept": "application/json, text/html, text/plain",
                    },
                )
                fetched_status = int(response.status)
                if response.body:
                    text = response.body.decode("utf-8", errors="replace")
                    text = re.sub(
                        r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", text
                    )
                    text = re.sub(r"(?s)<[^>]+>", " ", text)
                    text = re.sub(r"\s+", " ", text).strip()
                    evidence_text = (
                        text[:3500] + "... [truncated]" if len(text) > 3500 else text
                    )
            except Exception as exc:
                if type(exc).__name__ == "MockNotFoundError":
                    raise
                fetched_status = 0
                fetch_error = str(exc)[:200]

            criteria_block = (
                b_criteria
                if b_criteria
                else "Satisfy all requirements in the bounty description."
            )
            notes_block = clean_notes if clean_notes else "None provided."
            evidence_block = (
                evidence_text
                if evidence_text
                else (
                    f"(No readable body returned. HTTP status={fetched_status}. "
                    f"Error={fetch_error or 'none'})"
                )
            )

            prompt = f"""You are BountyCourt, an impartial AI arbiter for decentralized freelance bounties on GenLayer.
Evaluate whether the submitted deliverable satisfies the bounty requirements and acceptance criteria based strictly on the fetched live web evidence.

BOUNTY TITLE: {b_title}
REWARD: {b_reward}
BOUNTY DESCRIPTION:
{b_desc}

ACCEPTANCE CRITERIA:
{criteria_block}

CONTRIBUTOR PROOF URL: {clean_url}
CONTRIBUTOR NOTES:
{notes_block}

LIVE WEB EVIDENCE (HTTP Status {fetched_status}):
{evidence_block}

Scoring rules:
- 70 to 100: Evidence clearly exists, HTTP status is 2xx, and deliverables satisfy the core criteria -> verdict MUST be "APPROVED".
- 0 to 69: Evidence is unreachable (HTTP 0/4xx/5xx), unrelated, incomplete, or fails key criteria -> verdict MUST be "REJECTED".

Respond with ONLY a valid JSON object matching this exact schema:
{{
  "verdict": "APPROVED" or "REJECTED",
  "score": <integer 0-100>,
  "summary": "<concise 1-3 sentence objective ruling citing observed evidence>"
}}"""

            raw_ai = gl.nondet.exec_prompt(prompt)
            parsed: typing.Any = raw_ai
            if isinstance(raw_ai, str):
                cleaned = raw_ai.replace("```json", "").replace("```", "").strip()
                try:
                    parsed = json.loads(cleaned)
                except ValueError:
                    start = cleaned.find("{")
                    end = cleaned.rfind("}")
                    if start != -1 and end > start:
                        parsed = json.loads(cleaned[start : end + 1])
                    else:
                        raise

            if not isinstance(parsed, dict):
                raise ValueError("AI response must be a JSON object")

            raw_score = parsed.get("score", 0)
            if isinstance(raw_score, bool) or not isinstance(raw_score, (int, float)):
                try:
                    score = int(float(str(raw_score)))
                except (ValueError, TypeError):
                    score = 0
            else:
                score = int(raw_score)
            score = max(0, min(100, score))

            has_evidence = bool(evidence_text)

            raw_verdict = str(parsed.get("verdict", "")).strip().upper()
            if raw_verdict not in ("APPROVED", "REJECTED"):
                verdict = "APPROVED" if score >= 70 else "REJECTED"
            else:
                verdict = raw_verdict

            summary = str(parsed.get("summary", "")).strip()
            if not summary:
                summary = (
                    f"Submission {verdict.lower()} with score {score}/100 "
                    f"(HTTP status {fetched_status})."
                )
            if len(summary) > 600:
                summary = summary[:597] + "..."

            return json.dumps(
                {
                    "verdict": verdict,
                    "score": score,
                    "summary": summary,
                    "fetched_status": fetched_status,
                    "has_evidence": has_evidence,
                },
                sort_keys=True,
            )

        def validate_submission(leaders_result: gl.vm.Result) -> bool:
            if not isinstance(leaders_result, gl.vm.Return):
                return False
            try:
                leader_data = json.loads(leaders_result.calldata)
            except Exception:
                return False
            if not isinstance(leader_data, dict):
                return False

            leader_verdict = leader_data.get("verdict")
            leader_score = leader_data.get("score")
            leader_summary = leader_data.get("summary")
            leader_fetched_status = leader_data.get("fetched_status")
            leader_has_evidence = leader_data.get("has_evidence")

            if leader_verdict not in ("APPROVED", "REJECTED"):
                return False
            if not isinstance(leader_score, int) or isinstance(leader_score, bool):
                return False
            if not (0 <= leader_score <= 100):
                return False
            if not isinstance(leader_summary, str) or not leader_summary.strip():
                return False
            if (
                not isinstance(leader_fetched_status, int)
                or isinstance(leader_fetched_status, bool)
                or not (0 <= leader_fetched_status <= 999)
            ):
                return False
            if not isinstance(leader_has_evidence, bool):
                return False

            try:
                validator_raw = evaluate_submission()
                validator_data = json.loads(validator_raw)
            except Exception:
                return False

            return (
                validator_data.get("verdict") == leader_verdict
                and abs(int(validator_data.get("score", 0)) - leader_score) <= 25
                and bool(validator_data.get("has_evidence")) == leader_has_evidence
                and (200 <= int(validator_data.get("fetched_status", 0)) < 300)
                == (200 <= leader_fetched_status < 300)
            )

        judgment_raw = gl.vm.run_nondet(evaluate_submission, validate_submission)
        judgment = json.loads(judgment_raw)

        consensus_verdict = str(judgment["verdict"])
        score = int(judgment["score"])
        summary = str(judgment["summary"])
        fetched_status = int(judgment.get("fetched_status", 0))
        has_evidence = bool(judgment.get("has_evidence", False))

        # Deterministic Approval Gate: never trust an LLM APPROVED label blindly.
        # Approval requires 2xx HTTP reachability, readable non-empty body,
        # AI score >= 70, and consensus verdict == APPROVED.
        readable_2xx = (
            200 <= evidence_status < 300
            and 200 <= fetched_status < 300
            and has_evidence
        )
        gate_passed = (
            readable_2xx
            and score >= 70
            and consensus_verdict == "APPROVED"
        )
        verdict = "APPROVED" if gate_passed else "REJECTED"

        if consensus_verdict == "APPROVED" and not gate_passed:
            reasons: list[str] = []
            if not (200 <= evidence_status < 300 and 200 <= fetched_status < 300):
                reasons.append(f"HTTP status {evidence_status} is not 2xx")
            if not has_evidence:
                reasons.append("fetched webpage body is empty or unreadable")
            if score < 70:
                reasons.append(f"AI score {score}/100 is below 70")
            summary = f"{summary} [Gate forced REJECTED: {'; '.join(reasons)}]"
            if len(summary) > 600:
                summary = summary[:597] + "..."

        caller_hex = gl.message.sender_address.as_hex
        attempt_number = int(bounty.get("submissions_count", 0)) + 1
        attempts = bounty.get("attempts")
        if not isinstance(attempts, list):
            attempts = []

        attempts.append(
            {
                "attempt_number": attempt_number,
                "submitter": caller_hex,
                "proof_url": clean_url,
                "proof_notes": clean_notes,
                "verdict": verdict,
                "score": score,
                "summary": summary,
                "evidence_status": evidence_status,
                "has_evidence": has_evidence,
            }
        )

        bounty["attempts"] = attempts
        bounty["proof_url"] = clean_url
        bounty["proof_notes"] = clean_notes
        bounty["submitter"] = caller_hex
        bounty["ai_verdict"] = verdict
        bounty["ai_score"] = score
        bounty["ai_summary"] = summary
        bounty["evidence_status"] = evidence_status
        bounty["submissions_count"] = attempt_number

        # Only an APPROVED ruling settles/closes the bounty; REJECTED attempts keep it OPEN.
        if verdict == "APPROVED":
            bounty["status"] = "APPROVED"
            bounty["winner"] = caller_hex
        else:
            bounty["status"] = "OPEN"

        self.bounties[key] = json.dumps(bounty, separators=(",", ":"))
        return bounty

    @gl.public.write
    def reopen_bounty(self, bounty_id: int) -> dict[str, typing.Any]:
        if bounty_id < 1:
            raise gl.vm.UserError("Invalid bounty ID")

        key = str(bounty_id)
        if key not in self.bounties:
            raise gl.vm.UserError(f"Bounty #{bounty_id} not found")

        bounty = json.loads(self.bounties[key])
        caller_hex = gl.message.sender_address.as_hex
        if bounty["creator"] != caller_hex:
            raise gl.vm.UserError("Only the bounty creator can reopen a bounty")
        if bounty["status"] == "APPROVED":
            raise gl.vm.UserError("Approved bounties are settled and cannot be reopened")
        if bounty["status"] == "OPEN" and bounty.get("ai_verdict", "PENDING") == "PENDING":
            raise gl.vm.UserError("Bounty is already open with no rejection to clear")

        bounty["status"] = "OPEN"
        bounty["ai_verdict"] = "PENDING"
        bounty["ai_score"] = 0
        bounty["ai_summary"] = ""
        bounty["evidence_status"] = 0

        self.bounties[key] = json.dumps(bounty, separators=(",", ":"))
        return bounty

    @gl.public.view
    def get_bounty(self, bounty_id: int) -> dict[str, typing.Any]:
        if bounty_id < 1:
            raise gl.vm.UserError("Invalid bounty ID")
        key = str(bounty_id)
        if key not in self.bounties:
            raise gl.vm.UserError(f"Bounty #{bounty_id} not found")
        return json.loads(self.bounties[key])

    @gl.public.view
    def get_bounties(self) -> list[dict[str, typing.Any]]:
        results: list[dict[str, typing.Any]] = []
        total = len(self.bounty_ids)
        for idx in range(total - 1, -1, -1):
            key = self.bounty_ids[idx]
            if key in self.bounties:
                results.append(json.loads(self.bounties[key]))
        return results

    @gl.public.view
    def get_bounties_by_status(self, status: str) -> list[dict[str, typing.Any]]:
        target = status.strip().upper()
        if target not in ("OPEN", "APPROVED", "REJECTED"):
            raise gl.vm.UserError("Status filter must be OPEN, APPROVED, or REJECTED")
        results: list[dict[str, typing.Any]] = []
        total = len(self.bounty_ids)
        for idx in range(total - 1, -1, -1):
            key = self.bounty_ids[idx]
            if key in self.bounties:
                bounty = json.loads(self.bounties[key])
                if target == "REJECTED":
                    attempts = bounty.get("attempts")
                    has_rejected_attempt = isinstance(attempts, list) and any(
                        isinstance(a, dict) and a.get("verdict") == "REJECTED"
                        for a in attempts
                    )
                    if bounty.get("status") == "REJECTED" or has_rejected_attempt:
                        results.append(bounty)
                elif bounty["status"] == target:
                    results.append(bounty)
        return results

    @gl.public.view
    def get_stats(self) -> dict[str, int]:
        total = 0
        open_count = 0
        approved_count = 0
        rejected_count = 0

        for key in self.bounty_ids:
            if key in self.bounties:
                total += 1
                bounty = json.loads(self.bounties[key])
                st = bounty["status"]
                if st == "OPEN":
                    open_count += 1
                elif st == "APPROVED":
                    approved_count += 1

                attempts = bounty.get("attempts")
                if isinstance(attempts, list) and len(attempts) > 0:
                    rejected_count += sum(
                        1
                        for a in attempts
                        if isinstance(a, dict) and a.get("verdict") == "REJECTED"
                    )
                elif st == "REJECTED":
                    rejected_count += 1

        return {
            "total": total,
            "open": open_count,
            "approved": approved_count,
            "rejected": rejected_count,
        }
