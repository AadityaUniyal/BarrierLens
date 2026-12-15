/**
 * Detector benchmark: runs the real AuditorCore pipeline against the labelled pages in
 * benchmark/cases and scores each finding against the element marked data-bench="<id>".
 *
 *   npx tsx scripts/benchmark.ts [--repeats=3] [--policy=rules|configured] [--split=dev|holdout] [--case=substring] [--label=name]
 *
 * --policy=rules (default) makes no model calls, so results are reproducible.
 * --fail-under=0.8 exits non-zero if any labelled category's F1 falls below the threshold (CI gate).
 * --policy=configured uses whatever model keys are configured, as production does.
 */
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, '').split('=');
    return [key, value ?? 'true'];
  }),
);
const repeats = Math.max(1, Number(args.repeats ?? 3));
const policy = args.policy === 'configured' ? 'configured' : 'rules';
const caseFilter = args.case as string | undefined;
const split = args.split as string | undefined;
const maxSteps = Number(args.steps ?? 15);

process.env.ALLOW_PRIVATE_TARGETS = 'true';
if (policy === 'rules') process.env.BARRIERLENS_AGENT_POLICY = 'rules';

const root = path.resolve(process.cwd(), 'benchmark');

type Category = 'trap' | 'unreachable' | 'name' | 'silent';
type Manifest = {
  categories: Record<Category, string[]>;
  cases: { file: string; goal: string; split?: string; expected: { id: string; category: Category }[] }[];
};

type Located = { category: Category; kind: string; location: string; title: string };
type RunScore = { tp: string[]; fp: Located[]; fn: string[]; unscored: number; steps: number; error?: string };

const SELECTOR_KEYS = /selector|component|node(id)?s?$|cycle|entry|target/i;

/** Collect strings from a finding that name elements: evidence selectors, trap components, gap targets. */
function candidateSelectors(value: unknown, key = '', out: string[] = [], depth = 0): string[] {
  if (depth > 6 || value == null) return out;
  if (typeof value === 'string') {
    if (SELECTOR_KEYS.test(key) && value.length < 400 && value !== 'body' && value !== 'unknown') out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) candidateSelectors(item, key, out, depth + 1);
  } else if (typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      candidateSelectors(child, childKey, out, depth + 1);
    }
  }
  return out;
}

