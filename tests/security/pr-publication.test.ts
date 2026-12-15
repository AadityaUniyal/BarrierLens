import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GitHubPREngine} from '../../lib/barrierlens/bot/github-pr-engine';
import type {AuditRun} from '../../lib/barrierlens/types';

const run: AuditRun = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  targetUrl: 'https://example.com',
  goal: 'Reach the main heading',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-05T00:00:00Z',
  finishedAt: '2026-12-05T00:00:01Z',
  taskSuccess: true,
  effortRatio: null,
  steps: [],
  findings: [],
  tierMix: {tier0Rules: 0, tier1Ranker: 0, tier2Groq: 0, tier3Gemini: 0},
};

test('unverified proposals cannot publish or fabricate a PR', async () => {
  const engine = new GitHubPREngine();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Network must not be reached'); };
  try {
    const result = await engine.createSelfHealingPR({
      owner: 'example', repo: 'site', token: 'test-token', run, findings: [],
      patchBundle: {combinedPatch: '', patches: []},
    });
    assert.equal(result.status, 'error');
    assert.equal(result.prUrl, undefined);
    assert.equal(result.prNumber, undefined);
    assert.equal(result.commitsCreated, 0);
    assert.match(result.message, /verification/);
    assert.deepEqual(engine.generateCheckAnnotations([]), []);
    const body = engine.generatePRBody(run, [], {combinedPatch: '', patches: []});
    assert.match(body, /Not measured/);
    assert.match(body, /Unverified proposal/);
    assert.doesNotMatch(body, /Verified Findings Remediated|Report generated cryptographically/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
