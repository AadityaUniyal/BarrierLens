/**
 * Checks that exported regression tests mean what they say. For every barrier page in the corpus
 * that has a fixed copy in benchmark/fixed:
 *   1. audit the barrier page and export its findings as a Playwright spec;
 *   2. run the spec against the barrier page: every exported test must FAIL;
 *   3. run the same spec against the fixed page: every exported test must PASS.
 *
 *   npx tsx scripts/verify-exported-tests.ts
 */
import http from 'node:http';
import { readFile, readdir, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { AuditorCore } from '../lib/barrierlens/agent/auditor-core';
import { regressionSpec } from '../lib/barrierlens/replay/regression-tests';

process.env.ALLOW_PRIVATE_TARGETS = 'true';
const PORT = 8798;
const root = path.resolve('benchmark');
const work = path.resolve('scratch', 'exported-tests');

const server = http.createServer(async (req, res) => {
  const [, folder, file] = (req.url || '').split('/');
  if (!['cases', 'fixed'].includes(folder)) { res.writeHead(404); res.end(); return; }
  try {
    const body = await readFile(path.join(root, folder, path.basename(file || '')));
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});

type Outcome = { file: string; title: string; status: string };

// Asynchronous on purpose: the page server lives in this process and must keep answering.
async function runSpecs(dir: string): Promise<Outcome[]> {
  const stdout = await new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, [path.resolve('node_modules/@playwright/test/cli.js'), 'test', '--config', path.join(dir, 'playwright.config.mjs'), '--reporter=json'], { cwd: dir });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', () => resolve(out));
  });
  const result = { stdout };
  const report = JSON.parse(result.stdout);
  const outcomes: Outcome[] = [];
  const walk = (suite: any, file: string) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests) outcomes.push({ file, title: spec.title, status: t.results.at(-1)?.status ?? 'unknown' });
    for (const child of suite.suites ?? []) walk(child, file);
  };
  for (const suite of report.suites ?? []) walk(suite, suite.file);
  return outcomes;
}

async function main() {
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  await rm(work, { recursive: true, force: true });
  for (const variant of ['barrier', 'fixed']) {
    await mkdir(path.join(work, variant), { recursive: true });
    await writeFile(path.join(work, variant, 'playwright.config.mjs'), `export default { testDir: '.', timeout: 30000, workers: 2, use: { headless: true } };\n`);
  }
  const fixedPages = (await readdir(path.join(root, 'fixed'))).filter((f) => f.endsWith('.html'));
  let exported = 0;
  for (const file of fixedPages) {
    const barrierUrl = `http://127.0.0.1:${PORT}/cases/${file}`;
    const run = await new AuditorCore().runAudit(barrierUrl, '', 'keyboard', 6, undefined, { persist: false });
    const { spec, exported: count } = regressionSpec(run);
    exported += count;
    const name = file.replace(/\.html$/, '');
    await writeFile(path.join(work, 'barrier', `${name}.spec.ts`), spec);
    await writeFile(path.join(work, 'fixed', `${name}.spec.ts`), spec.replace(JSON.stringify(barrierUrl), JSON.stringify(barrierUrl.replace('/cases/', '/fixed/'))));
    console.log(`${file}: exported ${count} test(s)`);
  }
  const barrier = await runSpecs(path.join(work, 'barrier'));
  const fixed = await runSpecs(path.join(work, 'fixed'));
  server.close();

  const failedOnBarrier = barrier.filter((o) => o.status === 'failed').length;
  const passedOnFixed = fixed.filter((o) => o.status === 'passed').length;
  for (const o of barrier) if (o.status !== 'failed') console.log(`UNEXPECTED on barrier page: ${o.file} "${o.title}" ${o.status}`);
  for (const o of fixed) if (o.status !== 'passed') console.log(`UNEXPECTED on fixed page: ${o.file} "${o.title}" ${o.status}`);
  console.log(`\n${fixedPages.length} pages, ${exported} exported tests`);
  console.log(`barrier pages: ${failedOnBarrier}/${barrier.length} tests failed (expected all)`);
  console.log(`fixed pages:   ${passedOnFixed}/${fixed.length} tests passed (expected all)`);
  const ok = exported > 0 && barrier.length === exported && fixed.length === exported && failedOnBarrier === exported && passedOnFixed === exported;
  console.log(ok ? 'PASS exported tests fail before the fix and pass after it' : 'FAIL');
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error(error); server.close(); process.exit(1); });
