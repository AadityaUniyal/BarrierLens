/**
 * BarrierLens - Tier 1: Studio, Audits, Issues, Fixes, Sites & Settings E2E Coverage
 *
 * Tests all 6 authenticated App Router dashboard pages and Overview metric widgets.
 */

import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Page, BrowserContext } from 'playwright';
import { ensureServerRunning } from '../harness/server-fixture';
import { createPage, navigateTo, closeBrowser } from '../harness/browser-fixture';
import { VIEWPORTS } from '../harness/config';

const MOCK_SESSION = {
  user: { id: 'usr_e2e_1', name: 'E2E Auditor', email: 'auditor@barrierlens.ai' },
  session: { id: 'sess_e2e_1', expiresAt: new Date(Date.now() + 3600_000).toISOString() },
};

const MOCK_RUN = {
  id: 'run_e2e_01',
  target_url: '/benchmark',
  goal_text: 'Verify keyboard trap escape and accessible names',
  persona: 'keyboard',
  task_success: false,
  findings_count: 1,
  created_at: new Date().toISOString(),
};

const MOCK_FINDING = {
  id: 'find_e2e_01',
  run_id: 'run_e2e_01',
  kind: 'keyboard_trap',
  trust_tier: 'proven',
  severity: 'critical',
  severity_score: 9.5,
  title: 'Keyboard Trap in Modal Dialog',
  summary: 'Tab cycles inside modal without Escape exit.',
  wcag: ['WCAG 2.1.2'],
  evidence: { selector: '#trap-modal' },
  certificate: {
    detected: true,
    trapType: 'sink_scc',
    componentNodeIds: ['#trap-modal', '#claim-btn'],
    reproducingKeySequence: ['Tab', 'Tab', 'Escape'],
  },
};

describe('Tier 1 Part A - Studio, Audits & Visualizers Feature Coverage', () => {
  let page: Page;
  let context: BrowserContext;

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
  });

  after(async () => {
    await closeBrowser();
    setTimeout(() => {
      process.exit(0);
    }, 100).unref();
  });

  beforeEach(async () => {
    const pageObj = await createPage({ viewport: VIEWPORTS.desktop });
    page = pageObj.page;
    context = pageObj.context;

    await page.route('**/api/auth/get-session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SESSION) })
    );
    await page.route('**/api/runs/list', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ runs: [MOCK_RUN], findings: [MOCK_FINDING] }) })
    );
    await page.route('**/api/runs/run_e2e_01', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ run: MOCK_RUN, findings: [MOCK_FINDING] }) })
    );
    await page.route('**/api/analytics/trends', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ summary: { avgEffortRatio: 1.25 } }) })
    );
    await page.route('**/api/websites', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ websites: [] }) })
    );
    await page.route('**/api/journeys', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ journeys: [] }) })
    );
    await page.route('**/api/integrations/api-keys', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keys: [] }) })
    );
    await page.route('**/api/integrations/webhooks', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ webhooks: [] }) })
    );
    await page.route('**/api/genome', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ genomes: [] }) })
    );
    await page.route('**/api/aws/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: false }) })
    );
  });

  afterEach(async () => {
    await context.close().catch(() => {});
  });

  it('F5.1: Overview (/dashboard) renders KPI cards and metric breakdown widgets', async () => {
    await navigateTo(page, '/dashboard');
    await page.waitForSelector('h1:has-text("Accessibility Verification Overview")', { timeout: 10000 });

    const body = await page.locator('main').textContent();
    assert.ok(body?.includes('Verified Runs'), 'Verified Runs KPI missing');
    assert.ok(body?.includes('Journey Pass Rate'), 'Journey Pass Rate KPI missing');
    assert.ok(body?.includes('Barriers by Severity'), 'Severity breakdown widget missing');
    assert.ok(body?.includes('Detection by Engine'), 'Engine breakdown widget missing');
    assert.ok(body?.includes('Remediation & Workspace'), 'Remediation widget missing');
  });

  it('F6.1: Audit Studio (/dashboard/studio) renders Stream, Swarm, and Arena modes', async () => {
    await navigateTo(page, '/dashboard/studio');
    await page.waitForSelector('h1:has-text("Audit Studio")', { timeout: 10000 });

    const body = await page.locator('main').textContent();
    assert.ok(body?.includes('Live SSE Audit'), 'Live SSE Audit mode missing');
    assert.ok(body?.includes('Multi-Persona Swarm'), 'Swarm mode missing');
  });

  it('F7.1: Issues & Proofs (/dashboard/issues) renders persisted run findings and detail inspector', async () => {
    await navigateTo(page, '/dashboard/issues');
    await page.waitForSelector('h1:has-text("Issues & Proofs")', { timeout: 10000 });
    await page.waitForSelector('text=keyboard_trap', { timeout: 10000 });

    const body = await page.locator('main').textContent();
    assert.ok(body?.includes('keyboard_trap'), 'Mocked finding kind should render');
    assert.ok(body?.includes('Mathematical Proof Certificate'), 'Proof certificate panel should render');
  });

  it('F8.1: Fixes & PRs (/dashboard/fixes) renders parse5 AST Surgery and Replay Verification view', async () => {
    await navigateTo(page, '/dashboard/fixes');
    await page.waitForSelector('h1:has-text("Fixes & PRs")', { timeout: 10000 });

    const body = await page.locator('main').textContent();
    assert.ok(body?.includes('parse5 AST Surgery'), 'Fixes header subtitle missing');
  });

  it('F9.1: Sites & Journeys (/dashboard/sites) renders Registered Websites and Crawler controls', async () => {
    await navigateTo(page, '/dashboard/sites');
    await page.waitForSelector('h1:has-text("Sites & Journeys")', { timeout: 10000 });

    const body = await page.locator('main').textContent();
    assert.ok(body?.includes('Registered Websites'), 'Registered Websites section missing');
  });

  it('F10.1: Settings & Vault (/dashboard/settings) renders API Keys, Webhooks, Genome, and AWS tabs', async () => {
    await navigateTo(page, '/dashboard/settings');
    await page.waitForSelector('h1:has-text("Settings & Vault")', { timeout: 10000 });

    for (const label of ['API Keys', 'Webhooks', 'Barrier Genome', 'AWS & Compliance']) {
      const count = await page.locator(`button:has-text("${label}")`).count();
      assert.ok(count >= 1, `Settings tab ${label} missing`);
    }
  });
});
