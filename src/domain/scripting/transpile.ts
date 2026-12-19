import { transform } from 'sucrase';

export const MAX_SCRIPT_BYTES = 200_000;

export type TranspileResult =
  | { readonly ok: true; readonly js: string }
  | {
      readonly ok: false;
      readonly error: string;
      readonly line?: number;
      readonly column?: number;
    };

interface SucraseErrorShape {
  message?: unknown;
  loc?: {
    line?: unknown;
    column?: unknown;
  };
}

function extractLocation(err: unknown): { line?: number; column?: number } {
  if (typeof err === 'object' && err !== null) {
    const shaped = err as SucraseErrorShape;
    const loc = shaped.loc;
    if (loc && typeof loc.line === 'number') {
      return {
        line: loc.line,
        column: typeof loc.column === 'number' ? loc.column : undefined,
      };
    }
    if (typeof shaped.message === 'string') {
      const match = /\((\d+):(\d+)\)/.exec(shaped.message);
      if (match) {
        return {
          line: Number(match[1]),
          column: Number(match[2]),
        };
      }
    }
  }
  return {};
}

/**
 * Transpile user TypeScript to plain JavaScript using Sucrase.
 * Runs synchronously and has no DOM/React dependencies.
 */
export function transpileScript(code: string): TranspileResult {
  if (code.length > MAX_SCRIPT_BYTES) {
    return {
      ok: false,
      error: `Script exceeds maximum size of ${MAX_SCRIPT_BYTES} characters.`,
    };
  }

  // Disallow static ES module imports so scripts only use the injected API.
  const importMatch = /^\s*import\s+/m.exec(code);
  if (importMatch) {
    const before = code.slice(0, importMatch.index);
    const line = before.split('\n').length;
    return {
      ok: false,
      error: 'Import statements are not allowed. Use the built-in ctx, ta, input, plot, plotShape, alert, and log globals.',
      line,
      column: 0,
    };
  }

  try {
    const result = transform(code, {
      transforms: ['typescript'],
      disableESTransforms: true,
    });
    return { ok: true, js: result.code };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const { line, column } = extractLocation(err);
    return { ok: false, error: message, line, column };
  }
}
