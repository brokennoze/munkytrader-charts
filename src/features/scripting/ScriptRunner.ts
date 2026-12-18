import {
  transpileScript,
  type ScriptCandle,
  type ScriptInputValues,
  type ScriptRunResult,
} from '../../domain/scripting';
import { executeTranspiledScript } from './executeScript';
import type { WorkerResultMessage, WorkerRunMessage } from './scriptWorker';

export interface RunScriptParams {
  readonly code: string;
  readonly bars: readonly ScriptCandle[];
  readonly symbol: string;
  readonly timeframe: string;
  readonly inputOverrides?: ScriptInputValues;
}

export interface ScriptRunnerOptions {
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 1500;

function emptyErrorResult(
  phase: 'transpile' | 'runtime' | 'timeout',
  message: string,
  durationMs: number,
  line?: number,
  column?: number,
): ScriptRunResult {
  return {
    ok: false,
    plots: [],
    shapes: [],
    alerts: [],
    logs: [],
    inputs: [],
    durationMs,
    error: { phase, message, line, column },
  };
}

/**
 * Deterministic synchronous script runner for unit tests in Node/Vitest
 * where Web Workers are unavailable.
 */
export function runScriptSync(params: RunScriptParams): ScriptRunResult {
  const t0 = performance.now();
  const transpiled = transpileScript(params.code);
  if (!transpiled.ok) {
    return emptyErrorResult(
      'transpile',
      transpiled.error,
      Math.max(0, performance.now() - t0),
      transpiled.line,
      transpiled.column,
    );
  }
  return executeTranspiledScript({
    js: transpiled.js,
    bars: params.bars,
    symbol: params.symbol,
    timeframe: params.timeframe,
    inputOverrides: params.inputOverrides,
  });
}

interface PendingRun {
  readonly id: number;
  readonly resolve: (result: ScriptRunResult) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

/**
 * Manages a dedicated Web Worker for user scripts with:
 * - Hard execution timeout that terminates runaway loops (`while (true) {}`)
 * - Automatic cancellation of superseded in-flight runs
 */
export class ScriptRunner {
  private readonly timeoutMs: number;
  private worker: Worker | null = null;
  private pending: PendingRun | null = null;
  private nextId = 1;

  constructor(options?: ScriptRunnerOptions) {
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  run(params: RunScriptParams): Promise<ScriptRunResult> {
    const t0 = performance.now();
    const transpiled = transpileScript(params.code);
    if (!transpiled.ok) {
      return Promise.resolve(
        emptyErrorResult(
          'transpile',
          transpiled.error,
          Math.max(0, performance.now() - t0),
          transpiled.line,
          transpiled.column,
        ),
      );
    }

    // Cancel any superseded in-flight run and recycle the worker so a
    // busy/stuck previous script cannot delay the new run.
    if (this.pending) {
      this.cancelPending('Superseded by a newer script run.');
      this.terminateWorker();
    }

    const worker = this.ensureWorker();
    const id = this.nextId++;

    return new Promise<ScriptRunResult>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending?.id !== id) return;
        this.pending = null;
        this.terminateWorker();
        resolve(
          emptyErrorResult(
            'timeout',
            `Script timed out after ${this.timeoutMs} ms (possible infinite loop).`,
            this.timeoutMs,
          ),
        );
      }, this.timeoutMs);

      this.pending = { id, resolve, timer };

      const payload: WorkerRunMessage = {
        id,
        request: {
          js: transpiled.js,
          bars: params.bars,
          symbol: params.symbol,
          timeframe: params.timeframe,
          inputOverrides: params.inputOverrides,
        },
      };
      worker.postMessage(payload);
    });
  }

  dispose(): void {
    this.cancelPending('Script runner disposed.');
    this.terminateWorker();
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = new Worker(new URL('./scriptWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerResultMessage>) => {
      const data = event.data;
      if (!this.pending || data.id !== this.pending.id) return;
      const { resolve, timer } = this.pending;
      clearTimeout(timer);
      this.pending = null;
      resolve(data.result);
    });

    worker.addEventListener('error', (event: ErrorEvent) => {
      if (!this.pending) return;
      const { resolve, timer } = this.pending;
      clearTimeout(timer);
      this.pending = null;
      this.terminateWorker();
      resolve(
        emptyErrorResult('runtime', event.message || 'Worker execution failed.', 0),
      );
    });

    this.worker = worker;
    return worker;
  }

  private cancelPending(reason: string): void {
    if (!this.pending) return;
    const { resolve, timer } = this.pending;
    clearTimeout(timer);
    this.pending = null;
    resolve(emptyErrorResult('runtime', reason, 0));
  }

  private terminateWorker(): void {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = null;
  }
}
