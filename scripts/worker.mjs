// Start with: node --import tsx scripts/worker.mjs
// Database access and browser execution live in this process, not the web server.
import { processNextJob } from '../lib/barrierlens/worker/job-runner.ts';
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
console.log('[Worker] Dedicated audit worker started');
while (!stopping) {
  try {
    const outcome = await processNextJob();
    if (outcome.status !== 'idle') console.log('[Worker]', JSON.stringify(outcome));
    if (outcome.status !== 'completed') await new Promise(resolve => setTimeout(resolve, 2500));
  } catch (error) {
    console.error('[Worker] Tick failed:', error instanceof Error ? error.message : 'Unknown failure');
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
console.log('[Worker] Stopped after current job');
