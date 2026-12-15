import { AuditorCore } from '../lib/barrierlens/agent/auditor-core.ts';
import { resolvePublicTargetUrl } from '../lib/barrierlens/security/target-policy.ts';

console.log('====================================================');
console.log('   BARRIERLENS CI/CD REGRESSION CHECK GATE          ');
console.log('====================================================\n');

async function runCI() {
  if (!process.env.AUDIT_URL) throw new Error('Set AUDIT_URL to the site under test. For a trusted local fixture, also set ALLOW_PRIVATE_TARGETS=true outside production.');
  const targetUrl = await resolvePublicTargetUrl(process.env.AUDIT_URL, 'https://barrierlens.ai');
  const maxAllowedEffortRatio = process.env.MAX_EFFORT_RATIO ? Number(process.env.MAX_EFFORT_RATIO) : null;
  if (maxAllowedEffortRatio !== null && (!Number.isFinite(maxAllowedEffortRatio) || maxAllowedEffortRatio <= 0)) throw new Error('MAX_EFFORT_RATIO must be a positive number.');

  console.log(`Auditing target URL: ${targetUrl}`);
  if (maxAllowedEffortRatio !== null) console.log(`Threshold: Maximum allowed Effort Ratio = ${maxAllowedEffortRatio}x\n`);

  const auditor = new AuditorCore();
  const result = await auditor.runAudit(
    targetUrl,
    'Complete primary interactive flow',
    'keyboard',
    8,
    undefined,
    { persist: false }
  );

  console.log('----------------------------------------------------');
  console.log(`Audit Result:`);
  console.log(`  Effort Ratio: ${result.effortRatio === null ? 'Not measured' : `${result.effortRatio}x`}`);
  console.log(`  Barriers Detected: ${result.findings.length}`);
  console.log('----------------------------------------------------');

  if (maxAllowedEffortRatio !== null && (result.effortRatio === null || result.effortRatio > maxAllowedEffortRatio)) {
    console.error(`\nCI GATE FAILED: ${result.effortRatio === null ? 'Effort ratio was not measured' : `Effort ratio ${result.effortRatio}x exceeds ${maxAllowedEffortRatio}x`}.`);
    console.error(result.effortRatio === null ? 'No comparable baseline was measured for this journey.' : 'Measured effort exceeded the requested threshold.');
    process.exit(1);
  }

  if (!result.taskSuccess) {
    console.error('\nCI GATE FAILED: The agent did not reach the task goal.');
    process.exit(1);
  }
  console.log('\nCI GATE PASSED: Agent marked the task reached; review findings and evidence.');
  process.exit(0);
}

runCI().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
