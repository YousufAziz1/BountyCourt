import json
import os
import tempfile
from pathlib import Path
import pytest

import gltest.direct.loader as direct_loader
import gltest.direct.wasi_mock as wasi_mock


CONTRACT_PATH = str(Path(__file__).resolve().parent.parent / "contracts" / "bounty_court.py")


def _addr_hex(addr) -> str:
    """Convert a direct_* fixture address (bytes or Address) to lowercase 0x hex."""
    if hasattr(addr, "as_hex"):
        return addr.as_hex.lower()
    if isinstance(addr, (bytes, bytearray)):
        return "0x" + bytes(addr).hex().lower()
    return str(addr).lower()


@pytest.fixture(autouse=True)
def _gltest_direct_compat(monkeypatch):
    """
    1. GenVM v0.3/v0.4 _decode_nondet_text expects raw string text in {"ok": str},
       whereas gltest 0.30.2 wasi_mock eagerly json.loads string mocks into dicts.
    2. On Windows, defer os.unlink of the stdin temp file until VM teardown
       (Windows raises WinError 32 if a file still open on fd 0 is unlinked).
    """
    orig_handle_llm = wasi_mock._handle_llm_request

    def _v03_handle_llm_request(vm, data):
        prompt = data.get("prompt", "")
        matched = vm._match_llm_mock(prompt)
        if matched is not None:
            return {"ok": matched if isinstance(matched, str) else json.dumps(matched)}
        return orig_handle_llm(vm, data)

    monkeypatch.setattr(wasi_mock, "_handle_llm_request", _v03_handle_llm_request)

    temp_paths: list[str] = []
    if os.name == "nt":
        def _win_inject_message_to_fd0(vm) -> None:
            try:
                calldata = direct_loader.import_calldata()
                Address = direct_loader.import_address()
            except ImportError:
                return

            sender_addr = Address(vm.sender) if isinstance(vm.sender, bytes) else vm.sender
            contract_addr = (
                Address(vm._contract_address)
                if isinstance(vm._contract_address, bytes)
                else vm._contract_address
            )
            origin_addr = Address(vm.origin) if isinstance(vm.origin, bytes) else vm.origin

            message_data = {
                "contract_address": contract_addr,
                "sender_address": sender_addr,
                "origin_address": origin_addr,
                "stack": [],
                "value": vm._value,
                "datetime": vm._datetime,
                "is_init": False,
                "chain_id": vm._chain_id,
                "create2": vm.get_create2_raw(),
                "entry_kind": 0,
                "entry_data": b"",
                "entry_stage_data": None,
            }
            encoded = calldata.encode(message_data)
            fd, path = tempfile.mkstemp()
            temp_paths.append(path)
            try:
                os.write(fd, encoded)
                os.lseek(fd, 0, os.SEEK_SET)
                vm._original_stdin_fd = os.dup(0)
                os.dup2(fd, 0)
            finally:
                os.close(fd)

        monkeypatch.setattr(direct_loader, "_inject_message_to_fd0", _win_inject_message_to_fd0)

    yield

    for p in temp_paths:
        try:
            if os.path.exists(p):
                os.unlink(p)
        except OSError:
            pass


def test_deploy_initial_state_and_schema(direct_vm, direct_deploy):
    contract = direct_deploy(CONTRACT_PATH)

    assert contract.get_bounties() == []
    assert contract.get_stats() == {
        "total": 0,
        "open": 0,
        "approved": 0,
        "rejected": 0,
    }

    # Verify GenVM ABI schema generation succeeds for all public methods
    schema = json.loads(type(contract._instance).__get_schema__())
    methods = schema["methods"]
    for expected in (
        "create_bounty",
        "submit_proof",
        "reopen_bounty",
        "get_bounty",
        "get_bounties",
        "get_bounties_by_status",
        "get_stats",
    ):
        assert expected in methods


def test_create_bounty_and_input_validation(direct_vm, direct_deploy, direct_alice):
    contract = direct_deploy(CONTRACT_PATH)
    direct_vm.sender = direct_alice

    bounty_id = contract.create_bounty(
        "Build ERC-20 Staking Contract",
        "Implement stake, unstake, and claim_rewards with unit tests.",
        "500 USDC",
        "Public GitHub repo with passing Foundry/Hardhat tests.",
    )
    assert bounty_id == 1

    bounty = contract.get_bounty(1)
    assert bounty["id"] == 1
    assert bounty["creator"].lower() == _addr_hex(direct_alice)
    assert bounty["title"] == "Build ERC-20 Staking Contract"
    assert bounty["reward_amount"] == "500 USDC"
    assert bounty["status"] == "OPEN"
    assert bounty["ai_verdict"] == "PENDING"
    assert bounty["ai_score"] == 0
    assert bounty["submissions_count"] == 0
    assert bounty["winner"] == ""
    assert bounty["attempts"] == []

    with direct_vm.expect_revert("Bounty title is required"):
        contract.create_bounty("   ", "Valid description", "100 GEN")

    with direct_vm.expect_revert("Bounty description is required"):
        contract.create_bounty("Valid title", "", "100 GEN")

    with direct_vm.expect_revert("Reward amount is required"):
        contract.create_bounty("Valid title", "Valid description", "  ")


