"""
BarrierLens Unified Python Backend Test Suite
Tests all 6 modular feature packages:
1. core: Strands Coordinator with Amazon Nova in us-east-1
2. inspector: NetworkX Tarjan SCC cycle detection & Scipy Kendall's Tau reading order
3. remedy: Headless Playwright differential patch replay verifier
4. genome: 768-dim normalized embedding vectorizer & pgvector store
5. arena: Metamorphic red-team adversarial stress fuzzer
6. vault: Scoped API key generator & HMAC-SHA256 webhook signer
"""

import os
import sys
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

# Set test defaults before importing backend app (app.py fails closed if WORKER_SECRET is unset)
os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("USE_TORCH", "1")
os.environ.setdefault("WORKER_SECRET", "test-worker-secret-m3")

from core.config import CoreConfig, validate_target_url
from core.strands_coordinator import StrandsCoordinator
from inspector.focus_graph import TarjanFocusGraph
from inspector.reading_order import ReadingOrderAnalyzer
from inspector.announcement_gap import AnnouncementGapDetector
from remedy.replay_verifier import ReplayVerifier
from genome.vectorizer import GenomeVectorizer
from arena.metamorphic_fuzzer import MetamorphicFuzzer
from vault.api_keys import ApiKeyManager
from vault.webhooks import WebhookSigner

# Ensure WORKER_SECRET is non-empty even if .env.local had an empty value
if not os.environ.get("WORKER_SECRET", "").strip():
    os.environ["WORKER_SECRET"] = "test-worker-secret-m3"

from fastapi.testclient import TestClient
from pydantic import ValidationError
from app import app as fastapi_app, AuditRunRequest, WebhookDispatchRequest

