/**
 * BarrierLens E2E Test Suite - Server Fixture
 *
 * Manages Next.js server lifecycle: detection, spawning, health checking, and clean teardown.
 */

import { spawn, execSync, ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { BASE_URL, SERVER_HOST, SERVER_PORT, TIMEOUTS } from './config';

let serverProcess: ChildProcess | null = null;
let serverSpawnedByHarness = false;

/**
 * Checks if the target server is already accepting HTTP requests.
 */
export async function isServerRunning(url = BASE_URL, timeoutMs = 2000): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml,application/json' },
    });
    clearTimeout(timeout);
    return response.status > 0;
  } catch {
    return false;
  }
}

export interface EnsureServerOptions {
  timeoutMs?: number;
  dev?: boolean;
  port?: number;
  cwd?: string;
  silent?: boolean;
}

/**
 * Ensures the target Next.js server is running and ready.
 * If the server is not currently responding, spawns a new server instance and waits for port readiness.
 */
export async function ensureServerRunning(options: EnsureServerOptions = {}): Promise<{ spawned: boolean; url: string }> {
  const timeoutMs = options.timeoutMs ?? TIMEOUTS.serverStartup;
  const targetPort = options.port ?? SERVER_PORT;
  const targetHost = SERVER_HOST;
  const targetUrl = options.port ? `http://${targetHost}:${targetPort}` : BASE_URL;

  // 1. Check if server is already running
  const readyUrl = `${targetUrl.replace(/\/$/, '')}/login`;
  if (await isServerRunning(readyUrl, 2000)) {
    return { spawned: false, url: targetUrl };
  }

  const workspaceRoot = options.cwd ?? path.resolve(process.cwd());
  const hasDotNext = fs.existsSync(path.join(workspaceRoot, '.next'));
  const useDev = options.dev ?? !hasDotNext;

  const nextBin = path.join(workspaceRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
  const commandArgs = useDev
    ? [nextBin, 'dev', '-p', String(targetPort), '-H', targetHost]
    : [nextBin, 'start', '-p', String(targetPort), '-H', targetHost];

  serverProcess = spawn(process.execPath, commandArgs, {
    cwd: workspaceRoot,
    stdio: options.silent ? 'ignore' : 'pipe',
    shell: false,
    env: {
      ...process.env,
      PORT: String(targetPort),
      HOSTNAME: targetHost,
      NO_PROXY: process.env.NO_PROXY || '127.0.0.1,localhost',
      no_proxy: process.env.no_proxy || '127.0.0.1,localhost',
      BETTER_AUTH_URL: targetUrl,
      NEXT_PUBLIC_APP_URL: targetUrl,
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET || 'e2e-local-auth-secret-minimum-32-characters-long',
    },
  });

  serverSpawnedByHarness = true;

  if (serverProcess.stdout && !options.silent) {
    serverProcess.stdout.on('data', (chunk) => {
      const line = chunk.toString();
      if (process.env.DEBUG_SERVER) {
        process.stdout.write(`[Next.js Server] ${line}`);
      }
    });
  }

  if (serverProcess.stderr && !options.silent) {
    serverProcess.stderr.on('data', (chunk) => {
      const line = chunk.toString();
      if (process.env.DEBUG_SERVER) {
        process.stderr.write(`[Next.js Server:ERR] ${line}`);
      }
    });
  }

  serverProcess.on('exit', (code, signal) => {
    if (serverSpawnedByHarness && code !== null && code !== 0) {
      console.warn(`[ServerFixture] Next.js server process exited with code ${code} (signal: ${signal})`);
    }
    serverProcess = null;
  });

  // Wait for the server port/URL to become available via actual HTTP fetch on lightweight /login
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!serverProcess) {
      throw new Error(`Next.js server process exited before becoming ready at ${targetUrl}`);
    }
    if (await isServerRunning(readyUrl, 3000)) {
      return { spawned: true, url: targetUrl };
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  await stopServer();
  throw new Error(`Failed to start Next.js server at ${targetUrl} within ${timeoutMs}ms`);
}

/**
 * Cleanly shuts down any server instance spawned by this harness.
 * On Windows, invokes `taskkill /pid ... /T /F` to eliminate orphaned child trees.
 */
export async function stopServer(): Promise<void> {
  if (!serverProcess || !serverProcess.pid) {
    serverProcess = null;
    serverSpawnedByHarness = false;
    return;
  }

  const pid = serverProcess.pid;
  try {
    if (process.platform === 'win32') {
      try {
        execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
      } catch {
        // Process might have already exited
      }
    } else {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        serverProcess.kill('SIGKILL');
      }
    }
  } catch {
    // Ignore teardown errors
  } finally {
    serverProcess = null;
    serverSpawnedByHarness = false;
  }
}

/**
 * Access the spawned server child process if one exists.
 */
export function getServerProcess(): ChildProcess | null {
  return serverProcess;
}

// Cleanup hook on process exit to avoid dangling background servers
const cleanup = () => {
  if (serverSpawnedByHarness && serverProcess?.pid) {
    try {
      if (process.platform === 'win32') {
        execSync(`taskkill /pid ${serverProcess.pid} /T /F`, { stdio: 'ignore' });
      } else {
        serverProcess.kill('SIGKILL');
      }
    } catch {}
  }
};

process.on('exit', cleanup);
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});
process.on('SIGTERM', () => {
  cleanup();
  process.exit(143);
});
