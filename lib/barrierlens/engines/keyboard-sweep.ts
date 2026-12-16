import type { CDPSession, Page } from 'playwright';
import { FocusGraphEngine } from './focus-graph';
import type { KendallTauMetric, TrapCertificate } from '../types';

/**
 * Deterministic keyboard sweep: the same page always gets the same key presses, so trap and
 * reachability results do not depend on which actions an agent or model happened to choose.
 *
 * 1. Tab through the page (arrow keys inside composite widgets, then Shift+Tab), recording every
 *    focus change, and run Tarjan's SCC analysis on the focus graph to find traps.
 * 2. Compare the elements that received focus with every visible control a pointer user can
 *    operate, including non-semantic elements with click listeners (found through CDP).
 */

export interface UnreachableControl {
  selector: string;
  tag: string;
  role: string;
  name: string;
  reason: 'negative_tabindex' | 'click_listener_without_focus' | 'not_in_tab_order';
}

export interface SweepResult {
  trap: TrapCertificate | null;
  unreachable: UnreachableControl[];
  reachedCount: number;
  candidateCount: number;
  keyPresses: number;
  focusOrder: string[];
  /**
   * Kendall tau between the observed Tab order and the visual reading order of the same controls.
   * Null when the sweep was partial: a truncated order says nothing about the page's order.
   */
  focusOrderTau: KendallTauMetric | null;
  /**
   * False when the walk ran out of key presses before settling (very long pages). Trap and
   * unreachable-control results are then withheld rather than inferred from a partial graph.
   */
  complete: boolean;
  /** Forward Tab presses used, and the most allowed. */
  forwardPresses: number;
  pressLimit: number;
}

export interface ContainmentProbe {
  contained: boolean;
  container: string;
  keysTried: string[];
  visited: string[];
  escapeResult: 'closed' | 'focus_left' | 'ignored';
  /** A control inside the container whose name says it dismisses it (Close, Cancel…). */
  dismissControl: string | null;
}

// Runs in the page. Kept as a string so TypeScript loader helpers never leak into the browser.
const INSTALL_TRACKER = `(() => {
  if (window.__blReached) return;
  window.__blReached = new WeakSet();
  document.addEventListener('focusin', (event) => { window.__blReached.add(event.target); }, true);
})()`;

const COLLECT_CANDIDATES = `(() => {
  const reached = window.__blReached || new WeakSet();
  const NATIVE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]';
  const WIDGET_ROLES = ['button','link','checkbox','radio','switch','tab','menuitem','menuitemcheckbox','menuitemradio','option','slider','textbox','combobox','treeitem','spinbutton','searchbox'];
  const COMPOSITE = '[role="tablist"],[role="menu"],[role="menubar"],[role="radiogroup"],[role="listbox"],[role="grid"],[role="tree"],[role="treegrid"],[role="toolbar"]';

  const visible = (el) => {
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    }
    return true;
  };
  const disabled = (el) => el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true';
  const cssPath = (el) => {
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    for (let node = el; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (node.id) { parts.unshift('#' + CSS.escape(node.id)); break; }
      let part = node.tagName.toLowerCase();
      const parent = node.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  };
  const nameOf = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('value') || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
  const wasReached = (el) => {
    if (reached.has(el)) return true;
    for (const child of el.querySelectorAll('*')) if (reached.has(child)) return true;
    return false;
  };

  const semantic = new Set(document.querySelectorAll(NATIVE));
  for (const el of document.querySelectorAll('[role]')) {
    if (WIDGET_ROLES.includes(el.getAttribute('role'))) semantic.add(el);
  }

  // Non-semantic elements that look operable: a pointer cursor its parent does not set, or an onclick attribute.
  const pointer = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (semantic.has(el) || el.closest(NATIVE)) continue;
    const ownPointer = getComputedStyle(el).cursor === 'pointer' && (!el.parentElement || getComputedStyle(el.parentElement).cursor !== 'pointer');
    if ((ownPointer || el.hasAttribute('onclick')) && visible(el) && !wasReached(el)) pointer.push(el);
    if (pointer.length >= 200) break;
  }
  window.__blPointerCandidates = pointer;

  const unreachable = [];
  for (const el of semantic) {
    if (!visible(el) || disabled(el) || wasReached(el)) continue;
    if (el.closest('label') && el.closest('label').control && reached.has(el.closest('label').control)) continue;
    // One radio per group is in the tab order by design.
    if (el.matches('input[type="radio"]') && el.name) {
      const scope = el.form || document;
      if (Array.from(scope.querySelectorAll('input[type="radio"]')).some((r) => r.name === el.name && reached.has(r))) continue;
    }
    // Roving tabindex: members of a composite widget are reached with arrow keys from the one stop.
    const composite = el.closest(COMPOSITE);
    if (composite && (reached.has(composite) || wasReached(composite))) continue;
    unreachable.push({
      selector: cssPath(el),
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute('role') || el.tagName.toLowerCase(),
      name: nameOf(el),
      reason: el.getAttribute('tabindex') === '-1' ? 'negative_tabindex' : 'not_in_tab_order',
    });
  }
  return {
    unreachable,
    pointer: pointer.map((el) => ({ selector: cssPath(el), tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || 'generic', name: nameOf(el) })),
    reachedCount: Array.from(document.querySelectorAll('*')).filter((el) => reached.has(el)).length,
    candidateCount: semantic.size,
  };
})()`;

