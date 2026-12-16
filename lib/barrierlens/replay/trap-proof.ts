import type { Page } from 'playwright';

/**
 * Turning a detected keyboard trap into a proof.
 *
 * A trap is recorded during one long walk, so the keys that led into it include many presses that
 * do not matter. `ddmin` (Zeller's delta debugging) removes them: it keeps only a sequence that still
 * reproduces the trap from a fresh page load, and no single chunk of it can be dropped. The result is
 * then replayed several more times in new browser contexts; only a trap that reproduces every time
 * keeps the "proven" evidence tier.
 */

/** What "trapped" means for one finding, checked in a page after a key sequence. */
export interface TrapTarget {
  /** Focus graph members of the cycle (CSS selectors). Used for focus-cycle traps. */
  members?: string[];
  /** A container focus cannot leave (an open dialog). Used for dialog traps. */
  container?: string;
  /** Also check that Escape does not release focus (dialog traps). */
  checkEscape?: boolean;
}

export interface TrapProof {
  originalKeys: string[];
  minimalKeys: string[];
  /** Page loads spent by ddmin, excluding verification. */
  oracleCalls: number;
  /** True when ddmin ran out of budget; the sequence still reproduces but may not be 1-minimal. */
  budgetExhausted: boolean;
  verification: { attempts: number; reproduced: number };
  method: 'ddmin';
}

export interface DdminResult<T> {
  result: T[];
  calls: number;
  budgetExhausted: boolean;
}

/**
 * Delta debugging (ddmin). `test` must return true for `input`. Returns a subsequence for which
 * `test` is true and from which no chunk at the final granularity can be removed. Results of
 * `test` are cached by sequence, and at most `budget` calls are made.
 */
export async function ddmin<T>(input: T[], test: (candidate: T[]) => Promise<boolean>, budget = 32): Promise<DdminResult<T>> {
  const cache = new Map<string, boolean>();
  let calls = 0;
  let budgetExhausted = false;
  const run = async (candidate: T[]) => {
    const key = JSON.stringify(candidate);
    const known = cache.get(key);
    if (known !== undefined) return known;
    if (calls >= budget) {
      budgetExhausted = true;
      return false;
    }
    calls++;
    const outcome = await test(candidate);
    cache.set(key, outcome);
    return outcome;
  };

  // The empty sequence is the smallest possible answer (a trap reached on load, such as autofocus).
  if (input.length > 0 && (await run([]))) return { result: [], calls, budgetExhausted };

  let current = input;
  let granularity = 2;
  while (current.length >= 2) {
    const chunks = split(current, granularity);
    let reduced = false;
    for (const chunk of chunks) {
      if (await run(chunk)) {
        current = chunk;
        granularity = 2;
        reduced = true;
        break;
      }
    }
    if (!reduced) {
      for (let index = 0; index < chunks.length; index++) {
        const complement = chunks.filter((_, other) => other !== index).flat();
        if (await run(complement)) {
          current = complement;
          granularity = Math.max(granularity - 1, 2);
          reduced = true;
          break;
        }
      }
    }
    if (!reduced) {
      if (granularity >= current.length) break;
      granularity = Math.min(granularity * 2, current.length);
    }
    if (budgetExhausted) break;
  }
  return { result: current, calls, budgetExhausted };
}

function split<T>(items: T[], parts: number): T[][] {
  const chunks: T[][] = [];
  const size = items.length / parts;
  for (let index = 0; index < parts; index++) {
    const chunk = items.slice(Math.round(index * size), Math.round((index + 1) * size));
    if (chunk.length) chunks.push(chunk);
  }
  return chunks;
}

// Runs in the page. Members can be virtual ids such as "#list#option-3"; only the first id is a selector.
const FOCUS_INSIDE = `([members, container]) => {
  const active = document.activeElement;
  if (!active || active === document.body) return false;
  if (container) {
    const box = document.querySelector(container);
    if (!box || box.hidden || getComputedStyle(box).display === 'none') return false;
    return box.contains(active);
  }
  return members.some((member) => {
    const selector = member.replace(/^(#[^#\\s>]+)#.*$/, '$1');
    try {
      const element = document.querySelector(selector);
      return !!element && (element === active || element.contains(active));
    } catch (error) { return false; }
  });
}`;

// Let timers the page queued after a key press run before reading focus (see focus-graph settle()).
const SETTLE = `new Promise((resolve) => setTimeout(() => requestAnimationFrame(() => setTimeout(resolve, 0)), 0))`;

async function focusInside(page: Page, target: TrapTarget): Promise<boolean> {
  await page.evaluate(SETTLE).catch(() => {});
  return Boolean(await page.evaluate(`(${FOCUS_INSIDE})(${JSON.stringify([target.members ?? [], target.container ?? null])})`));
}

/** How many presses of each key a test makes before deciding focus cannot leave. */
export function escapeAttempts(target: TrapTarget): number {
  return Math.max(6, (target.members?.length ?? 4) * 2 + 4);
}

/**
 * Load the page, press `keys`, and report whether focus is then held: it sits inside the trap and
 * neither Tab nor Shift+Tab (nor Escape, for dialogs) moves it out.
 */
export async function reproducesTrap(openPage: () => Promise<Page>, keys: string[], target: TrapTarget): Promise<boolean> {
  const page = await openPage();
  try {
    for (const key of keys) {
      await page.keyboard.press(key);
      await page.waitForTimeout(30);
    }
    if (!(await focusInside(page, target))) return false;
    const attempts = escapeAttempts(target);
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let press = 0; press < attempts; press++) {
        await page.keyboard.press(key);
        await page.waitForTimeout(20);
        if (!(await focusInside(page, target))) return false;
      }
    }
    if (target.checkEscape) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(40);
      if (!(await focusInside(page, target))) return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * Minimise and verify a trap's key sequence. `openPage` must return a freshly loaded page in a new
 * browser context each time, so no state carries over between attempts.
 */
export async function proveTrap(
  openPage: () => Promise<Page>,
  keys: string[],
  target: TrapTarget,
  options: { budget?: number; verifyAttempts?: number } = {},
): Promise<TrapProof> {
  const verifyAttempts = options.verifyAttempts ?? 3;
  const check = (candidate: string[]) => reproducesTrap(openPage, candidate, target);
  const originalHolds = await check(keys);
  let minimalKeys = keys;
  let oracleCalls = 1;
  let budgetExhausted = false;
  if (originalHolds) {
    const reduced = await ddmin(keys, check, options.budget ?? 32);
    minimalKeys = reduced.result;
    oracleCalls += reduced.calls;
    budgetExhausted = reduced.budgetExhausted;
  }
  let reproduced = 0;
  if (originalHolds) {
    for (let attempt = 0; attempt < verifyAttempts; attempt++) {
      if (await check(minimalKeys)) reproduced++;
    }
  }
  return {
    originalKeys: keys,
    minimalKeys,
    oracleCalls,
    budgetExhausted,
    verification: { attempts: originalHolds ? verifyAttempts : 0, reproduced },
    method: 'ddmin',
  };
}