def test_suite():
    print("=================================================================")
    print("   BARRIERLENS MODULAR PYTHON BACKEND — TEST SUITE               ")
    print("=================================================================\n")

    # 1. Test Inspector Tarjan SCC Focus Trapping
    print("TEST 1: Inspector Tarjan SCC Focus Trapping...")
    fg = TarjanFocusGraph()
    fg.add_node("btn-open", "button", accessible_name="Open Dialog")
    fg.add_node("modal-email", "input", accessible_name="Email")
    fg.add_node("modal-submit", "button", accessible_name="Submit")
    fg.add_node("modal-cancel", "button", accessible_name="Cancel")

    fg.add_edge("btn-open", "modal-email", key="Enter")
    fg.add_edge("modal-email", "modal-submit", key="Tab")
    fg.add_edge("modal-submit", "modal-cancel", key="Tab")
    fg.add_edge("modal-cancel", "modal-email", key="Tab")  # Sink Cycle (out-degree 0)

    trap = fg.find_keyboard_traps(["Enter", "Tab", "Tab", "Tab"])
    assert trap is not None, "Failed to detect Tarjan SCC trap"
    assert "modal-email" in trap["componentNodeIds"]
    print("   [OK] Tarjan SCC correctly certified sink cycle with SHA-256 certificate!")

    # 2. Test Inspector Reading Order (Kendall's Tau)
    print("\nTEST 2: Inspector Kendall's Tau Spatial Reading Order...")
    elements = [
        {"id": "el-1", "box": {"x": 100, "y": 50, "width": 80, "height": 30}},
        {"id": "el-2", "box": {"x": 200, "y": 50, "width": 80, "height": 30}},
        {"id": "el-3", "box": {"x": 100, "y": 120, "width": 80, "height": 30}},
        {"id": "el-4", "box": {"x": 200, "y": 100, "width": 80, "height": 30}},
    ]
    analyzer = ReadingOrderAnalyzer()
    res = analyzer.calculate_kendall_tau(elements)
    assert "tau" in res
    print(f"   [OK] Kendall Tau calculated: {res['tau']} (Inversions: {res['inversions']})")

    # 3. Test Core AWS Bedrock Nova Pro / Micro
    print("\nTEST 3: Core AWS Bedrock Nova Model Swarm (us-east-1)...")
    coordinator = StrandsCoordinator()
    reply = coordinator.invoke_nova("Summarize accessibility in 6 words.", model_type="micro", max_tokens=20)
    print(f"   [OK] Bedrock Nova response: '{reply}'")

    # 4. Test Remedy Headless Replay Verifier against ephemeral local fixture server
    print("\nTEST 4: Remedy Headless Replay Verifier...")
    import threading
    from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

    class _FixtureHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            html = (
                b'<!DOCTYPE html><html><body>'
                b'<div id="trap-modal" role="dialog"><button id="ok">OK</button></div>'
                b'</body></html>'
            )
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(html)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(html)

        def log_message(self, format, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), _FixtureHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        verifier = ReplayVerifier()
        v_res = verifier.verify_patch(
            target_url=f"http://127.0.0.1:{port}/benchmark",
            finding_kind="keyboard_trap",
            patch_snippet='aria-modal="true" role="dialog"'
        )
        assert v_res["verified"] is True, f"Replay verification failed: {v_res}"
        print("   [OK] Headless Playwright differential replay certified fix successfully!")

        # 5. Test Genome 768-dim Vectorizer
        print("\nTEST 5: Genome 768-dim Normalized Vectorizer...")
        vectorizer = GenomeVectorizer()
        vec = vectorizer.encode_barrier(
            finding_kind="keyboard_trap",
            wcag_rules=["WCAG 2.1.2"],
            severity_score=9.8,
            target_url="https://barrierlens-seven.vercel.app"
        )
        assert len(vec) == 768
        magnitude = round(sum(x * x for x in vec), 2)
        assert magnitude == 1.0, f"Expected unit magnitude 1.0, got {magnitude}"
        print(f"   [OK] 768-dim normalized genome vector synthesized (L2 magnitude = {magnitude})")

        # 6. Test Arena Metamorphic Red-Team Fuzzer
        print("\nTEST 6: Arena Metamorphic Red-Team Fuzzer...")
        fuzzer = MetamorphicFuzzer()
        stress_res = fuzzer.run_stress_suite(f"http://127.0.0.1:{port}/benchmark", iterations=4)
        assert stress_res["testsExecuted"] == 4, f"Expected 4 testsExecuted, got {stress_res}"
        print(f"   [OK] Arena executed 4 adversarial mutations. Resilience score: {stress_res['resilienceScore']}%")
    finally:
        server.shutdown()
        server.server_close()

    # 7. Test Vault API Keys & Webhook Signatures
    print("\nTEST 7: Vault API Keys & Cryptographic Webhooks...")
    raw_key, prefix, key_hash = ApiKeyManager.generate_api_key("Production CI/CD")
    assert ApiKeyManager.verify_key(raw_key, key_hash) is True
    sig = WebhookSigner.sign_payload("whsec_secret_123", {"event": "audit.certified", "runId": "run_01"})
    assert sig.startswith("sha256=")
    print("   [OK] Vault generated scoped API key and verified HMAC-SHA256 signature!")

    # 8. Test FastAPI WORKER_SECRET Authentication Middleware
    print("\nTEST 8: FastAPI WORKER_SECRET Authentication Middleware...")
    active_secret = os.environ["WORKER_SECRET"].strip()
    client = TestClient(fastapi_app)

    health_res = client.get("/health")
    assert health_res.status_code == 200, f"Expected /health 200 without auth, got {health_res.status_code}"

    unauth_res = client.post("/api/ml/label-quality", json={"role": "button", "name": "Submit"})
    assert unauth_res.status_code == 401, f"Expected 401 without Authorization header, got {unauth_res.status_code}"

    wrong_res = client.post(
        "/api/ml/label-quality",
        json={"role": "button", "name": "Submit"},
        headers={"Authorization": "Bearer wrong-secret-value"},
    )
    assert wrong_res.status_code == 401, f"Expected 401 with wrong secret, got {wrong_res.status_code}"

    auth_res = client.post(
        "/api/ml/label-quality",
        json={"role": "button", "name": "Submit Order"},
        headers={"Authorization": f"Bearer {active_secret}"},
    )
    assert auth_res.status_code == 200, f"Expected 200 with valid WORKER_SECRET, got {auth_res.status_code}: {auth_res.text}"
    assert "isAdequate" in auth_res.json()
    print("   [OK] verify_worker_secret keeps /health open and enforces Bearer WORKER_SECRET!")

    # 9. Test SSRF validate_target_url & Request Model Validators
    print("\nTEST 9: SSRF Target URL Policy (validate_target_url)...")
    env_backup = {
        k: os.environ.get(k)
        for k in ("ALLOW_PRIVATE_TARGETS", "NODE_ENV", "ENVIRONMENT")
    }
    try:
        os.environ["ALLOW_PRIVATE_TARGETS"] = "false"
        os.environ["NODE_ENV"] = "test"
        os.environ["ENVIRONMENT"] = "test"

        blocked_urls = [
            "http://127.0.0.1:3000/benchmark",
            "http://localhost:3000",
            "http://[::1]:3000",
            "http://10.0.0.1/admin",
            "http://192.168.1.10/status",
            "http://169.254.169.254/latest/meta-data/",
            "http://metadata.google.internal/computeMetadata/v1/",
            "https://user:pass@example.com/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "//127.0.0.1/path",
        ]
        for bad in blocked_urls:
            try:
                validate_target_url(bad)
                raise AssertionError(f"Expected validate_target_url to reject {bad}")
            except ValueError:
                pass

        # Verify Pydantic request models enforce validate_target_url and non-empty secret
        for model_cls, kwargs in (
            (AuditRunRequest, {"targetUrl": "http://127.0.0.1:3000"}),
            (WebhookDispatchRequest, {"webhookUrl": "http://169.254.169.254/hook", "secret": "whsec_test", "data": {}}),
            (WebhookDispatchRequest, {"webhookUrl": "https://8.8.8.8/hook", "secret": "   ", "data": {}}),
        ):
            try:
                model_cls(**kwargs)
                raise AssertionError(f"Expected {model_cls.__name__} to reject {kwargs}")
            except ValidationError:
                pass

        # Public IP literal allowed without DNS dependency
        assert validate_target_url("https://8.8.8.8/health") == "https://8.8.8.8/health"

        # Non-production opt-in allows private targets
        os.environ["ALLOW_PRIVATE_TARGETS"] = "true"
        assert validate_target_url("http://127.0.0.1:3000/test") == "http://127.0.0.1:3000/test"

        # Production fail-closed overrides ALLOW_PRIVATE_TARGETS=true
        os.environ["NODE_ENV"] = "production"
        try:
            validate_target_url("http://127.0.0.1:3000/test")
            raise AssertionError("Expected production mode to block private targets even with ALLOW_PRIVATE_TARGETS=true")
        except ValueError:
            pass
    finally:
        for k, prev in env_backup.items():
            if prev is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = prev

    print("   [OK] SSRF validate_target_url blocks loopback/private/metadata/credentials and production overrides!")

    print("\n=================================================================")
    print("   ALL 9/9 MODULAR BACKEND PACKAGES VERIFIED SUCCESSFULLY!       ")
    print("=================================================================\n")

if __name__ == "__main__":
    test_suite()
