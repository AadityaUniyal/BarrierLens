/**
 * BarrierLens Unified Dev Runner
 * Starts the Next.js app (:3000) and the Postgres audit worker together.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function loadEnvInto(targetEnv) {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;
    try {
      const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!targetEnv[key]) {
          targetEnv[key] = val;
        }
      }
    } catch {
      // Ignore unreadable env files; child processes will report config errors if needed
    }
  }
}

const childEnv = { ...process.env };
loadEnvInto(childEnv);

console.log('='.repeat(70));
console.log('Launching BarrierLens Full-Stack Development Environment');
console.log('   - Next.js Studio on        http://localhost:3000');
console.log('   - Dedicated Audit Worker   scripts/worker.mjs');
console.log('='.repeat(70) + '\n');

const children = [];

function pipeLogs(child, label, stdoutColor, stderrColor) {
  child.stdout?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) {
        console.log(`${stdoutColor}[${label}]\x1b[0m ${line.trim()}`);
      }
    }
  });

  child.stderr?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim() && !line.includes('DeprecationWarning')) {
        console.error(`${stderrColor}[${label}]\x1b[0m ${line.trim()}`);
      }
    }
  });
}

// 1. Spawn the Audit Worker (scripts/worker.mjs)
const worker = spawn(process.execPath, ['--import', 'tsx', 'scripts/worker.mjs'], {
  stdio: ['inherit', 'pipe', 'pipe'],
  env: { ...childEnv }
});
children.push(worker);
pipeLogs(worker, 'Worker', '\x1b[32m', '\x1b[33m');
worker.on('error', (err) => {
  console.error('\x1b[31m[Worker Error]\x1b[0m Failed to start audit worker:', err.message);
});

// 2. Spawn Next.js Dev Server
const frontend = spawn('npx', ['next', 'dev'], {
  stdio: ['inherit', 'pipe', 'pipe'],
  shell: true,
  env: { ...childEnv }
});
children.push(frontend);
pipeLogs(frontend, 'Next.js :3000', '\x1b[35m', '\x1b[31m');
frontend.on('error', (err) => {
  console.error('\x1b[31m[Frontend Error]\x1b[0m Failed to start Next.js dev server:', err.message);
});

// Graceful cleanup on Ctrl+C or kill
function cleanup() {
  console.log('\n\x1b[33m[Shutting down BarrierLens development servers...]\x1b[0m');
  for (const child of children) {
    try { child.kill(); } catch {}
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