/**
 * Terminal strongly connected components of the Tab/Shift+Tab focus graph that contain a cycle
 * (two or more nodes, or one node with a self-loop): once focus enters, these keys never leave.
 */
export function closedFocusCycles(edges: { fromId: string; toId: string; key: string }[]): string[][] {
  const adjacency = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.key !== 'Tab' && edge.key !== 'Shift+Tab') continue;
    if (!adjacency.has(edge.fromId)) adjacency.set(edge.fromId, new Set());
    if (!adjacency.has(edge.toId)) adjacency.set(edge.toId, new Set());
    adjacency.get(edge.fromId)!.add(edge.toId);
  }
  let counter = 0;
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];
  const connect = (node: string) => {
    index.set(node, counter);
    low.set(node, counter++);
    stack.push(node);
    onStack.add(node);
    for (const next of adjacency.get(node) ?? []) {
      if (!index.has(next)) {
        connect(next);
        low.set(node, Math.min(low.get(node)!, low.get(next)!));
      } else if (onStack.has(next)) {
        low.set(node, Math.min(low.get(node)!, index.get(next)!));
      }
    }
    if (low.get(node) === index.get(node)) {
      const component: string[] = [];
      let member: string;
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.push(member);
      } while (member !== node);
      components.push(component);
    }
  };
  for (const node of adjacency.keys()) if (!index.has(node)) connect(node);

  return components.filter((component) => {
    const members = new Set(component);
    const exits = component.some((node) => [...(adjacency.get(node) ?? [])].some((next) => !members.has(next)));
    const cycles = component.length > 1 || adjacency.get(component[0])?.has(component[0]);
    return !exits && cycles;
  });
}

const POINTER_EVENTS = new Set(['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']);

async function hasPointerListener(cdp: CDPSession, index: number): Promise<boolean> {
  const { result } = await cdp.send('Runtime.evaluate', { expression: `window.__blPointerCandidates[${index}]` });
  if (!result.objectId) return false;
  try {
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 0 });
    return listeners.some((listener) => POINTER_EVENTS.has(listener.type));
  } finally {
    await cdp.send('Runtime.releaseObject', { objectId: result.objectId }).catch(() => {});
  }
}

