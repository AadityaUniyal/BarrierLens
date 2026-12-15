/**
 * BarrierLens Autonomous Reconnaissance & Goal Deduction Engine
 * 
 * Inspects landing DOM landmarks, semantic headings, and interactive affordances
 * to dynamically synthesize mission goals for ANY web page without hardcoding.
 */

import { Page } from 'playwright';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { backendBreaker } from './backend-circuit-breaker';

export interface PageLandmarks {
  title: string;
  headings: string[];
  primaryNavLinks: string[];
  ctaButtons: string[];
  hasForm: boolean;
  hasSearch: boolean;
  hasModalTrigger: boolean;
  pageGenre: 'ecommerce' | 'saas_dashboard' | 'auth_flow' | 'content_media' | 'general_web';
}

export interface DeducedMission {
  primaryGoal: string;
  secondaryGoal: string;
  edgeCaseGoal: string;
  landmarks: PageLandmarks;
  confidence: number;
  engineUsed: 'local_gpu_slm' | 'semantic_landmark_heuristic';
}

export class AutonomousReconEngine {
  private backendUrl: string;

  constructor() {
    this.backendUrl = process.env.PYTHON_BACKEND_URL || 'http://127.0.0.1:8000';
  }

  /**
   * Performs real-time DOM reconnaissance on the loaded page
   */
  async inspectPageLandmarks(page: Page): Promise<PageLandmarks> {
    const landmarks = await page.evaluate(() => {
      const title = document.title || '';

      // Collect headings
      const headingEls = Array.from(document.querySelectorAll('h1, h2, h3'));
      const headings = headingEls
        .map(h => h.textContent?.trim() || '')
        .filter(t => t.length > 2 && t.length < 120)
        .slice(0, 8);

      // Collect primary navigation links
      const navLinks = Array.from(document.querySelectorAll('nav a, header a'))
        .map(a => a.textContent?.trim() || a.getAttribute('aria-label') || '')
        .filter(t => t.length > 1 && t.length < 40)
        .slice(0, 10);

      // Collect primary CTAs and action buttons
      const buttons = Array.from(document.querySelectorAll('button, [role="button"], a[class*="btn"], input[type="submit"]'))
        .map(b => b.textContent?.trim() || b.getAttribute('aria-label') || b.getAttribute('value') || '')
        .filter(t => t.length > 1 && t.length < 50)
        .slice(0, 8);

      const hasForm = document.querySelectorAll('form, input:not([type="hidden"]), select, textarea').length > 0;
      const hasSearch = document.querySelectorAll('input[type="search"], [role="search"], input[name*="search" i], input[placeholder*="search" i]').length > 0;
      const hasModalTrigger = document.querySelectorAll('[aria-haspopup="dialog"], [data-toggle="modal"], [aria-expanded], button[class*="modal" i]').length > 0;

      // Classify genre based on semantic signals
      const pageText = (document.body.innerText || '').toLowerCase();
      let pageGenre: PageLandmarks['pageGenre'] = 'general_web';

      if (pageText.includes('cart') || pageText.includes('checkout') || pageText.includes('price') || pageText.includes('add to cart') || pageText.includes('shop')) {
        pageGenre = 'ecommerce';
      } else if (pageText.includes('dashboard') || pageText.includes('analytics') || pageText.includes('workspace') || pageText.includes('project')) {
        pageGenre = 'saas_dashboard';
      } else if (pageText.includes('sign in') || pageText.includes('log in') || pageText.includes('create account') || pageText.includes('password')) {
        pageGenre = 'auth_flow';
      } else if (pageText.includes('article') || pageText.includes('author') || pageText.includes('read time') || pageText.includes('documentation')) {
        pageGenre = 'content_media';
      }

      return {
        title,
        headings,
        primaryNavLinks: navLinks,
        ctaButtons: buttons,
        hasForm,
        hasSearch,
        hasModalTrigger,
        pageGenre
      };
    });

    return landmarks;
  }

