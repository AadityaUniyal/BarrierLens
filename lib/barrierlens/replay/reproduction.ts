import type { ActionStep, AuditRun } from '../types';

/**
 * Turn a recorded run into a Playwright test that replays the same keys from a fresh page load,
 * with the focus the audit observed after each step as a comment to check against.
 */
export function reproductionScript(run: Pick<AuditRun, 'targetUrl' | 'goal' | 'steps'>): string {
  const lines: string[] = [
    `import { test } from '@playwright/test';`,
    ``,
    `// Recorded by BarrierLens. Replays the audit's key presses; compare focus with the comments.`,
    `test(${JSON.stringify(`Keyboard journey: ${run.goal || 'recorded audit'}`)}, async ({ page }) => {`,
    `  await page.goto(${JSON.stringify(run.targetUrl)});`,
  ];
  for (const step of run.steps) {
    const action = stepAction(step);
    if (!action) continue;
    const focus = step.activeElementAfter ? ` // step ${step.idx}: focus on ${step.activeElementAfter}` : ` // step ${step.idx}`;
    lines.push(`  ${action}${focus.replace(/\r?\n/g, ' ')}`);
  }
  lines.push(`});`, ``);
  return lines.join('\n');
}

function stepAction(step: ActionStep): string | null {
  if (step.actionType === 'press_key') return `await page.keyboard.press(${JSON.stringify(step.key || 'Tab')});`;
  if (step.actionType === 'type_text') return `await page.keyboard.type(${JSON.stringify(step.text ?? '')});`;
  if (step.actionType === 'wait') return `await page.waitForTimeout(400);`;
  return null;
}