def test_submit_proof_approved_and_validator_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    direct_vm.strict_mocks = True
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Python CLI JSON Formatter",
        "Build a zero-dependency Python CLI tool that formats JSON files.",
        "250 GEN",
        "Public URL containing argparse CLI source and README usage instructions.",
    )

    proof_url = "https://raw.githubusercontent.com/demo/json-cli/main/README.md"
    direct_vm.mock_web(
        r"raw\.githubusercontent\.com/demo/json-cli/main/README\.md",
        {
            "status": 200,
            "body": "# JSON CLI\nUses Python argparse to validate and pretty-print JSON files.\nUsage: python cli.py input.json",
        },
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Python CLI JSON Formatter",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 94,
                "summary": "The README and code evidence confirm a Python argparse JSON CLI matching all acceptance criteria.",
            }
        ),
    )

    direct_vm.sender = direct_bob
    result = contract.submit_proof(
        bounty_id,
        proof_url,
        "Implemented cli.py using stdlib json + argparse and added usage docs.",
    )

    assert result["status"] == "APPROVED"
    assert result["ai_verdict"] == "APPROVED"
    assert result["ai_score"] == 94
    assert result["submitter"].lower() == _addr_hex(direct_bob)
    assert result["winner"].lower() == _addr_hex(direct_bob)
    assert result["evidence_status"] == 200
    assert result["submissions_count"] == 1
    assert len(result["attempts"]) == 1
    assert result["attempts"][0]["verdict"] == "APPROVED"
    assert "argparse" in result["ai_summary"]

    # Optimistic Democracy validator simulation agrees when observing same evidence
    assert direct_vm.run_validator() is True

    # Approved bounties cannot be judged again
    with direct_vm.expect_revert("not open for judgment"):
        contract.submit_proof(bounty_id, proof_url, "Duplicate submission")

    assert contract.get_stats() == {
        "total": 1,
        "open": 0,
        "approved": 1,
        "rejected": 0,
    }