async function serve(): Promise<{ origin: string; close: () => void }> {
  const server = http.createServer(async (req, res) => {
    const name = path.basename(new URL(req.url ?? '/', 'http://x').pathname);
    try {
      const body = await readFile(path.join(root, 'cases', name));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/html' }).end('<!doctype html><title>Not found</title><p>Not found</p>');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  return { origin: `http://127.0.0.1:${port}`, close: () => server.close() };
}

const LOCATE_SOURCE = `function (list) {
  function resolve(selector) { try { return document.querySelector(selector); } catch (e) { return null; } }
  return list.map(function (selector) {
    // Dynamic nodes do not exist on a fresh load; walk up the "a > b > c" path to a static ancestor.
    var parts = selector.split(/\\s*>\\s*/);
    for (var length = parts.length; length > 0; length--) {
      var path = parts.slice(0, length).join(' > ');
      var element = resolve(path);
      if (element) {
        var marked = element.closest('[data-bench]');
        if (!marked && element.querySelectorAll('[data-bench]').length === 1) marked = element.querySelector('[data-bench]');
        return marked ? marked.getAttribute('data-bench') : 'element:' + path;
      }
    }
    return null;
  });
}`;

/** Resolve selectors in a fresh copy of the page to the data-bench id they fall inside. */
async function locate(browser: Browser, url: string, selectors: string[]): Promise<(string | null)[]> {
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    // A string, not a function: the TS loader's helpers (__name) do not exist inside the page.
    return (await page.evaluate(`(${LOCATE_SOURCE})(${JSON.stringify(selectors)})`)) as (string | null)[];
  } finally {
    await page.close();
  }
}

async function main() {
  const manifest: Manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
  const kindToCategory = new Map<string, Category>();
  for (const [category, kinds] of Object.entries(manifest.categories) as [Category, string[]][]) {
    for (const kind of kinds) kindToCategory.set(kind, category);
  }

  const { AuditorCore } = await import('../lib/barrierlens/agent/auditor-core');
  const { origin, close } = await serve();
  const browser = await chromium.launch();
  const cases = manifest.cases.filter((c) => (!caseFilter || c.file.includes(caseFilter)) && (!split || (c.split ?? 'dev') === split));
  const results: { file: string; runs: RunScore[] }[] = [];
  const started = Date.now();

  for (const testCase of cases) {
    const url = `${origin}/${testCase.file}`;
    const runs: RunScore[] = [];
    for (let attempt = 0; attempt < repeats; attempt++) {
      try {
        const run = await new AuditorCore().runAudit(url, testCase.goal, 'keyboard', maxSteps, undefined, { persist: false });
        const scored = run.findings.filter((f) => kindToCategory.has(f.kind));
        const selectorsPerFinding = scored.map((f) => [...new Set(candidateSelectors({ selector: f.selector, evidence: f.evidence, certificate: f.certificate, gap: f.gapCertificate }))]);
        const flat = selectorsPerFinding.flat();
        const resolved = flat.length ? await locate(browser, url, flat) : [];
        const lookup = new Map(flat.map((selector, index) => [selector, resolved[index]]));

        const matched = new Set<string>();
        const falsePositives = new Map<string, Located>();
        scored.forEach((finding, index) => {
          const category = kindToCategory.get(finding.kind)!;
          const locations = selectorsPerFinding[index].map((s) => lookup.get(s)).filter((l): l is string => Boolean(l));
          const hit = testCase.expected.find((e) => e.category === category && locations.includes(e.id));
          if (hit) {
            matched.add(hit.id);
            return;
          }
          const location = locations.find((l) => !l.startsWith('element:')) ?? locations[0] ?? 'unlocated';
          falsePositives.set(`${category}|${location}`, { category, kind: finding.kind, location, title: finding.title ?? '' });
        });
        runs.push({
          tp: [...matched].sort(),
          fp: [...falsePositives.values()],
          fn: testCase.expected.filter((e) => !matched.has(e.id)).map((e) => e.id),
          unscored: run.findings.length - scored.length,
          steps: run.steps.length,
        });
      } catch (error) {
        runs.push({ tp: [], fp: [], fn: testCase.expected.map((e) => e.id), unscored: 0, steps: 0, error: error instanceof Error ? error.message : String(error) });
      }
    }
    results.push({ file: testCase.file, runs });
    const last = runs.at(-1)!;
    console.log(
      `${testCase.file.padEnd(36)} tp=${last.tp.join(',') || '-'} fn=${last.fn.join(',') || '-'} fp=${last.fp.map((f) => `${f.category}@${f.location}`).join(',') || '-'}${last.error ? ` ERROR ${last.error}` : ''}`,
    );
  }

  await browser.close();
  close();

  // Aggregate per category over every run.
  const categories = Object.keys(manifest.categories) as Category[];
  const totals = Object.fromEntries(categories.map((c) => [c, { tp: 0, fp: 0, fn: 0 }])) as Record<Category, { tp: number; fp: number; fn: number }>;
  for (const { file, runs } of results) {
    const expected = manifest.cases.find((c) => c.file === file)!.expected;
    for (const run of runs) {
      for (const id of run.tp) totals[expected.find((e) => e.id === id)!.category].tp++;
      for (const id of run.fn) totals[expected.find((e) => e.id === id)!.category].fn++;
      for (const fp of run.fp) totals[fp.category].fp++;
    }
  }
  const ratio = (a: number, b: number) => (b === 0 ? null : Number((a / b).toFixed(3)));
  const metrics = Object.fromEntries(
    categories.map((c) => {
      const { tp, fp, fn } = totals[c];
      const precision = ratio(tp, tp + fp);
      const recall = ratio(tp, tp + fn);
      const f1 = precision != null && recall != null && precision + recall > 0 ? Number(((2 * precision * recall) / (precision + recall)).toFixed(3)) : null;
      return [c, { tp, fp, fn, precision, recall, f1 }];
    }),
  );
  const outcome = (run: RunScore) => JSON.stringify([run.tp, run.fp.map((f) => `${f.category}@${f.location}`).sort(), run.error ? 'error' : '']);
  const stableCases = results.filter(({ runs }) => runs.every((run) => outcome(run) === outcome(runs[0]))).length;
  const errors = results.flatMap(({ runs }) => runs.filter((r) => r.error)).length;

  const summary = {
    policy,
    split: split ?? 'all',
    repeats,
    maxSteps,
    cases: results.length,
    durationSeconds: Math.round((Date.now() - started) / 1000),
    stability: `${stableCases}/${results.length} cases gave identical scored results on every repeat`,
    errors,
    metrics,
    results,
  };

  console.log('\ncategory      tp  fp  fn  precision  recall  f1');
  for (const c of categories) {
    const m = metrics[c] as { tp: number; fp: number; fn: number; precision: number | null; recall: number | null; f1: number | null };
    const show = (v: number | null) => (v == null ? '  n/a' : v.toFixed(2).padStart(5));
    console.log(`${c.padEnd(12)} ${String(m.tp).padStart(3)} ${String(m.fp).padStart(3)} ${String(m.fn).padStart(3)}      ${show(m.precision)}   ${show(m.recall)}  ${show(m.f1)}`);
  }
  console.log(`\n${summary.stability}; ${errors} run errors; ${summary.durationSeconds}s`);

  await mkdir(path.join(root, 'results'), { recursive: true });
  const out = path.join(root, 'results', `${policy}${args.label ? `-${args.label}` : ''}.json`);
  await writeFile(out, JSON.stringify(summary, null, 2) + '\n');
  console.log(`Wrote ${path.relative(process.cwd(), out)}`);

  // CI gate: every category with labelled cases must keep its F1 at or above the threshold,
  // and no run may error.
  if (args['fail-under']) {
    const floor = Number(args['fail-under']);
    const failing = categories.filter((c) => {
      const f1 = (metrics[c] as { f1: number | null; tp: number; fn: number }).f1;
      const labelled = (metrics[c] as { tp: number; fn: number }).tp + (metrics[c] as { tp: number; fn: number }).fn > 0;
      return labelled && (f1 == null || f1 < floor);
    });
    if (failing.length || errors) {
      console.error(`Benchmark gate failed (F1 < ${floor}): ${failing.join(', ') || 'none'}; run errors: ${errors}`);
      process.exit(1);
    }
    console.log(`Benchmark gate passed: every category F1 >= ${floor}`);
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
