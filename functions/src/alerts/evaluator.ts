import type { MarketDataProvider } from '../providers/types';
import type { ActionDispatcher } from './dispatcher';
import type { AlertAnchor, AuditLogEntry, ServerAlertRule } from './types';

export interface AlertStore {
  listActiveRules(): Promise<ServerAlertRule[]>;
  getLastPrice(symbol: string): Promise<number | null>;
  setLastPrice(symbol: string, price: number): Promise<void>;
  saveRule(rule: ServerAlertRule): Promise<void>;
}

export interface ServerEvalResult {
  triggered: boolean;
  reason: string;
  triggerPrice?: number;
  idempotencyKey?: string;
  nextRule?: ServerAlertRule;
}

function interpolateDrawing(
  anchors: readonly [AlertAnchor, AlertAnchor],
  nowSec: number,
  extendRight: boolean,
): number | null {
  const [rawA, rawB] = anchors;
  const [a, b] = rawA.time <= rawB.time ? [rawA, rawB] : [rawB, rawA];
  if (nowSec < a.time) return null;
  if (!extendRight && nowSec > b.time) return null;
  const dt = b.time - a.time;
  if (dt === 0) return a.price === b.price ? a.price : null;
  return a.price + ((b.price - a.price) / dt) * (nowSec - a.time);
}

export function evaluateServerRule(
  rule: ServerAlertRule,
  prevPrice: number | null,
  currPrice: number,
  nowSec: number,
): ServerEvalResult {
  if (!rule.active) return { triggered: false, reason: 'inactive' };
  if (!Number.isFinite(currPrice) || !Number.isFinite(nowSec)) {
    return { triggered: false, reason: 'invalid_input' };
  }
  if (rule.expiresAt != null && nowSec >= rule.expiresAt) {
    return { triggered: false, reason: 'expired' };
  }
  if (rule.frequency === 'once' && rule.triggerCount > 0) {
    return { triggered: false, reason: 'already_fired_once' };
  }
  if (
    rule.frequency === 'every_time' &&
    rule.lastTriggeredAt !== null &&
    nowSec - rule.lastTriggeredAt < rule.cooldownSec
  ) {
    return { triggered: false, reason: 'cooldown_active' };
  }

  const crossedUp = (target: number) =>
    prevPrice !== null && Number.isFinite(prevPrice) && prevPrice < target && currPrice >= target;
  const crossedDown = (target: number) =>
    prevPrice !== null && Number.isFinite(prevPrice) && prevPrice > target && currPrice <= target;

  let matched = false;
  const cond = rule.condition;
  switch (cond.kind) {
    case 'price_above':
      matched = currPrice > cond.price;
      break;
    case 'price_below':
      matched = currPrice < cond.price;
      break;
    case 'price_crossing_up':
      matched = crossedUp(cond.price);
      break;
    case 'price_crossing_down':
      matched = crossedDown(cond.price);
      break;
    case 'price_crossing':
      matched = crossedUp(cond.price) || crossedDown(cond.price);
      break;
    case 'drawing_touch': {
      const linePrice = interpolateDrawing(cond.anchors, nowSec, cond.extendRight);
      if (linePrice === null) return { triggered: false, reason: 'outside_drawing_range' };
      const tol = Math.abs(linePrice) * (cond.tolerancePct / 100);
      matched =
        crossedUp(linePrice) ||
        crossedDown(linePrice) ||
        Math.abs(currPrice - linePrice) <= tol;
      break;
    }
  }

  if (!matched) return { triggered: false, reason: 'condition_not_met' };

  const nextCount = rule.triggerCount + 1;
  const idempotencyKey = `alert:${rule.id}:${nextCount}:${Math.floor(nowSec)}`;
  const nextRule: ServerAlertRule = {
    ...rule,
    lastTriggeredAt: nowSec,
    triggerCount: nextCount,
    active: rule.frequency === 'once' ? false : rule.active,
  };
  return {
    triggered: true,
    reason: cond.kind,
    triggerPrice: currPrice,
    idempotencyKey,
    nextRule,
  };
}

export interface BatchEvaluatorDeps {
  store: AlertStore;
  provider: MarketDataProvider;
  dispatcher: ActionDispatcher;
  nowSec?: number;
}

export interface BatchEvaluationSummary {
  symbolsChecked: number;
  quotesFetched: number;
  rulesEvaluated: number;
  rulesTriggered: number;
  errors: string[];
  auditEntries: AuditLogEntry[];
}

/**
 * Scheduled batch evaluator: groups active alerts by symbol, fetches one quote per symbol,
 * evaluates rules, persists state changes, and dispatches actions with idempotency.
 */
export async function runScheduledAlertBatch(
  deps: BatchEvaluatorDeps,
): Promise<BatchEvaluationSummary> {
  const nowSec = deps.nowSec ?? Math.floor(Date.now() / 1000);
  const activeRules = await deps.store.listActiveRules();

  const bySymbol = new Map<string, ServerAlertRule[]>();
  for (const rule of activeRules) {
    if (!rule.active) continue;
    const list = bySymbol.get(rule.symbol);
    if (list) list.push(rule);
    else bySymbol.set(rule.symbol, [rule]);
  }

  let quotesFetched = 0;
  let rulesEvaluated = 0;
  let rulesTriggered = 0;
  const errors: string[] = [];
  const auditEntries: AuditLogEntry[] = [];

  for (const [symbol, rules] of bySymbol.entries()) {
    let currPrice: number;
    try {
      const quote = await deps.provider.getQuote(symbol);
      currPrice = quote.price;
      quotesFetched++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`quote_failed:${symbol}:${msg}`);
      continue;
    }

    const prevPrice = await deps.store.getLastPrice(symbol);

    for (const rule of rules) {
      rulesEvaluated++;
      const res = evaluateServerRule(rule, prevPrice, currPrice, nowSec);
      if (!res.triggered || !res.nextRule || !res.idempotencyKey) continue;

      rulesTriggered++;
      await deps.store.saveRule(res.nextRule);
      const entries = await deps.dispatcher.dispatch({
        rule: res.nextRule,
        triggerPrice: currPrice,
        idempotencyKey: res.idempotencyKey,
        nowSec,
      });
      auditEntries.push(...entries);
    }

    await deps.store.setLastPrice(symbol, currPrice);
  }

  return {
    symbolsChecked: bySymbol.size,
    quotesFetched,
    rulesEvaluated,
    rulesTriggered,
    errors,
    auditEntries,
  };
}