def test_rejected_attempt_keeps_bounty_open_and_allows_legitimate_winner(
    direct_vm, direct_deploy, direct_alice, direct_bob, direct_charlie
):
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "GenLayer Docs Quickstart Fix",
        "Fix broken RPC snippet in docs and include verified TypeScript example.",
        "400 USDC",
        "URL must return HTTP 200 with TypeScript createClient example.",
    )

    broken_url = "https://example.com/missing-pr-404"
    direct_vm.mock_web(
        r"example\.com/missing-pr-404",
        {"status": 404, "body": "Not Found"},
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*GenLayer Docs Quickstart Fix",
        json.dumps(
            {
                "verdict": "REJECTED",
                "score": 15,
                "summary": "The submitted URL returned HTTP 404 Not Found with no deliverable evidence.",
            }
        ),
    )

    direct_vm.sender = direct_charlie
    rejected = contract.submit_proof(bounty_id, broken_url, "Draft link")
    # Unrelated/failing submission MUST NOT close someone else's OPEN bounty
    assert rejected["status"] == "OPEN"
    assert rejected["winner"] == ""
    assert rejected["ai_verdict"] == "REJECTED"
    assert rejected["ai_score"] == 15
    assert rejected["evidence_status"] == 404
    assert rejected["submissions_count"] == 1
    assert len(rejected["attempts"]) == 1
    assert rejected["attempts"][0]["verdict"] == "REJECTED"
    assert rejected["attempts"][0]["submitter"].lower() == _addr_hex(direct_charlie)
    assert rejected["attempts"][0]["proof_url"] == broken_url
    assert rejected["attempts"][0]["score"] == 15
    assert rejected["attempts"][0]["evidence_status"] == 404

    assert [b["id"] for b in contract.get_bounties_by_status("OPEN")] == [bounty_id]
    assert [b["id"] for b in contract.get_bounties_by_status("REJECTED")] == [bounty_id]
    assert contract.get_stats() == {
        "total": 1,
        "open": 1,
        "approved": 0,
        "rejected": 1,
    }

    # Non-creator cannot clear/reopen a bounty banner
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("Only the bounty creator"):
        contract.reopen_bounty(bounty_id)

    # Without requiring creator action, legitimate contributor Bob can still submit and win
    direct_vm.clear_mocks()
    fixed_url = "https://example.com/fixed-quickstart"
    direct_vm.mock_web(
        r"example\.com/fixed-quickstart",
        {
            "status": 200,
            "body": "<html><head><script>console.log('ignore')</script></head><body><h1>Quickstart</h1><p>import { createClient } from 'genlayer-js';</p></body></html>",
        },
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*GenLayer Docs Quickstart Fix",
        "```json\n"
        + json.dumps(
            {
                "verdict": "APPROVED",
                "score": 91,
                "summary": "Verified HTTP 200 page containing the updated createClient TypeScript snippet.",
            }
        )
        + "\n```",
    )

    direct_vm.sender = direct_bob
    approved = contract.submit_proof(bounty_id, fixed_url, "Updated with live link")
    assert approved["status"] == "APPROVED"
    assert approved["ai_verdict"] == "APPROVED"
    assert approved["ai_score"] == 91
    assert approved["submitter"].lower() == _addr_hex(direct_bob)
    assert approved["winner"].lower() == _addr_hex(direct_bob)
    assert approved["submissions_count"] == 2
    assert len(approved["attempts"]) == 2
    assert approved["attempts"][0]["verdict"] == "REJECTED"
    assert approved["attempts"][0]["submitter"].lower() == _addr_hex(direct_charlie)
    assert approved["attempts"][1]["verdict"] == "APPROVED"
    assert approved["attempts"][1]["submitter"].lower() == _addr_hex(direct_bob)

    assert contract.get_stats() == {
        "total": 1,
        "open": 0,
        "approved": 1,
        "rejected": 1,
    }

    # Approved bounty cannot be reopened by creator
    direct_vm.sender = direct_alice
    with direct_vm.expect_revert("settled and cannot be reopened"):
        contract.reopen_bounty(bounty_id)


def test_regression_unreachable_high_score_forced_rejected(
    direct_vm, direct_deploy, direct_alice, direct_bob, direct_charlie
):
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Zero-Knowledge Verifier Audit",
        "Publish full audit notes and verified PoC repository.",
        "600 USDC",
        "Public HTTP 200 report with reproduction tests.",
    )

    # Case A1: 404 URL where mocked LLM hallucinates APPROVED with score 95
    direct_vm.mock_web(
        r"example\.com/broken-404-proof",
        {"status": 404, "body": "404 Not Found"},
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Zero-Knowledge Verifier Audit",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 95,
                "summary": "Everything looks complete.",
            }
        ),
    )

    direct_vm.sender = direct_charlie
    res_404 = contract.submit_proof(
        bounty_id, "https://example.com/broken-404-proof", "Claiming approval on 404"
    )
    assert res_404["status"] == "OPEN"
    assert res_404["ai_verdict"] == "REJECTED"
    assert res_404["ai_score"] == 95
    assert res_404["evidence_status"] == 404
    assert res_404["winner"] == ""
    assert res_404["attempts"][0]["verdict"] == "REJECTED"
    assert "Gate forced REJECTED" in res_404["ai_summary"]

    # Case A2: 200 OK with empty / script-only unreadable body, mocked LLM returns APPROVED with score 92
    direct_vm.clear_mocks()
    direct_vm.mock_web(
        r"example\.com/empty-200-proof",
        {"status": 200, "body": "<html><script>window.__boot=1;</script>   </html>"},
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Zero-Knowledge Verifier Audit",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 92,
                "summary": "Approved despite blank page.",
            }
        ),
    )

    direct_vm.sender = direct_bob
    res_empty = contract.submit_proof(
        bounty_id, "https://example.com/empty-200-proof", "Blank SPA shell"
    )
    assert res_empty["status"] == "OPEN"
    assert res_empty["ai_verdict"] == "REJECTED"
    assert res_empty["evidence_status"] == 200
    assert res_empty["attempts"][1]["verdict"] == "REJECTED"
    assert res_empty["attempts"][1]["has_evidence"] is False
    assert "empty or unreadable" in res_empty["ai_summary"]


