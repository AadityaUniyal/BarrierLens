/**
 * BarrierLens Unified Dev Runner
 * Concurrently spawns the Next.js frontend (:3000), dedicated Postgres audit worker,
 * and (when WORKER_SECRET is configured) the Python FastAPI ML backend (:8000).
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
const hasWorkerSecret = Boolean(childEnv.WORKER_SECRET && childEnv.WORKER_SECRET.trim());

console.log('='.repeat(70));
console.log('Launching BarrierLens Full-Stack Development Environment');
console.log('   - Next.js Studio on        http://localhost:3000');
console.log('   - Dedicated Audit Worker   scripts/worker.mjs');
if (hasWorkerSecret) {
  console.log('   - Python FastAPI ML Engine http://127.0.0.1:8000');
} else {
  console.log('   - Python FastAPI ML Engine skipped (WORKER_SECRET not set)');
}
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

// 1. Spawn Python FastAPI Backend only when WORKER_SECRET is configured
if (hasWorkerSecret) {
  const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
  const backend = spawn(pythonCmd, ['backend/app.py'], {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
    env: { ...childEnv, PYTHONUNBUFFERED: '1' }
  });
  children.push(backend);
  pipeLogs(backend, 'Backend :8000', '\x1b[36m', '\x1b[33m');
  backend.on('error', (err) => {
    console.error('\x1b[31m[Backend Error]\x1b[0m Failed to start Python backend:', err.message);
  });
} else {
  console.warn(
    '\x1b[33m[Backend :8000]\x1b[0m WORKER_SECRET is not configured in environment or .env.local — ' +
      'skipping Python ML backend startup. Next.js and the audit worker will run with deterministic/circuit-breaker fallbacks.'
  );
}

// 2. Spawn Dedicated Audit Worker (scripts/worker.mjs)
const worker = spawn(process.execPath, ['--import', 'tsx', 'scripts/worker.mjs'], {
  stdio: ['inherit', 'pipe', 'pipe'],
  env: { ...childEnv }
});
children.push(worker);
pipeLogs(worker, 'Worker', '\x1b[32m', '\x1b[33m');
worker.on('error', (err) => {
  console.error('\x1b[31m[Worker Error]\x1b[0m Failed to start audit worker:', err.message);
});

// 3. Spawn Next.js Dev Server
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
