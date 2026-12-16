import type { BarrierFinding } from '../types';

/**
 * A Mermaid flowchart of a keyboard trap: the keys from page load into the trap, then the Tab and
 * Shift+Tab moves the sweep recorded between the trapped elements. GitHub renders Mermaid in job
 * summaries and pull request comments, so the diagram needs no image hosting.
 *
 * Labels come from the page (selectors), so they are reduced to a safe character set and quoted.
 */
export function focusPathMermaid(finding: BarrierFinding): string | null {
  if (finding.kind !== 'keyboard_trap' || !finding.certificate) return null;
  const cert = finding.certificate;
  const keys = cert.reproducingKeySequence ?? [];
  const members = cert.componentNodeIds ?? [];
  if (!members.length) return null;

  const ids = new Map<string, string>();
  const node = (selector: string) => {
    let id = ids.get(selector);
    if (!id) {
      id = `n${ids.size}`;
      ids.set(selector, id);
    }
    return id;
  };

  const transitions = cert.cycleTransitions?.length
    ? cert.cycleTransitions
    : // Dialog probes record the visit order, not edges: draw them as a Tab cycle.
      members.map((from, i) => ({ from, key: 'Tab', to: members[(i + 1) % members.length] }));

  const lines = ['flowchart LR', `  start(["Page load"]) -->|"${label(compressKeys(keys)) || 'no keys'}"| ${node(cert.entryNodeId || members[0])}`];
  const seen = new Set<string>();
  for (const t of transitions.slice(0, 12)) {
    const edge = `${node(t.from)}|${label(t.key)}|${node(t.to)}`;
    if (seen.has(edge)) continue;
    seen.add(edge);
    lines.push(`  ${node(t.from)} -->|"${label(t.key)}"| ${node(t.to)}`);
  }
  for (const [selector, id] of ids) lines.push(`  ${id}["${label(selector)}"]`);
  lines.push('  exit(["Rest of the page"])');
  lines.push(`  ${node(members[0])} -. "no key leaves" .-x exit`);
  lines.push('  classDef trap fill:#fde2e1,stroke:#b42318,color:#3b0d0c;');
  lines.push(`  class ${[...ids.values()].join(',')} trap;`);
  return lines.join('\n');
}

/** "Tab, Tab, Tab, Enter" -> "Tab ×3, Enter" so long sequences stay readable on an edge. */
export function compressKeys(keys: string[]): string {
  const out: string[] = [];
  for (let i = 0; i < keys.length; ) {
    let j = i;
    while (j < keys.length && keys[j] === keys[i]) j++;
    out.push(j - i > 1 ? `${keys[i]} ×${j - i}` : keys[i]);
    i = j;
  }
  return out.join(', ');
}

function label(text: string): string {
  return String(text)
    .replace(/[^\w#.\-:\[\]=() ×,+]/g, '')
    .slice(0, 60);
}
