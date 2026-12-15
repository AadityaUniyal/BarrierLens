/**
 * BarrierLens E2E Test Suite - Harness Configuration
 *
 * Provides centralized environment variables, URLs, viewports, and timeout settings
 * aligned with the current BarrierLens App Router routes and API surface.
 */

export interface ViewportDimensions {
  width: number;
  height: number;
}

export interface E2ETimeouts {
  navigation: number;
  assertion: number;
  action: number;
  serverStartup: number;
  network: number;
}

export const BASE_URL: string = (
  process.env.E2E_BASE_URL ||
  'http://127.0.0.1:3456'
).replace(/\/$/, '');

let parsedUrl: URL;
try {
  parsedUrl = new URL(BASE_URL);
} catch {
  parsedUrl = new URL('http://127.0.0.1:3456');
}

export const SERVER_PORT: number = parsedUrl.port ? parseInt(parsedUrl.port, 10) : 3456;
export const SERVER_HOST: string = parsedUrl.hostname || '127.0.0.1';

export const TIMEOUTS: E2ETimeouts = {
  navigation: process.env.E2E_NAV_TIMEOUT ? parseInt(process.env.E2E_NAV_TIMEOUT, 10) : 30_000,
  assertion: process.env.E2E_ASSERT_TIMEOUT ? parseInt(process.env.E2E_ASSERT_TIMEOUT, 10) : 10_000,
  action: process.env.E2E_ACTION_TIMEOUT ? parseInt(process.env.E2E_ACTION_TIMEOUT, 10) : 15_000,
  serverStartup: process.env.E2E_SERVER_TIMEOUT ? parseInt(process.env.E2E_SERVER_TIMEOUT, 10) : 60_000,
  network: process.env.E2E_NETWORK_TIMEOUT ? parseInt(process.env.E2E_NETWORK_TIMEOUT, 10) : 15_000,
};

export const VIEWPORTS: Record<string, ViewportDimensions> = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 375, height: 667 },
  mobile390: { width: 390, height: 844 },
  mobile320: { width: 320, height: 568 },
  tablet: { width: 768, height: 1024 },
  fourK: { width: 3840, height: 2160 },
  ultrawide: { width: 3440, height: 1440 },
};

export const ROUTES = {
  landing: '/',
  login: '/login',
  dashboard: '/dashboard',
  studio: '/dashboard/studio',
  targets: '/dashboard/targets',
  issues: '/dashboard/issues',
  compliance: '/dashboard/compliance',
  fixes: '/dashboard/fixes',
  settings: '/dashboard/settings',
  api: {
    health: '/api/health',
    auditEnqueue: '/api/audit/enqueue',
    auditStatus: (id: string) => `/api/audit/status/${id}`,
    auditEvents: (id: string) => `/api/audit/events/${id}`,
    auditCancel: '/api/audit/cancel',
    auditById: (id: string) => `/api/audit/${id}`,
    auditExport: (id: string) => `/api/audit/${id}/export`,
    runsList: '/api/runs/list',
    runById: (id: string) => `/api/runs/${id}`,
    websites: '/api/websites',
    websiteById: (id: string) => `/api/websites/${id}`,
    findingsTriage: '/api/findings/triage',
    apiKeys: '/api/integrations/api-keys',
    webhooks: '/api/integrations/webhooks',
    authSession: '/api/auth/get-session',
    authSignUpEmail: '/api/auth/sign-up/email',
    authSignInEmail: '/api/auth/sign-in/email',
    authSignOut: '/api/auth/sign-out',
  },
} as const;

export const DISABLED_EXPERIMENTAL_ROUTES: readonly string[] = [
  '/api/adversarial/run',
  '/api/analytics/trends',
  '/api/audit/run',
  '/api/audit/stream',
  '/api/audit/swarm',
  '/api/aws/status',
  '/api/badge/self-audit',
  '/api/compliance/poa-ledger',
  '/api/crawler/discover',
  '/api/genome',
  '/api/integrations/github',
  '/api/integrations/github/pr',
  '/api/journeys',
  '/api/reasoner',
  '/api/repair/patch',
  '/api/repair/verify',
  '/api/setup-schema',
  '/api/status',
  '/api/strands',
  '/api/worker/tick',
];

/**
 * Resolves a relative path to a fully qualified URL using BASE_URL.
 */
export function resolveUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_URL}${cleanPath}`;
}

export const E2E_CONFIG = {
  baseUrl: BASE_URL,
  host: SERVER_HOST,
  port: SERVER_PORT,
  timeouts: TIMEOUTS,
  viewports: VIEWPORTS,
  routes: ROUTES,
  disabledExperimentalRoutes: DISABLED_EXPERIMENTAL_ROUTES,
  resolveUrl,
};

export default E2E_CONFIG;
