import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { backendBreaker } from '../../lib/barrierlens/agent/backend-circuit-breaker';
import { LLMRouter } from '../../lib/barrierlens/agent/llm-router';
import { AutonomousReconEngine } from '../../lib/barrierlens/agent/recon-engine';
import { ActionRanker } from '../../lib/barrierlens/ml/action-ranker';
import { ConformalImpactModel } from '../../lib/barrierlens/ml/conformal-impact';
import { LabelQualityClassifier } from '../../lib/barrierlens/ml/label-quality';
import { VisualAffordanceEngine } from '../../lib/barrierlens/ml/visual-affordance';
import { VisualTextRecoveryClient } from '../../lib/barrierlens/ml/visual-text-recovery';
import { BarrierGenomeEncoder } from '../../lib/barrierlens/genome/barrier-encoder';

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('BackendCircuitBreaker.getAuthHeaders includes Bearer WORKER_SECRET when set and omits when empty', async () => {
  await withEnv({ WORKER_SECRET: '  sec_worker_test_123  ' }, async () => {
    const headers = backendBreaker.getAuthHeaders();
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers.Authorization, 'Bearer sec_worker_test_123');
  });

  await withEnv({ WORKER_SECRET: '' }, async () => {
    const headers = backendBreaker.getAuthHeaders();
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers.Authorization, undefined);
  });
});

