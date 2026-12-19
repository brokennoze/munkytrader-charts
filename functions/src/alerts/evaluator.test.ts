import { describe, expect, it, vi } from 'vitest';
import { InMemorySymbolMap } from '../broker/types';
import { PaperBroker } from '../broker/paper';
import type { MarketDataProvider } from '../providers/types';
import { ActionDispatcher } from './dispatcher';
import { runScheduledAlertBatch, type AlertStore } from './evaluator';
import type {
  AuditLogEntry,
  NotificationChannel,
  NotificationPayload,
  ServerAlertRule,
} from './types';

function createMemoryStore(initialRules: ServerAlertRule[]): AlertStore {
  const rules = new Map<string, ServerAlertRule>(initialRules.map((r) => [r.id, r]));
  const prices = new Map<string, number>();
  return {
    async listActiveRules() {
      return [...rules.values()].filter((r) => r.active);
    },
    async getLastPrice(symbol) {
      return prices.get(symbol) ?? null;
    },
    async setLastPrice(symbol, price) {
      prices.set(symbol, price);
    },
    async saveRule(rule) {
      rules.set(rule.id, rule);
    },
  };
}

function createMockProvider(quotes: Record<string, number | Error>): MarketDataProvider {
  return {
    id: 'mock',
    capabilities: { timeframes: ['1h'], realtime: true, delayedSeconds: 0 },
    getCandles: vi.fn(async () => []),
    search: vi.fn(async () => []),
    getQuote: vi.fn(async (symbol: string) => {
      const q = quotes[symbol];
      if (q instanceof Error) throw q;
      if (q === undefined) throw new Error(`No quote for ${symbol}`);
      return { symbol, price: q, bid: q, ask: q, volume24h: 1000, time: 1_700_000_000 };
    }),
  };
}

function makeNotifyRule(id: string, symbol: string, price: number): ServerAlertRule {
  return {
    id,
    userId: 'user-1',
    symbol,
    condition: { kind: 'price_crossing_up', price },
    frequency: 'once',
    cooldownSec: 60,
    active: true,
    armed: false,
    actions: [
      {
        type: 'notify',
        channels: ['push', 'email'],
        sound: { soundId: 'chime', repeat: 'once', repeatCount: 1, repeatIntervalSec: 5, volume: 0.7 },
      },
    ],
    lastTriggeredAt: null,
    triggerCount: 0,
    createdAt: 1_700_000_000,
  };
}