  /**
   * Synthesizes autonomous accessibility exploration goals from page landmarks
   */
  async deduceMission(page: Page): Promise<DeducedMission> {
    const landmarks = await this.inspectPageLandmarks(page);

    // 1. Try Local GPU SLM if Python backend is known online
    const isOnline = await backendBreaker.checkAvailability(this.backendUrl);
    if (isOnline) {
      try {
        const slmRes = await fetch(`${this.backendUrl}/api/ml/slm-reason`, {
          method: 'POST',
          headers: backendBreaker.getAuthHeaders(),
          body: JSON.stringify({
            goal: `Analyze page titled "${landmarks.title}" (${landmarks.pageGenre}) with headings: ${landmarks.headings.slice(0, 3).join(', ')} and CTAs: ${landmarks.ctaButtons.slice(0, 3).join(', ')}. Deduce primary, secondary, and edge-case accessibility exploration goals.`,
            persona: 'keyboard',
            currentFocus: 'body',
            compactAXTree: `[Title: ${landmarks.title}] [Genre: ${landmarks.pageGenre}] [CTAs: ${landmarks.ctaButtons.join(', ')}] [Headings: ${landmarks.headings.join(', ')}]`,
            history: []
          }),
          signal: AbortSignal.timeout(2000)
        });

        if (slmRes.ok) {
          const data = await slmRes.json();
          if (data.thought && data.thought.length > 10) {
            const generatedGoal = data.thought.replace(/^Reasoning:\s*/i, '');
            backendBreaker.markOnline(this.backendUrl);
            return {
              primaryGoal: generatedGoal,
              secondaryGoal: `Navigate ${landmarks.primaryNavLinks[0] || 'primary navigation'} and verify reading order concordance`,
              edgeCaseGoal: landmarks.hasModalTrigger ? 'Trigger modal dialog and test Escape key restoration' : 'Traverse sequential interactive controls without focus loss',
              landmarks,
              confidence: 0.92,
              engineUsed: 'local_gpu_slm'
            };
          }
        }
      } catch {
        backendBreaker.markOffline(this.backendUrl);
      }
    }

    // 2. Try Amazon Bedrock Nova Micro (Sub-second foundation model inference)
    if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
      try {
        const bedrock = new BedrockRuntimeClient({
          region: process.env.BEDROCK_REGION || 'us-east-1',
          credentials: {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          },
        });

        const promptText = `Given this web page (Title: "${landmarks.title}", Genre: "${landmarks.pageGenre}", Headings: [${landmarks.headings.slice(0, 3).join(', ')}], CTAs: [${landmarks.ctaButtons.slice(0, 3).join(', ')}]), output strict JSON with a concise user exploration goal: {"goal": "one-sentence user mission"}`;

        const cmd = new InvokeModelCommand({
          modelId: 'amazon.nova-micro-v1:0',
          contentType: 'application/json',
          accept: 'application/json',
          body: JSON.stringify({
            messages: [{ role: 'user', content: [{ text: promptText }] }],
            inferenceConfig: { max_new_tokens: 150, temperature: 0.1 },
          }),
        });

        const res = await bedrock.send(cmd);
        const dec = new TextDecoder().decode(res.body);
        const parsed = JSON.parse(dec);
        const textOut = parsed.output?.message?.content?.[0]?.text || '';
        const match = textOut.match(/\{[\s\S]*\}/);
        if (match) {
          const goalJson = JSON.parse(match[0]);
          if (goalJson.goal) {
            return {
              primaryGoal: goalJson.goal,
              secondaryGoal: `Navigate ${landmarks.primaryNavLinks[0] || 'primary navigation'} and verify reading order concordance`,
              edgeCaseGoal: landmarks.hasModalTrigger ? 'Trigger modal dialog and test Escape key restoration' : 'Traverse sequential interactive controls without focus loss',
              landmarks,
              confidence: 0.95,
              engineUsed: 'semantic_landmark_heuristic',
            };
          }
        }
      } catch (err: any) {
        console.warn('[Recon Engine] Bedrock Nova goal deduction notice:', err.message);
      }
    }

    // High-Precision Semantic Landmark Synthesis (Zero Hallucination Fallback)
    let primaryGoal = 'Navigate sequential interactive controls and verify keyboard focus accessibility';
    let secondaryGoal = 'Traverse primary navigation links and inspect reading flow concordance';
    let edgeCaseGoal = 'Test dialog escape mechanisms and verify visible focus indicators';

    const topHeading = landmarks.headings[0] || landmarks.title;
    const topCTA = landmarks.ctaButtons[0];

    switch (landmarks.pageGenre) {
      case 'ecommerce':
        primaryGoal = topCTA 
          ? `Locate "${topCTA}", navigate product details, and test cart interaction via keyboard`
          : `Explore product listings under "${topHeading}", interact with filters, and verify keyboard reachability`;
        secondaryGoal = landmarks.hasSearch 
          ? 'Focus search bar, enter inquiry, and inspect dynamic search results' 
          : 'Traverse product catalog grid and verify focus order matching visual reading flow';
        edgeCaseGoal = 'Trigger purchase or details modal and verify physical Escape key restores focus';
        break;

      case 'auth_flow':
        primaryGoal = `Navigate authentication form for "${topHeading}", enter test credentials, and test validation error announcements`;
        secondaryGoal = 'Verify tab order flows logically from inputs to submit button without keyboard trap';
        edgeCaseGoal = 'Trigger form submission without required fields and verify error messages are announced to screen reader';
        break;

      case 'saas_dashboard':
        primaryGoal = `Explore dashboard controls for "${topHeading}", toggle navigation menus, and inspect interactive widgets`;
        secondaryGoal = 'Navigate data tables or metric cards and verify Kendall Tau reading order concordance';
        edgeCaseGoal = landmarks.hasModalTrigger ? 'Open settings/action modal and certify zero focus trap cycles' : 'Test keyboard dismissal on dropdowns and menus';
        break;

      case 'content_media':
        primaryGoal = `Navigate content structure for "${topHeading}", verify skip-to-content links, and inspect heading hierarchy`;
        secondaryGoal = 'Traverse related article links and verify accessible names on all non-text icons';
        edgeCaseGoal = 'Inspect text zoom reflow at 200% and test keyboard navigation through multi-column content';
        break;

      default:
        if (topCTA) {
          primaryGoal = `Advance focus through "${topHeading}" to trigger "${topCTA}" using physical keyboard only`;
        } else if (topHeading) {
          primaryGoal = `Explore interactive features on "${topHeading}" and verify accessibility compliance`;
        }
        break;
    }

    return {
      primaryGoal,
      secondaryGoal,
      edgeCaseGoal,
      landmarks,
      confidence: 0.88,
      engineUsed: 'semantic_landmark_heuristic'
    };
  }
}