def test_regression_reachable_low_score_approved_forced_rejected(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Solidity Gas Profiler",
        "Deliver complete CLI profiler with unit tests and benchmarks.",
        "350 GEN",
        "HTTP 200 repo with benchmarks and passing test suite.",
    )

    # Case B: Reachable HTTP 200 URL where mocked LLM returns APPROVED with score 65 (< 70)
    direct_vm.mock_web(
        r"example\.com/partial-profiler",
        {
            "status": 200,
            "body": "Initial stub README uploaded; benchmark suite still missing.",
        },
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Solidity Gas Profiler",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 65,
                "summary": "Partial submission accepted by model despite score 65.",
            }
        ),
    )

    direct_vm.sender = direct_bob
    res = contract.submit_proof(
        bounty_id, "https://example.com/partial-profiler", "Partial work"
    )
    assert res["status"] == "OPEN"
    assert res["ai_verdict"] == "REJECTED"
    assert res["ai_score"] == 65
    assert res["evidence_status"] == 200
    assert res["winner"] == ""
    assert len(res["attempts"]) == 1
    assert res["attempts"][0]["verdict"] == "REJECTED"
    assert res["attempts"][0]["score"] == 65
    assert "below 70" in res["ai_summary"]


def test_validator_rejects_divergent_or_malformed_leader(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Audit Escrow Logic",
        "Verify reentrancy guard coverage.",
        "1000 GEN",
    )

    direct_vm.mock_web(
        r"example\.com/audit-report",
        {"status": 200, "body": "Audit passed with full reentrancy coverage."},
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Audit Escrow Logic",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 90,
                "summary": "Reentrancy protections verified across all external calls.",
            }
        ),
    )

    direct_vm.sender = direct_bob
    contract.submit_proof(bounty_id, "https://example.com/audit-report", "")

    # Valid leader agrees with validator
    assert direct_vm.run_validator() is True

    # Malformed leader JSON fails validation
    assert direct_vm.run_validator(leader_result="not-valid-json") is False

    # Conflicting verdict fails validation
    assert (
        direct_vm.run_validator(
            leader_result=json.dumps(
                {
                    "verdict": "REJECTED",
                    "score": 20,
                    "summary": "Conflicting ruling.",
                    "fetched_status": 200,
                    "has_evidence": True,
                }
            )
        )
        is False
    )

    # Same verdict but excessive score divergence (>25 points) fails validation
    assert (
        direct_vm.run_validator(
            leader_result=json.dumps(
                {
                    "verdict": "APPROVED",
                    "score": 50,
                    "summary": "Too divergent.",
                    "fetched_status": 200,
                    "has_evidence": True,
                }
            )
        )
        is False
    )

    # Fabricated has_evidence flag fails validation
    assert (
        direct_vm.run_validator(
            leader_result=json.dumps(
                {
                    "verdict": "APPROVED",
                    "score": 90,
                    "summary": "Mismatched evidence flag.",
                    "fetched_status": 200,
                    "has_evidence": False,
                }
            )
        )
        is False
    )

    # Leader execution error fails validation
    assert direct_vm.run_validator(leader_error=RuntimeError("LLM timeout")) is False


def test_submit_proof_url_validation_and_filtering(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract = direct_deploy(CONTRACT_PATH)

    direct_vm.sender = direct_alice
    id1 = contract.create_bounty("Task One", "First task details", "100 GEN")
    id2 = contract.create_bounty("Task Two", "Second task details", "200 GEN")

    with direct_vm.expect_revert("not found"):
        contract.submit_proof(999, "https://example.com/proof")

    with direct_vm.expect_revert("http:// or https://"):
        contract.submit_proof(id1, "ftp://example.com/file")

    with direct_vm.expect_revert("whitespace"):
        contract.submit_proof(id1, "https://example.com/bad url")

    direct_vm.mock_web(
        r"example\.com/task1",
        {"status": 200, "body": "Complete deliverable for Task One."},
    )
    direct_vm.mock_llm(
        r"(?s)BountyCourt.*Task One",
        json.dumps(
            {
                "verdict": "APPROVED",
                "score": 88,
                "summary": "Task One deliverable verified.",
            }
        ),
    )

    direct_vm.sender = direct_bob
    contract.submit_proof(id1, "https://example.com/task1", "Done")

    all_bounties = contract.get_bounties()
    assert [b["id"] for b in all_bounties] == [id2, id1]

    open_bounties = contract.get_bounties_by_status("OPEN")
    assert [b["id"] for b in open_bounties] == [id2]

    approved_bounties = contract.get_bounties_by_status("approved")
    assert [b["id"] for b in approved_bounties] == [id1]

    assert contract.get_bounties_by_status("REJECTED") == []
    assert contract.get_stats() == {
        "total": 2,
        "open": 1,
        "approved": 1,
        "rejected": 0,
    }
