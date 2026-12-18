import type { ScriptRunResult } from '../../domain/scripting';
import { executeTranspiledScript, type ScriptExecutionRequest } from './executeScript';

export interface WorkerRunMessage {
  readonly id: number;
  readonly request: ScriptExecutionRequest;
}

export interface WorkerResultMessage {
  readonly id: number;
  readonly result: ScriptRunResult;
}

interface WorkerScopeLike {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<WorkerRunMessage>) => void,
  ) => void;
  postMessage: (message: WorkerResultMessage) => void;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

workerScope.addEventListener('message', (event: MessageEvent<WorkerRunMessage>) => {
  const { id, request } = event.data;
  const result = executeTranspiledScript(request);
  workerScope.postMessage({ id, result });
});
