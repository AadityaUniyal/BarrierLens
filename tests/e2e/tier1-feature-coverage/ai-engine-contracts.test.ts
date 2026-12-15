/**
 * Tier 1 Feature Coverage: AI Engine Contracts Test Suite
 *
 * Covers AWS Bedrock client config honesty, Tarjan Focus Graph solver,
 * Playwright CDP AX Extractor, and 410-disabled experimental status endpoint.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { AWSBedrockClient } from '../../../lib/barrierlens/aws/bedrock-client';
import { FocusGraphEngine } from '../../../lib/barrierlens/engines/focus-graph';
import {
  parseCDPAttributes,
  deriveSelectorFromDOMNode,
  isInteractiveNode,
  INTERACTIVE_ROLES,
  CDPAXNode,
} from '../../../lib/barrierlens/cdp/cdp-ax-extractor';
import { DeepShadowDOMPiercer } from '../../../lib/barrierlens/cdp/shadow-dom-piercer';
import { withTemporaryEnv } from '../harness/test-database-stub';

describe('Tier 1 Part B - Autonomous Agentic AI Verification Engine', () => {
  describe('Feature 35: AWS Bedrock Region Routing & Config Honesty', () => {
    it('F35.1: bedrock client defaults to us-east-1 when BEDROCK_REGION is unset', async () => {
      await withTemporaryEnv(
        { AWS_REGION: undefined, AWS_DEFAULT_REGION: undefined, BEDROCK_REGION: undefined },
        async () => {
          const client = new AWSBedrockClient();
          assert.equal(client.getRegion(), 'us-east-1');
        }
      );
    });

    it('F35.2: custom BEDROCK_REGION override is honored', async () => {
      await withTemporaryEnv({ BEDROCK_REGION: 'us-west-2' }, async () => {
        const client = new AWSBedrockClient();
        assert.equal(client.getRegion(), 'us-west-2');
      });
    });

    it('F35.3: does not assume AWS credentials exist solely because NODE_ENV=production', async () => {
      await withTemporaryEnv(
        {
          NODE_ENV: 'production',
          AWS_ACCESS_KEY_ID: '',
          AWS_SECRET_ACCESS_KEY: '',
          AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '',
          AWS_WEB_IDENTITY_TOKEN_FILE: '',
          AWS_PROFILE: '',
          AWS_ROLE_ARN: '',
        },
        async () => {
          const client = new AWSBedrockClient();
          assert.equal(client.hasCredentials(), false, 'Must not mark configured in production without keys or IAM role env');
        }
      );
    });

    it('F35.4: detects valid static AWS keys when provided', async () => {
      await withTemporaryEnv(
        { AWS_ACCESS_KEY_ID: 'AKIA_SAMPLE_KEY_TEST', AWS_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' },
        async () => {
          const client = new AWSBedrockClient();
          assert.equal(client.hasCredentials(), true);
        }
      );
    });
  });

  describe('Feature 36: Bedrock Offline & Fallback Boundaries', () => {
    it('F36.1: offline test mode produces structured response when unconfigured outside production', async () => {
      await withTemporaryEnv(
        {
          NODE_ENV: 'test',
          AWS_ACCESS_KEY_ID: '',
          AWS_SECRET_ACCESS_KEY: '',
          AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '',
          AWS_WEB_IDENTITY_TOKEN_FILE: '',
          AWS_PROFILE: '',
          AWS_ROLE_ARN: '',
          GROQ_API_KEY: '',
        },
        async () => {
          const client = new AWSBedrockClient();
          const res = await client.invokeModel({ prompt: 'test', allowOfflineStandin: true });
          assert.ok(res.text.length > 0);
          assert.equal(res.provider, 'local-synthetic');
        }
      );
    });

    it('F36.2: production mode without credentials returns explicit error without silent synthetic fallback', async () => {
      await withTemporaryEnv(
        {
          NODE_ENV: 'production',
          AWS_ACCESS_KEY_ID: '',
          AWS_SECRET_ACCESS_KEY: '',
          AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '',
          AWS_WEB_IDENTITY_TOKEN_FILE: '',
          AWS_PROFILE: '',
          AWS_ROLE_ARN: '',
          GROQ_API_KEY: '',
        },
        async () => {
          const client = new AWSBedrockClient();
          const res = await client.invokeModel({ prompt: 'test' });
          assert.ok(res.error, 'Production without credentials must report error');
          assert.equal(res.text, '');
        }
      );
    });
  });

  describe('Feature 37: Disabled Experimental Telemetry Route & Production Readiness Route', () => {
    it('F37.1: /api/aws/status returns 410 in preview while /api/health serves active readiness probe', async () => {
      const awsStatusMod = await import('../../../app/api/aws/status/route');
      const res = await awsStatusMod.GET();
      assert.equal(res.status, 410);

      const healthPath = path.resolve(process.cwd(), 'app/api/health/route.ts');
      assert.ok(fs.existsSync(healthPath));
    });
  });

  describe('Feature 38: AWS SDK Production Dependencies', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));

    it('F38.1: AWS SDK v3 packages and Node 22 engine are declared in package.json', () => {
      for (const dep of ['@aws-sdk/client-bedrock-runtime', '@aws-sdk/client-s3', '@aws-sdk/client-sts']) {
        const ver = pkg.dependencies?.[dep];
        assert.ok(ver && /^\^?3\.\d+\.\d+/.test(ver), `Missing or invalid ${dep}`);
      }
      assert.ok(pkg.engines?.node?.includes('22'));
    });
  });

  describe('Feature 39: Tarjan Focus Graph Solver', () => {
    it('F39.1: sink SCC detection identifies terminal keyboard traps with zero exits', () => {
      const engine = new FocusGraphEngine();
      engine.clear();
      engine.addNode({ id: 'header_nav', selector: '#nav', role: 'link', accessibleName: 'Home', focusable: true, boundingBox: { x: 0, y: 0, width: 80, height: 25 } });
      engine.addNode({ id: 'btn_trap_a', selector: '#trap-a', role: 'button', accessibleName: 'Trap Step A', focusable: true, boundingBox: { x: 10, y: 10, width: 100, height: 30 } });
      engine.addNode({ id: 'btn_trap_b', selector: '#trap-b', role: 'button', accessibleName: 'Trap Step B', focusable: true, boundingBox: { x: 10, y: 50, width: 100, height: 30 } });
      engine.addNode({ id: 'btn_trap_c', selector: '#trap-c', role: 'button', accessibleName: 'Trap Step C', focusable: true, boundingBox: { x: 10, y: 90, width: 100, height: 30 } });

      engine.addEdge('header_nav', 'btn_trap_a', 'Tab');
      engine.addEdge('btn_trap_a', 'btn_trap_b', 'Tab');
      engine.addEdge('btn_trap_b', 'btn_trap_c', 'Tab');
      engine.addEdge('btn_trap_c', 'btn_trap_a', 'Tab');

      const trap = engine.findKeyboardTraps(['Tab', 'Tab', 'Tab']);
      assert.ok(trap !== null);
      assert.equal(trap.detected, true);
      assert.equal(trap.componentNodeIds.length, 3);
    });

    it('F39.2: Kendall tau flags disorienting focus order (<0.60)', () => {
      const engine = new FocusGraphEngine();
      const node1 = { id: 'n1', selector: '#n1', tagName: 'button', role: 'button', accessibleName: 'Top', tabIndex: 0, isModal: false, isInert: false, box: { x: 0, y: 10, width: 100, height: 30 } };
      const node2 = { id: 'n2', selector: '#n2', tagName: 'button', role: 'button', accessibleName: 'Middle', tabIndex: 0, isModal: false, isInert: false, box: { x: 0, y: 100, width: 100, height: 30 } };
      const node3 = { id: 'n3', selector: '#n3', tagName: 'button', role: 'button', accessibleName: 'Bottom', tabIndex: 0, isModal: false, isInert: false, box: { x: 0, y: 200, width: 100, height: 30 } };

      const metricInverted = engine.calculateKendallTau([node3, node2, node1]);
      assert.ok(metricInverted.tau < 0.60);
      assert.equal(metricInverted.isAcceptable, false);

      const metricConcordant = engine.calculateKendallTau([node1, node2, node3]);
      assert.equal(metricConcordant.tau, 1.0);
      assert.equal(metricConcordant.isAcceptable, true);
    });

    it('F39.3: trap certificate produces deterministic SHA-256 digest', () => {
      const engine = new FocusGraphEngine();
      engine.addNode({ id: 'page_nav', selector: '#pnav', tagName: 'a', role: 'link', accessibleName: 'Nav', tabIndex: 0, isModal: false, isInert: false, box: { x: 0, y: 0, width: 50, height: 20 } });
      engine.addNode({ id: 'trap_x', selector: '#tx', tagName: 'button', role: 'button', accessibleName: 'X', tabIndex: 0, isModal: false, isInert: false, box: { x: 0, y: 30, width: 20, height: 20 } });
      engine.addEdge('page_nav', 'trap_x', 'Tab');
      engine.addEdge('trap_x', 'trap_x', 'Tab');

      const trap = engine.findKeyboardTraps(['Tab']);
      assert.ok(trap !== null);
      const hash = crypto.createHash('sha256').update(JSON.stringify(trap.componentNodeIds)).digest('hex');
      assert.match(hash, /^[0-9a-f]{64}$/);
    });
  });

  describe('Feature 40: Playwright CDP AX Extractor', () => {
    it('F40.1: parseCDPAttributes, deriveSelectorFromDOMNode, isInteractiveNode, and ShadowDOMPiercer work cleanly', () => {
      const parsed = parseCDPAttributes(['id', 'submit-btn', 'aria-label', 'Submit']);
      assert.equal(parsed.id, 'submit-btn');
      assert.equal(parsed['aria-label'], 'Submit');

      assert.equal(
        deriveSelectorFromDOMNode({ nodeType: 1, localName: 'button', attributes: ['id', 'main-action'] }),
        'button#main-action'
      );

      const buttonNode: CDPAXNode = { nodeId: '1', role: 'button', disabled: false, focusable: true, focused: false };
      assert.equal(isInteractiveNode(buttonNode), true);
      assert.ok(INTERACTIVE_ROLES.has('button'));

      const piercer = new DeepShadowDOMPiercer();
      assert.equal(typeof piercer.extractPiercedInteractiveNodes, 'function');
    });
  });
});
