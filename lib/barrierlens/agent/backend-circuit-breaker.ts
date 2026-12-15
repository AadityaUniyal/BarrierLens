/**
 * BarrierLens Backend Circuit Breaker
 * 
 * Prevents cascading latency bottlenecks and route timeouts when the Python ML backend (:8000)
 * is offline or slow. Caches availability status with a short TTL and fails fast (0ms) to in-process
 * or AWS Bedrock heuristics rather than waiting 3-7 seconds on dead-socket timeouts per step.
 */

export class BackendCircuitBreaker {
  private static instance: BackendCircuitBreaker;
  private backendUrl: string;
  private isOnline: boolean = false;
  private lastChecked: number = 0;
  private ttlMs: number = 20_000; // 20s health cache TTL
  private isProbing: boolean = false;
  private urlStates = new Map<string, { isOnline: boolean; lastChecked: number; isProbing: boolean }>();

  private constructor() {
    this.backendUrl = (process.env.PYTHON_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  }

  static getInstance(): BackendCircuitBreaker {
    if (!BackendCircuitBreaker.instance) {
      BackendCircuitBreaker.instance = new BackendCircuitBreaker();
    }
    return BackendCircuitBreaker.instance;
  }

  private resolveBaseUrl(baseUrl?: string): string {
    const candidate = baseUrl || process.env.PYTHON_BACKEND_URL || this.backendUrl;
    return candidate.replace(/\/+$/, '');
  }

  private getState(baseUrl?: string) {
    const resolved = this.resolveBaseUrl(baseUrl);
    let state = this.urlStates.get(resolved);
    if (!state) {
      if (this.urlStates.size >= 64) {
        const oldestKey = this.urlStates.keys().next().value;
        if (oldestKey !== undefined) {
          this.urlStates.delete(oldestKey);
        }
      }
      state = { isOnline: false, lastChecked: 0, isProbing: false };
      this.urlStates.set(resolved, state);
    }
    return { resolved, state };
  }

  getUrl(): string {
    return this.resolveBaseUrl();
  }

  getAuthHeaders(): Record<string, string> {
    const secret = process.env.WORKER_SECRET?.trim();
    return {
      'Content-Type': 'application/json',
      ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
    };
  }

  /**
   * Fast non-blocking check whether Python backend is reachable.
   * If cache is fresh, returns immediately (0ms).
   */
  async checkAvailability(baseUrl?: string): Promise<boolean> {
    const { resolved, state } = this.getState(baseUrl);
    const isDefault = resolved === this.resolveBaseUrl();
    const now = Date.now();

    if (now - state.lastChecked < this.ttlMs) {
      return state.isOnline;
    }

    if (state.isProbing || (isDefault && this.isProbing)) {
      return state.isOnline;
    }

    state.isProbing = true;
    if (isDefault) this.isProbing = true;
    try {
      const res = await fetch(`${resolved}/health`, {
        signal: AbortSignal.timeout(300), // Fast 300ms probe
      });
      state.isOnline = res.ok;
    } catch {
      state.isOnline = false;
    } finally {
      const checkedAt = Date.now();
      state.lastChecked = checkedAt;
      state.isProbing = false;
      if (isDefault) {
        this.isOnline = state.isOnline;
        this.lastChecked = checkedAt;
        this.isProbing = false;
      }
    }

    return state.isOnline;
  }

  /**
   * Synchronous check of the last known state.
   */
  isKnownOnline(baseUrl?: string): boolean {
    const { state } = this.getState(baseUrl);
    const now = Date.now();
    return state.isOnline && (now - state.lastChecked < this.ttlMs);
  }

  markOffline(baseUrl?: string): void {
    const { resolved, state } = this.getState(baseUrl);
    const now = Date.now();
    state.isOnline = false;
    state.lastChecked = now;
    if (resolved === this.resolveBaseUrl()) {
      this.isOnline = false;
      this.lastChecked = now;
    }
  }

  markOnline(baseUrl?: string): void {
    const { resolved, state } = this.getState(baseUrl);
    const now = Date.now();
    state.isOnline = true;
    state.lastChecked = now;
    if (resolved === this.resolveBaseUrl()) {
      this.isOnline = true;
      this.lastChecked = now;
    }
  }

  /**
   * Safely calls Python backend if online, otherwise instantly executes fallback.
   */
  async callWithFallback<T>(
    endpoint: string,
    init: RequestInit,
    fallback: () => T | Promise<T>,
    timeoutMs: number = 3000
  ): Promise<T> {
    let baseUrl = this.getUrl();
    if (endpoint.startsWith('http')) {
      try {
        baseUrl = new URL(endpoint).origin;
      } catch {
        return fallback();
      }
    }

    const available = await this.checkAvailability(baseUrl);
    if (!available) {
      return fallback();
    }

    try {
      const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;
      const headers = new Headers(this.getAuthHeaders());
      if (init.headers) {
        new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      }

      const res = await fetch(url, {
        ...init,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        return fallback();
      }

      this.markOnline(baseUrl);
      return (await res.json()) as T;
    } catch {
      this.markOffline(baseUrl);
      return fallback();
    }
  }
}

export const backendBreaker = BackendCircuitBreaker.getInstance();