describe('functions/src/alerts batch evaluator & ActionDispatcher', () => {
  it('fetches quote once per symbol, detects crossings across batches, and dispatches push + email', async () => {
    const store = createMemoryStore([
      makeNotifyRule('r1', 'BTCUSD', 50_000),
      makeNotifyRule('r2', 'BTCUSD', 52_000),
    ]);
    const pushSent: NotificationPayload[] = [];
    const emailSent: NotificationPayload[] = [];
    const auditLog: AuditLogEntry[] = [];

    const pushChannel: NotificationChannel = {
      id: 'push',
      async send(p) {
        pushSent.push(p);
      },
    };
    const emailChannel: NotificationChannel = {
      id: 'email',
      async send(p) {
        emailSent.push(p);
      },
    };

    const dispatcher = new ActionDispatcher({
      channels: [pushChannel, emailChannel],
      auditSink: {
        async write(e) {
          auditLog.push(e);
        },
      },
    });

    // Batch 1: price = 49,000 -> seeds prevPrice, no crossing yet
    const p1 = createMockProvider({ BTCUSD: 49_000 });
    const s1 = await runScheduledAlertBatch({ store, provider: p1, dispatcher, nowSec: 1000 });
    expect(p1.getQuote).toHaveBeenCalledTimes(1);
    expect(s1.rulesTriggered).toBe(0);

    // Batch 2: price = 51,000 -> crosses r1 (50,000) but not r2 (52,000)
    const p2 = createMockProvider({ BTCUSD: 51_000 });
    const s2 = await runScheduledAlertBatch({ store, provider: p2, dispatcher, nowSec: 1060 });
    expect(p2.getQuote).toHaveBeenCalledTimes(1);
    expect(s2.rulesTriggered).toBe(1);
    expect(pushSent).toHaveLength(1);
    expect(emailSent).toHaveLength(1);
    expect(pushSent[0]!.ruleId).toBe('r1');
    expect(auditLog).toHaveLength(2);
    expect(auditLog.every((e) => e.outcome === 'sent')).toBe(true);
  });

  it('gates order actions behind kill-switch, armed toggle, maxPositionSize, and dry-run', async () => {
    const paper = new PaperBroker(() => 1.12);
    const symbolMap = new InMemorySymbolMap([
      {
        chartSymbol: 'EURUSD',
        dataProvider: 'mock',
        dataTicker: 'EUR/USD',
        broker: { adapterId: 'paper', instrumentId: 'CS.D.EURUSD.CFD.IP' },
      },
    ]);

    const baseRule: ServerAlertRule = {
      id: 'ord-rule',
      userId: 'user-1',
      symbol: 'EURUSD',
      condition: { kind: 'price_above', price: 1.1 },
      frequency: 'once',
      cooldownSec: 0,
      active: true,
      armed: true,
      actions: [
        {
          type: 'order',
          broker: 'paper',
          accountId: 'paper-1',
          side: 'buy',
          size: 1,
          orderType: 'market',
          stopDistance: 0.01,
          limitDistance: 0.02,
          maxPositionSize: 2,
          dryRun: true,
        },
      ],
      lastTriggeredAt: null,
      triggerCount: 0,
      createdAt: 1_700_000_000,
    };

    // 1. Kill switch active blocks order
    const killedDispatcher = new ActionDispatcher({
      brokers: [paper],
      symbolMap,
      killSwitch: { isTradingKilled: async () => true },
    });
    const killedRes = await killedDispatcher.dispatch({
      rule: baseRule,
      triggerPrice: 1.12,
      idempotencyKey: 'k-1',
      nowSec: 1000,
    });
    expect(killedRes[0]!.outcome).toBe('blocked');
    expect(killedRes[0]!.detail).toBe('kill_switch_active');

    // 2. Unarmed rule blocks order
    const safeDispatcher = new ActionDispatcher({
      brokers: [paper],
      symbolMap,
      killSwitch: { isTradingKilled: async () => false },
    });
    const unarmedRes = await safeDispatcher.dispatch({
      rule: { ...baseRule, armed: false },
      triggerPrice: 1.12,
      idempotencyKey: 'k-2',
      nowSec: 1000,
    });
    expect(unarmedRes[0]!.outcome).toBe('blocked');
    expect(unarmedRes[0]!.detail).toBe('rule_not_armed');

    // 3. Dry-run executes safely without opening a position
    const dryRes = await safeDispatcher.dispatch({
      rule: baseRule,
      triggerPrice: 1.12,
      idempotencyKey: 'k-3',
      nowSec: 1000,
    });
    expect(dryRes[0]!.outcome).toBe('dry_run');
    expect(dryRes[0]!.order?.instrument).toBe('CS.D.EURUSD.CFD.IP');
    expect(await paper.getPositions('paper-1')).toHaveLength(0);

    // 4. Live order (dryRun: false) blocked when allowLiveOrders is false (default)
    const liveBlocked = await safeDispatcher.dispatch({
      rule: {
        ...baseRule,
        actions: [{ ...baseRule.actions[0]!, type: 'order', dryRun: false } as ServerAlertRule['actions'][number]],
      },
      triggerPrice: 1.12,
      idempotencyKey: 'k-4',
      nowSec: 1000,
    });
    expect(liveBlocked[0]!.outcome).toBe('blocked');
    expect(liveBlocked[0]!.detail).toBe('live_orders_disabled');

    // 5. Idempotency: re-dispatching same key returns empty array (no double order)
    const dupRes = await safeDispatcher.dispatch({
      rule: baseRule,
      triggerPrice: 1.12,
      idempotencyKey: 'k-3',
      nowSec: 1000,
    });
    expect(dupRes).toEqual([]);
  });

  it('isolates quote errors per symbol so other symbols still evaluate', async () => {
    const store = createMemoryStore([
      { ...makeNotifyRule('r-bad', 'FAILUSD', 100), condition: { kind: 'price_above', price: 100 } },
      { ...makeNotifyRule('r-ok', 'ETHUSD', 2000), condition: { kind: 'price_above', price: 2000 } },
    ]);
    const provider = createMockProvider({
      FAILUSD: new Error('upstream 503'),
      ETHUSD: 2100,
    });
    const dispatcher = new ActionDispatcher();
    const summary = await runScheduledAlertBatch({ store, provider, dispatcher, nowSec: 2000 });
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]).toContain('FAILUSD');
    expect(summary.rulesTriggered).toBe(1);
  });
});