export async function runKeyboardSweep(page: Page): Promise<SweepResult> {
  await page.evaluate(INSTALL_TRACKER);
  const tabStops = await page.evaluate(
    `document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]').length`,
  );
  const graph = new FocusGraphEngine();
  const maxSteps = Math.min(200, Number(tabStops) * 2 + 10);
  const traversal = await graph.traversePage(page, { maxSteps, stepDelayMs: 30, exploreCompositeWidgets: true, probeShiftTab: true, detectLoss: false });
  // A walk that stopped at the press limit ends at an arbitrary frontier: the last few controls look like
  // a closed cycle and everything past them looks unreachable. Neither is evidence, so make no claim.
  const complete = !graph.lastTraversal.truncated;
  let trap = complete ? await graph.findKeyboardTrapsLive(page) : null;

  const collected = (await page.evaluate(COLLECT_CANDIDATES)) as {
    unreachable: UnreachableControl[];
    pointer: Omit<UnreachableControl, 'reason'>[];
    reachedCount: number;
    candidateCount: number;
  };

  const unreachable = [...collected.unreachable];
  if (collected.pointer.length) {
    const cdp = await page.context().newCDPSession(page);
    try {
      for (let index = 0; index < collected.pointer.length; index++) {
        if (await hasPointerListener(cdp, index).catch(() => false)) {
          unreachable.push({ ...collected.pointer[index], reason: 'click_listener_without_focus' });
        }
      }
    } finally {
      await cdp.detach().catch(() => {});
    }
  }

  // A closed cycle is a trap when controls exist that the walk never reached: focus could not get
  // out to them. (A cycle covering every control is just the page wrapping around.) This also covers
  // traps that hide every other node from the walk, such as a field that refocuses itself on blur.
  // Guarded so an ordinary page (where Tab + Shift+Tab also form one component) never qualifies:
  // the forward walk must have settled into a cycle without ever leaving the document.
  const { documentExits, endedInCycle } = graph.lastTraversal;
  if (!trap && unreachable.length && endedInCycle && documentExits === 0) {
    const cycle = closedFocusCycles(graph.getEdges())[0];
    if (cycle) trap = graph.generateTrapCertificate(cycle, 'sink_scc', false);
  }

  return {
    trap,
    // Controls behind a trap are a consequence of it, not separate barriers.
    unreachable: trap || !complete ? [] : unreachable,
    complete,
    forwardPresses: graph.lastTraversal.forwardPresses,
    pressLimit: maxSteps,
    reachedCount: collected.reachedCount,
    candidateCount: collected.candidateCount + collected.pointer.length,
    keyPresses: traversal.edges.length,
    focusOrder: graph.getFocusOrder().map((node) => node.id),
    focusOrderTau: complete ? graph.calculateKendallTau(graph.getFocusOrder().filter((node) => node.box.width > 0 && node.box.height > 0)) : null,
  };
}

const ACTIVE_IN = (container: string) => `(() => {
  const box = document.querySelector(${JSON.stringify(container)});
  const el = document.activeElement;
  if (!box) return { inside: false, open: false, id: el && el !== document.body ? (el.id ? '#' + el.id : el.tagName.toLowerCase()) : 'body' };
  const style = getComputedStyle(box);
  const open = !box.hidden && style.display !== 'none' && style.visibility !== 'hidden';
  return { inside: !!el && box.contains(el), open, id: el && el !== document.body ? (el.id ? '#' + el.id : el.tagName.toLowerCase() + ':' + (el.textContent || '').trim().slice(0, 20)) : 'body' };
})()`;

const DISMISS_PATTERN = /\b(close|cancel|dismiss|done|no thanks|not now|back)\b|^[×✕x]$/i;

/**
 * Probe whether focus can leave a container (an open modal) with standard keys:
 * Tab, Shift+Tab, then Escape. WCAG 2.1.2 is met if any of them leave it, or if the
 * container offers a reachable control that dismisses it.
 */
export async function probeContainment(page: Page, container: string, maxPresses = 30): Promise<ContainmentProbe> {
  const keysTried: string[] = [];
  const visited = new Set<string>();
  let dismissControl: string | null = null;

  const step = async (key: string) => {
    await page.keyboard.press(key);
    keysTried.push(key);
    await page.waitForTimeout(40);
    const state = (await page.evaluate(ACTIVE_IN(container))) as { inside: boolean; open: boolean; id: string };
    visited.add(state.id);
    const name = await page.evaluate(`(() => { const el = document.activeElement; return el ? (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '').trim() : ''; })()`);
    if (state.inside && DISMISS_PATTERN.test(String(name))) dismissControl = `${state.id}`;
    return state;
  };

  for (const key of ['Tab', 'Shift+Tab']) {
    const seen = new Set<string>();
    for (let i = 0; i < maxPresses; i++) {
      const state = await step(key);
      if (!state.open || !state.inside) {
        return { contained: false, container, keysTried, visited: [...visited], escapeResult: 'focus_left', dismissControl };
      }
      if (seen.has(state.id)) break; // cycled
      seen.add(state.id);
    }
  }

  const afterEscape = await step('Escape');
  const escapeResult: ContainmentProbe['escapeResult'] = !afterEscape.open ? 'closed' : afterEscape.inside ? 'ignored' : 'focus_left';
  return {
    contained: escapeResult === 'ignored' && !dismissControl,
    container,
    keysTried,
    visited: [...visited],
    escapeResult,
    dismissControl,
  };
}