test('BackendCircuitBreaker fast-fails in 0ms when marked offline without attempting network calls', async () => {
  const deadUrl = 'http://127.0.0.1:59991';
  backendBreaker.markOffline(deadUrl);
  assert.equal(backendBreaker.isKnownOnline(deadUrl), false);

  let fetchCalled = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    throw new Error('Must not call fetch when breaker is cached offline');
  }) as typeof fetch;

  try {
    const start = performance.now();
    const available = await backendBreaker.checkAvailability(deadUrl);
    const fallbackResult = await backendBreaker.callWithFallback(
      `${deadUrl}/api/ml/label-quality`,
      { method: 'POST', body: '{}' },
      () => ({ fallback: true })
    );
    const elapsed = performance.now() - start;

    assert.equal(available, false);
    assert.deepEqual(fallbackResult, { fallback: true });
    assert.equal(fetchCalled, false, 'Offline breaker must not invoke fetch within TTL');
    assert.ok(elapsed < 50, `Expected near-0ms fast fail, took ${elapsed}ms`);

    // ConformalImpactModel.scoreWithCalibratedInterval must also honor offline breaker without blocking
    const impact = new ConformalImpactModel(deadUrl);
    const t0 = performance.now();
    const calibrated = await impact.scoreWithCalibratedInterval('keyboard_trap', 'keyboard', true, 1);
    const impactElapsed = performance.now() - t0;
    assert.equal(calibrated.source, 'calibrated_quantile');
    assert.ok(impactElapsed < 50, `Expected ConformalImpactModel fast-fail, took ${impactElapsed}ms`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('All TS ML and agent clients send Authorization: Bearer WORKER_SECRET to Python backend', async () => {
  const capturedAuthHeaders: Array<{ path: string; auth: string | undefined }> = [];

  const server = http.createServer((req, res) => {
    const auth = req.headers.authorization;
    if (req.url && req.url !== '/health') {
      capturedAuthHeaders.push({ path: req.url, auth });
    }
    res.setHeader('Content-Type', 'application/json');

    if (req.url === '/health') {
      res.end(JSON.stringify({ status: 'operational' }));
      return;
    }
    if (auth !== 'Bearer unit-test-worker-secret') {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    if (req.url === '/api/ml/slm-reason') {
      res.end(JSON.stringify({ thought: 'Navigate primary checkout action button', action: 'press_key', key: 'Tab', isGoalReached: false }));
      return;
    }
    if (req.url === '/api/ml/slm-remediate') {
      res.end(JSON.stringify({ patchedCode: '<button aria-label="Close">X</button>' }));
      return;
    }
    if (req.url === '/api/ml/rank-action') {
      res.end(JSON.stringify({ bestNode: null, recommendedAction: 'press_key', key: 'Tab', confidence: 0.9, isHighConfidence: true, reasoning: 'ok' }));
      return;
    }
    if (req.url === '/api/impact/calibrate') {
      res.end(JSON.stringify({ lo: 8.5, hi: 9.8, used_mapie: true }));
      return;
    }
    if (req.url === '/api/ml/label-quality') {
      res.end(JSON.stringify({ isAdequate: true, confidence: 0.97, label: 'adequate' }));
      return;
    }
    if (req.url === '/api/ml/visual-affordance') {
      res.end(JSON.stringify({ hasSemanticContradiction: true, topLabel: 'trash', topScore: 0.91, scores: { trash: 0.91 } }));
      return;
    }
    if (req.url === '/api/ml/visual-text-recovery') {
      res.end(JSON.stringify({ extractedText: 'Submit', hasDiscrepancy: true, suggestedLabel: 'Submit', confidence: 0.92, explanation: 'Mismatch' }));
      return;
    }
    if (req.url === '/api/genome/embed') {
      res.end(JSON.stringify({ vector: new Array(384).fill(0.05) }));
      return;
    }
    res.statusCode = 404;
    res.end('{}');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const mockBackendUrl = `http://127.0.0.1:${port}`;

  await withEnv(
    { PYTHON_BACKEND_URL: mockBackendUrl, WORKER_SECRET: 'unit-test-worker-secret' },
    async () => {
      backendBreaker.markOnline(mockBackendUrl);

      // 1 & 2. LLMRouter (slm-reason & slm-remediate)
      const router = new LLMRouter();
      const decision = await router.decideNextAction('Submit order', 'keyboard', '[1] button "Submit"', []);
      assert.equal(decision.engine, 'qwen2.5_coder_gpu');
      const remediated = await router.synthesizeRemediationCode('empty_accessible_name', '#btn');
      assert.equal(remediated, '<button aria-label="Close">X</button>');

      // 3. AutonomousReconEngine (slm-reason)
      const recon = new AutonomousReconEngine();
      const fakePage = {
        evaluate: async () => ({
          title: 'Checkout',
          headings: ['Payment'],
          primaryNavLinks: ['Home'],
          ctaButtons: ['Pay Now'],
          hasForm: true,
          hasSearch: false,
          hasModalTrigger: false,
          pageGenre: 'ecommerce',
        }),
      } as any;
      const mission = await recon.deduceMission(fakePage);
      assert.equal(mission.engineUsed, 'local_gpu_slm');

      // 4. ActionRanker (rank-action)
      const ranker = new ActionRanker(mockBackendUrl);
      const ranked = await ranker.rankNextActionAsync('Pay', [], '');
      assert.equal(ranked.source, 'gpu_lightgbm');

      // 5. ConformalImpactModel (impact/calibrate)
      const conformal = new ConformalImpactModel(mockBackendUrl);
      const calibrated = await conformal.scoreWithCalibratedInterval('keyboard_trap', 'keyboard', true, 1);
      assert.equal(calibrated.source, 'mapie_conformal');

      // 6. LabelQualityClassifier (label-quality)
      const labelQuality = new LabelQualityClassifier(mockBackendUrl);
      const labelRes = await labelQuality.classifyNameAsync('button', 'Submit order');
      assert.equal(labelRes.source, 'gpu_minilm');

      // 7. VisualAffordanceEngine (visual-affordance)
      const affordance = new VisualAffordanceEngine(mockBackendUrl);
      const affRes = await affordance.evaluateScreenshotAffordance('#btn', 'Save', 'ZmFrZQ==');
      assert.equal(affRes.source, 'gpu_clip');
      assert.equal(affRes.hasSemanticContradiction, true);

      // 8. VisualTextRecoveryClient (visual-text-recovery)
      const ocr = new VisualTextRecoveryClient(mockBackendUrl);
      const ocrRes = await ocr.analyzeVisualText('ZmFrZQ==', '', 'button');
      assert.equal(ocrRes.source, 'python_ocr_gpu');

      // 9. BarrierGenomeEncoder (genome/embed)
      const encoder = new BarrierGenomeEncoder();
      const vec = await encoder.encodeBarrierReal(
        { id: 'f1', kind: 'keyboard_trap', trustTier: 'proven', severityScore: 9.5, wcagRules: ['2.1.2'], title: 'Trap', summary: 'Trap' },
        { persona: 'keyboard', goal: 'Checkout', targetUrl: 'https://example.com', effortRatio: 1, taskSuccess: false, maxSteps: 8, stepCount: 2 }
      );
      assert.equal(vec.length, 768);

      const expectedPaths = [
        '/api/ml/slm-reason',
        '/api/ml/slm-remediate',
        '/api/ml/rank-action',
        '/api/impact/calibrate',
        '/api/ml/label-quality',
        '/api/ml/visual-affordance',
        '/api/ml/visual-text-recovery',
        '/api/genome/embed',
      ];
      for (const p of expectedPaths) {
        const match = capturedAuthHeaders.find((c) => c.path === p);
        assert.ok(match, `Expected backend call to ${p}`);
        assert.equal(match.auth, 'Bearer unit-test-worker-secret', `Expected Bearer auth header on ${p}`);
      }
    }
  );

  await new Promise<void>((resolve) => server.close(() => resolve()));
});
