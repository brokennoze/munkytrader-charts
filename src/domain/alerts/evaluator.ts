import type { AlertAnchor, AlertEvaluationResult, AlertRule } from './types';

/**
 * Linearly interpolate (or extrapolate to the right) the price of a 2-anchor drawing
 * at unix timestamp `nowSec`. Returns `null` if `nowSec` is before the line starts
 * or past the right anchor when `extendRight` is false.
 */
export function interpolateDrawingPrice(
  anchors: readonly [AlertAnchor, AlertAnchor],
  nowSec: number,
  extendRight = true,
): number | null {
  if (!Number.isFinite(nowSec)) return null;
  const [rawA, rawB] = anchors;
  const [a, b] = rawA.time <= rawB.time ? [rawA, rawB] : [rawB, rawA];

  if (nowSec < a.time) return null;
  if (!extendRight && nowSec > b.time) return null;

  const dt = b.time - a.time;
  if (dt === 0) {
    return a.price === b.price ? a.price : null;
  }

  const slope = (b.price - a.price) / dt;
  return a.price + slope * (nowSec - a.time);
}

/** Deterministic idempotency key for a single alert firing. */
export function buildAlertIdempotencyKey(
  ruleId: string,
  triggerNumber: number,
  nowSec: number,
): string {
  return `alert:${ruleId}:${triggerNumber}:${Math.floor(nowSec)}`;
}

function crossedUp(prevPrice: number | null, currPrice: number, target: number): boolean {
  return prevPrice !== null && Number.isFinite(prevPrice) && prevPrice < target && currPrice >= target;
}

function crossedDown(prevPrice: number | null, currPrice: number, target: number): boolean {
  return prevPrice !== null && Number.isFinite(prevPrice) && prevPrice > target && currPrice <= target;
}

/**
 * Pure, side-effect-free evaluation of a single alert rule against a price tick/quote.
 * Returns `nextRule` with updated state when triggered.
 */
export function evaluateAlertRule(
  rule: AlertRule,
  prevPrice: number | null,
  currPrice: number,
  nowSec: number,
): AlertEvaluationResult {
  if (!rule.active) {
    return { triggered: false, reason: 'inactive' };
  }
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

  let matched = false;
  let targetPrice: number | undefined;
  const cond = rule.condition;

  switch (cond.kind) {
    case 'price_above':
      targetPrice = cond.price;
      matched = currPrice > cond.price;
      break;
    case 'price_below':
      targetPrice = cond.price;
      matched = currPrice < cond.price;
      break;
    case 'price_crossing_up':
      targetPrice = cond.price;
      matched = crossedUp(prevPrice, currPrice, cond.price);
      break;
    case 'price_crossing_down':
      targetPrice = cond.price;
      matched = crossedDown(prevPrice, currPrice, cond.price);
      break;
    case 'price_crossing':
      targetPrice = cond.price;
      matched =
        crossedUp(prevPrice, currPrice, cond.price) ||
        crossedDown(prevPrice, currPrice, cond.price);
      break;
    case 'drawing_touch': {
      const linePrice = interpolateDrawingPrice(cond.anchors, nowSec, cond.extendRight);
      if (linePrice === null) {
        return { triggered: false, reason: 'outside_drawing_range' };
      }
      targetPrice = linePrice;
      const crossed =
        crossedUp(prevPrice, currPrice, linePrice) ||
        crossedDown(prevPrice, currPrice, linePrice);
      const tolerance = Math.abs(linePrice) * (cond.tolerancePct / 100);
      const touched = Math.abs(currPrice - linePrice) <= tolerance;
      matched = crossed || touched;
      break;
    }
  }

  if (!matched) {
    return { triggered: false, reason: 'condition_not_met', targetPrice };
  }

  const nextTriggerCount = rule.triggerCount + 1;
  const idempotencyKey = buildAlertIdempotencyKey(rule.id, nextTriggerCount, nowSec);
  const nextRule: AlertRule = {
    ...rule,
    lastTriggeredAt: nowSec,
    triggerCount: nextTriggerCount,
    active: rule.frequency === 'once' ? false : rule.active,
  };

  return {
    triggered: true,
    reason: cond.kind,
    triggerPrice: currPrice,
    targetPrice,
    idempotencyKey,
    nextRule,
  };
}
