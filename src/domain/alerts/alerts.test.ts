import { describe, expect, it } from 'vitest';
import {
  AlertRuleSchema,
  DEFAULT_SOUND_CONFIG,
  evaluateAlertRule,
  interpolateDrawingPrice,
  parseAlertRules,
  type AlertCondition,
  type AlertRule,
} from './index';

function makeRule(
  condition: AlertCondition,
  overrides?: Partial<AlertRule>,
): AlertRule {
  return {
    id: 'rule-1',
    symbol: 'BTCUSD',
    condition,
    frequency: 'once',
    cooldownSec: 60,
    active: true,
    armed: false,
    actions: [
      {
        type: 'notify',
        channels: ['in_app', 'push'],
        sound: DEFAULT_SOUND_CONFIG,
      },
    ],
    lastTriggeredAt: null,
    triggerCount: 0,
    createdAt: 1_700_000_000,
    ...overrides,
  };
}

describe('domain/alerts evaluator', () => {
  it('evaluates price_above and price_below', () => {
    const above = makeRule({ kind: 'price_above', price: 100 });
    expect(evaluateAlertRule(above, 99, 100, 1000).triggered).toBe(false);
    const resAbove = evaluateAlertRule(above, 99, 100.5, 1000);
    expect(resAbove.triggered).toBe(true);
    expect(resAbove.nextRule?.active).toBe(false);
    expect(resAbove.nextRule?.triggerCount).toBe(1);
    expect(resAbove.idempotencyKey).toBe('alert:rule-1:1:1000');

    const below = makeRule({ kind: 'price_below', price: 100 });
    expect(evaluateAlertRule(below, 101, 100, 1000).triggered).toBe(false);
    expect(evaluateAlertRule(below, 101, 99.9, 1000).triggered).toBe(true);
  });

  it('evaluates price_crossing_up, price_crossing_down, and price_crossing', () => {
    const up = makeRule({ kind: 'price_crossing_up', price: 100 });
    expect(evaluateAlertRule(up, null, 105, 1000).triggered).toBe(false);
    expect(evaluateAlertRule(up, 101, 105, 1000).triggered).toBe(false);
    expect(evaluateAlertRule(up, 99, 100, 1000).triggered).toBe(true);
    expect(evaluateAlertRule(up, 101, 99, 1000).triggered).toBe(false);

    const down = makeRule({ kind: 'price_crossing_down', price: 100 });
    expect(evaluateAlertRule(down, 99, 95, 1000).triggered).toBe(false);
    expect(evaluateAlertRule(down, 101, 100, 1000).triggered).toBe(true);
    expect(evaluateAlertRule(down, 99, 101, 1000).triggered).toBe(false);

    const both = makeRule({ kind: 'price_crossing', price: 100 });
    expect(evaluateAlertRule(both, 99, 101, 1000).triggered).toBe(true);
    expect(evaluateAlertRule(both, 101, 99, 1000).triggered).toBe(true);
    expect(evaluateAlertRule(both, 100, 101, 1000).triggered).toBe(false);
  });

  it('interpolates 2-anchor drawing lines and detects drawing_touch', () => {
    const anchors = [
      { time: 1000, price: 100 },
      { time: 2000, price: 200 },
    ] as const;

    expect(interpolateDrawingPrice(anchors, 500, true)).toBeNull();
    expect(interpolateDrawingPrice(anchors, 1500, true)).toBeCloseTo(150, 8);
    expect(interpolateDrawingPrice(anchors, 2500, true)).toBeCloseTo(250, 8);
    expect(interpolateDrawingPrice(anchors, 2500, false)).toBeNull();

    // Reversed anchor order still interpolates identically
    expect(interpolateDrawingPrice([anchors[1], anchors[0]], 1500, true)).toBeCloseTo(150, 8);

    const rule = makeRule({
      kind: 'drawing_touch',
      drawingId: 'draw-1',
      anchors: [anchors[0], anchors[1]],
      extendRight: true,
      tolerancePct: 0.1,
    });

    // At t=1500, line price = 150; within 0.1% (= 0.15) triggers touch
    expect(evaluateAlertRule(rule, 140, 145, 1500).triggered).toBe(false);
    expect(evaluateAlertRule(rule, 149, 150.1, 1500).triggered).toBe(true);
    // Crossing straight through triggers even if currPrice is far from line
    expect(evaluateAlertRule(rule, 140, 160, 1500).triggered).toBe(true);
  });

  it('enforces once vs every_time frequency, cooldown, expiry, and inactive state', () => {
    const onceRule = makeRule({ kind: 'price_above', price: 100 }, { frequency: 'once' });
    const first = evaluateAlertRule(onceRule, 99, 105, 1000);
    expect(first.triggered).toBe(true);
    expect(first.nextRule!.active).toBe(false);
    // Re-evaluating the updated rule does not fire again
    expect(evaluateAlertRule(first.nextRule!, 105, 110, 2000).triggered).toBe(false);

    const repeatRule = makeRule(
      { kind: 'price_above', price: 100 },
      { frequency: 'every_time', cooldownSec: 60 },
    );
    const r1 = evaluateAlertRule(repeatRule, 99, 105, 1000);
    expect(r1.triggered).toBe(true);
    expect(r1.nextRule!.active).toBe(true);

    // Within cooldown (30s < 60s) -> blocked
    const r2 = evaluateAlertRule(r1.nextRule!, 105, 106, 1030);
    expect(r2.triggered).toBe(false);
    expect(r2.reason).toBe('cooldown_active');

    // After cooldown (60s >= 60s) -> fires again with new idempotency key
    const r3 = evaluateAlertRule(r1.nextRule!, 106, 107, 1060);
    expect(r3.triggered).toBe(true);
    expect(r3.idempotencyKey).not.toBe(r1.idempotencyKey);
    expect(r3.nextRule!.triggerCount).toBe(2);

    // Expired rule does not fire
    const expired = makeRule({ kind: 'price_above', price: 100 }, { expiresAt: 900 });
    expect(evaluateAlertRule(expired, 99, 105, 1000).reason).toBe('expired');
  });

  it('validates notify and order action schemas via Zod', () => {
    const orderRule = AlertRuleSchema.parse({
      id: 'ord-1',
      symbol: 'EURUSD',
      condition: { kind: 'price_crossing_up', price: 1.1 },
      frequency: 'once',
      cooldownSec: 0,
      active: true,
      armed: true,
      actions: [
        {
          type: 'order',
          broker: 'ig',
          accountId: 'demo-1',
          side: 'buy',
          size: 0.5,
          orderType: 'market',
          stopDistance: 20,
          limitDistance: 40,
          maxPositionSize: 2,
          dryRun: true,
        },
      ],
      lastTriggeredAt: null,
      triggerCount: 0,
      createdAt: 1_700_000_000,
    });
    expect(orderRule.actions[0]!.type).toBe('order');

    const parsed = parseAlertRules([orderRule, { id: '', symbol: 'BTC' }, null]);
    expect(parsed).toHaveLength(1);
  });
});
