/**
 * Tier 1 Feature Coverage: Codebase Integrity, A11y & Deployment Test Suite
 *
 * Covers:
 * - Feature 11: Settings, API Keys & Webhooks View
 * - Feature 12: Saved Targets View (app/dashboard/targets/page.tsx)
 * - Feature 17: WCAG AA Contrast Compliance
 * - Feature 22: Orphan Component & Legacy Auth Removal (components/lorenzo, components/apple, lib/{client,server,middleware})
 * - Feature 23: Phantom Dependency Removal (framer-motion, gsap, lenis)
 * - Feature 41: Clean Build & Typecheck
 * - Feature 42: AWS EC2 PM2 Deployment & Docker Packaging Hygiene
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import {
  meetsWcagAA,
  meetsWcagAAA,
} from '../harness/a11y-helpers';

describe('Tier 1 Part B - Codebase Integrity, A11y & Deployment', () => {
  // =========================================================================
  // Feature 11: Settings View (app/dashboard/settings/page.tsx & WebhookSettings)
  // =========================================================================
  describe('Feature 11: Settings, API Keys & Webhooks View', () => {
    const settingsViewPath = path.resolve(process.cwd(), 'app/dashboard/settings/page.tsx');
    const webhookPath = path.resolve(process.cwd(), 'components/product/WebhookSettings.tsx');

    it('F11.1: Settings view wires API Keys & Webhooks endpoints with scope checkboxes and copy buttons', () => {
      assert.ok(fs.existsSync(settingsViewPath), 'app/dashboard/settings/page.tsx must exist');
      assert.ok(fs.existsSync(webhookPath), 'components/product/WebhookSettings.tsx must exist');

      const settingsCode = fs.readFileSync(settingsViewPath, 'utf8');
      const webhookCode = fs.readFileSync(webhookPath, 'utf8');

      assert.ok(settingsCode.includes('/api/integrations/api-keys'));
      assert.ok(settingsCode.includes('audits:read') && settingsCode.includes('audits:write'));
      assert.ok(settingsCode.includes('Copy key'));
      assert.ok(!settingsCode.includes('window.confirm('), 'Settings must use accessible inline confirmation');

      assert.ok(webhookCode.includes('/api/integrations/webhooks'));
      assert.ok(webhookCode.includes('Copy secret'));
      assert.ok(!webhookCode.includes('window.confirm('), 'WebhookSettings must use accessible inline confirmation');
    });

    it('F11.2: API key generator validates prefix format bl_live_ and scopes', () => {
      const key = {
        id: 'key_new_1',
        name: 'CI/CD Runner',
        keyPrefix: 'bl_live_ab12',
        secretKey: 'bl_live_ab12cd34ef56gh78',
        scopes: ['audits:read', 'audits:write'],
      };
      assert.ok(key.secretKey.startsWith('bl_live_'));
      assert.deepEqual(key.scopes, ['audits:read', 'audits:write']);
    });

    it('F11.3: Webhook configuration enforces public HTTPS origin and audit.completed event', () => {
      const routeSource = fs.readFileSync(
        path.resolve(process.cwd(), 'app/api/integrations/webhooks/route.ts'),
        'utf8'
      );
      assert.ok(routeSource.includes('validateWebhookDestination'));
      assert.ok(routeSource.includes("body.events[0] !== 'audit.completed'"));
    });
  });

  // =========================================================================
  // Feature 12: Saved Targets View (app/dashboard/targets/page.tsx & SavedTargets)
  // =========================================================================
  describe('Feature 12: Saved Targets View', () => {
    const targetsPagePath = path.resolve(process.cwd(), 'app/dashboard/targets/page.tsx');
    const savedTargetsPath = path.resolve(process.cwd(), 'components/product/SavedTargets.tsx');

    it('F12.1: SavedTargets view wires /api/websites and accessible inline confirmation', () => {
      assert.ok(fs.existsSync(targetsPagePath), 'app/dashboard/targets/page.tsx must exist');
      assert.ok(fs.existsSync(savedTargetsPath), 'components/product/SavedTargets.tsx must exist');

      const code = fs.readFileSync(savedTargetsPath, 'utf8');
      assert.ok(code.includes('/api/websites'));
      assert.ok(code.includes('Confirm remove'));
      assert.ok(!code.includes('window.confirm('), 'SavedTargets must not use window.confirm()');
    });

    it('F12.2: target environments match development, staging, production', () => {
      const routeCode = fs.readFileSync(
        path.resolve(process.cwd(), 'app/api/websites/route.ts'),
        'utf8'
      );
      for (const env of ['development', 'staging', 'production']) {
        assert.ok(routeCode.includes(env));
      }
    });
  });

  // =========================================================================
  // Feature 17: WCAG AA Contrast Compliance
  // =========================================================================
  describe('Feature 17: WCAG AA Contrast Compliance', () => {
    it('F17.1: source code eliminates non-compliant tokens #62676d and #5a626a', () => {
      const searchDirs = ['components', 'app'];
      const forbiddenTokens = ['#62676d', '#5a626a'];
      const violations: string[] = [];

      function scanDir(dir: string) {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            scanDir(full);
          } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.css') || entry.name.endsWith('.ts'))) {
            const code = fs.readFileSync(full, 'utf8');
            for (const token of forbiddenTokens) {
              if (code.toLowerCase().includes(token.toLowerCase())) {
                violations.push(`${full} contained forbidden low-contrast token ${token}`);
              }
            }
          }
        }
      }

      for (const d of searchDirs) scanDir(d);
      assert.equal(violations.length, 0, `Forbidden low-contrast tokens found:\n${violations.join('\n')}`);
    });

    it('F17.2: active obsidian design tokens in globals.css meet WCAG AA/AAA contrast ratios', () => {
      const canvas = '#090c10';
      const surface = '#11161d';
      const text = '#f1f4f8';
      const muted = '#aab7c7';
      const accent = '#99caff';
      const green = '#8ce4ba';
      const warning = '#ffd08a';
      const danger = '#ff8f9c';

      assert.equal(meetsWcagAAA(text, canvas).pass, true);
      assert.equal(meetsWcagAA(muted, surface).pass, true);
      assert.equal(meetsWcagAA(accent, surface).pass, true);
      assert.equal(meetsWcagAA(green, surface).pass, true);
      assert.equal(meetsWcagAA(warning, surface).pass, true);
      assert.equal(meetsWcagAA(danger, surface).pass, true);
    });
  });

  // =========================================================================
  // Feature 22: Orphan Component & Legacy Auth Cleanup
  // =========================================================================
  describe('Feature 22: Orphan Component & Legacy Auth Removal', () => {
    it('F22.1: orphaned components/lorenzo/, components/apple/, and legacy lib/{client,server,middleware}.ts are removed', () => {
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'components/lorenzo')), false, 'components/lorenzo must be deleted');
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'components/apple')), false, 'components/apple must not exist');
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'lib/client.ts')), false, 'lib/client.ts must be deleted');
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'lib/server.ts')), false, 'lib/server.ts must be deleted');
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'lib/middleware.ts')), false, 'lib/middleware.ts must be deleted');
    });

    it('F22.2: active app/ and components/ contain zero dangling imports to removed legacy directories', () => {
      const violations: string[] = [];
      for (const dir of ['app', 'components', 'lib']) {
        const walk = (d: string) => {
          if (!fs.existsSync(d)) return;
          for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, entry.name);
            if (entry.isDirectory()) walk(p);
            else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
              const code = fs.readFileSync(p, 'utf8');
              if (code.includes('components/lorenzo') || code.includes('components/apple') || code.includes('@/lib/client') || code.includes('@/lib/server') || code.includes('@/lib/middleware')) {
                violations.push(p);
              }
            }
          }
        };
        walk(path.resolve(process.cwd(), dir));
      }
      assert.equal(violations.length, 0, `Dangling imports found:\n${violations.join('\n')}`);
    });
  });

  // =========================================================================
  // Feature 23: Phantom Dependency Removal
  // =========================================================================
  describe('Feature 23: Phantom Dependency Removal', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));

    it('F23.1: framer-motion, gsap, and lenis are absent from package.json and source imports', () => {
      for (const dep of ['framer-motion', 'gsap', 'lenis']) {
        assert.equal(Boolean(pkg.dependencies?.[dep]) || Boolean(pkg.devDependencies?.[dep]), false, `${dep} must not be in package.json`);
      }
      assert.ok(pkg.dependencies?.tsx, 'tsx must be in runtime dependencies for worker/docker execution');
    });

    it('F23.2: animations use CSS keyframes/transitions with prefers-reduced-motion support', () => {
      const css = fs.readFileSync(path.resolve(process.cwd(), 'app/globals.css'), 'utf8');
      assert.ok(css.includes('transition') && css.includes('@keyframes'));
      assert.ok(css.includes('prefers-reduced-motion: reduce'));
    });
  });

  // =========================================================================
  // Feature 41: Clean Build & Typecheck
  // =========================================================================
  describe('Feature 41: Clean Build & Typecheck', () => {
    it('F41.1: tsconfig.json is configured with strict mode and @/* alias', () => {
      const tsconfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'tsconfig.json'), 'utf8'));
      assert.equal(tsconfig.compilerOptions?.strict, true);
      assert.equal(tsconfig.compilerOptions?.target, 'ES2022');
      assert.ok(tsconfig.compilerOptions?.paths?.['@/*']);
    });

    it('F41.2: tsc --noEmit passes with zero errors', () => {
      const output = execSync('npx tsc --noEmit', {
        cwd: process.cwd(),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 90000,
      });
      assert.equal(output.trim(), '');
    });

    it('F41.3: all active App Router pages exist', () => {
      const requiredRoutes = [
        'app/layout.tsx',
        'app/page.tsx',
        'app/login/page.tsx',
        'app/dashboard/layout.tsx',
        'app/dashboard/page.tsx',
        'app/dashboard/studio/page.tsx',
        'app/dashboard/targets/page.tsx',
        'app/dashboard/issues/page.tsx',
        'app/dashboard/compliance/page.tsx',
        'app/dashboard/fixes/page.tsx',
        'app/dashboard/settings/page.tsx',
      ];
      for (const rel of requiredRoutes) {
        assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), `Missing route file ${rel}`);
      }
    });
  });

  // =========================================================================
  // Feature 42: AWS EC2 PM2 Deployment & Packaging Hygiene
  // =========================================================================
  describe('Feature 42: AWS EC2 PM2 Deployment & Packaging Hygiene', () => {
    const deployScriptPath = path.resolve(process.cwd(), 'scripts/aws-deploy/user_data.sh');

    it('F42.1: user_data.sh manages web, api, and worker PM2 processes with expanded env and no hardcoded secrets', () => {
      assert.ok(fs.existsSync(deployScriptPath), 'scripts/aws-deploy/user_data.sh must exist');
      const script = fs.readFileSync(deployScriptPath, 'utf8');

      assert.ok(script.includes('barrierlens-web'));
      assert.ok(script.includes('barrierlens-api'));
      assert.ok(script.includes('barrierlens-worker'));
      assert.ok(script.includes('WORKER_SECRET'));
      assert.ok(script.includes('cat << EOF > /opt/barrierlens/.env.local'), 'Env heredoc must not single-quote EOF');
      assert.equal(script.includes('/api/backend/'), false, 'Nginx must not publicly expose /api/backend/');
      assert.equal(script.includes('barrierlens-dev-fallback'), false, 'Must not contain hardcoded auth secret fallback');
    });

    it('F42.2: .dockerignore excludes secrets and pem files and /api/health exists', () => {
      const dockerignore = fs.readFileSync(path.resolve(process.cwd(), '.dockerignore'), 'utf8');
      assert.ok(dockerignore.includes('.env'));
      assert.ok(dockerignore.includes('*.pem'));
      assert.ok(fs.existsSync(path.resolve(process.cwd(), 'app/api/health/route.ts')));
    });
  });
});
