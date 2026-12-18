import type { BrokerAdapter, OrderRequest, SymbolMap } from '../broker/types';
import type {
  AuditLogEntry,
  AuditLogSink,
  KillSwitchProvider,
  NotificationChannel,
  NotifyAction,
  NotifyChannelId,
  OrderAction,
  ServerAlertRule,
} from './types';

export interface DispatchContext {
  rule: ServerAlertRule;
  triggerPrice: number;
  idempotencyKey: string;
  nowSec: number;
}

export interface ActionDispatcherOptions {
  channels?: readonly NotificationChannel[];
  brokers?: readonly BrokerAdapter[];
  symbolMap?: SymbolMap;
  killSwitch?: KillSwitchProvider;
  auditSink?: AuditLogSink;
  /** Live (non-dry-run) order execution is disabled by default in V2. */
  allowLiveOrders?: boolean;
}

/**
 * Routes triggered alert actions to pluggable notification channels (FCM push, Email, in-app)
 * and broker adapters gated behind kill-switch, armed toggle, size cap, and dry-run checks.
 */
export class ActionDispatcher {
  private readonly channels = new Map<NotifyChannelId, NotificationChannel>();
  private readonly brokers = new Map<string, BrokerAdapter>();
  private readonly symbolMap: SymbolMap | undefined;
  private readonly killSwitch: KillSwitchProvider | undefined;
  private readonly auditSink: AuditLogSink | undefined;
  private readonly allowLiveOrders: boolean;
  private readonly seenKeys = new Set<string>();

  constructor(options: ActionDispatcherOptions = {}) {
    for (const ch of options.channels ?? []) {
      this.channels.set(ch.id, ch);
    }
    for (const b of options.brokers ?? []) {
      this.brokers.set(b.id, b);
    }
    this.symbolMap = options.symbolMap;
    this.killSwitch = options.killSwitch;
    this.auditSink = options.auditSink;
    this.allowLiveOrders = options.allowLiveOrders ?? false;
  }

  async dispatch(ctx: DispatchContext): Promise<AuditLogEntry[]> {
    if (this.seenKeys.has(ctx.idempotencyKey)) {
      return [];
    }
    this.seenKeys.add(ctx.idempotencyKey);

    const entries: AuditLogEntry[] = [];
    for (let i = 0; i < ctx.rule.actions.length; i++) {
      const action = ctx.rule.actions[i]!;
      const actionKey = `${ctx.idempotencyKey}:a${i}`;
      if (action.type === 'notify') {
        const res = await this.handleNotify(ctx, action, actionKey);
        entries.push(...res);
      } else {
        const res = await this.handleOrder(ctx, action, actionKey);
        entries.push(res);
      }
    }

    if (this.auditSink) {
      for (const entry of entries) {
        await this.auditSink.write(entry);
      }
    }
    return entries;
  }

  private async handleNotify(
    ctx: DispatchContext,
    action: NotifyAction,
    actionKey: string,
  ): Promise<AuditLogEntry[]> {
    const out: AuditLogEntry[] = [];
    const title = ctx.rule.name ?? `${ctx.rule.symbol} alert triggered`;
    const body =
      ctx.rule.message ?? `${ctx.rule.symbol} reached ${ctx.triggerPrice}`;

    for (const channelId of action.channels) {
      const ch = this.channels.get(channelId);
      if (!ch) {
        out.push({
          timestamp: ctx.nowSec,
          userId: ctx.rule.userId,
          ruleId: ctx.rule.id,
          symbol: ctx.rule.symbol,
          idempotencyKey: `${actionKey}:${channelId}`,
          actionType: 'notify',
          outcome: 'blocked',
          detail: `channel_not_configured:${channelId}`,
        });
        continue;
      }

      try {
        await ch.send({
          userId: ctx.rule.userId,
          ruleId: ctx.rule.id,
          symbol: ctx.rule.symbol,
          title,
          body,
          triggerPrice: ctx.triggerPrice,
          idempotencyKey: `${actionKey}:${channelId}`,
          soundId: action.sound.soundId,
        });
        out.push({
          timestamp: ctx.nowSec,
          userId: ctx.rule.userId,
          ruleId: ctx.rule.id,
          symbol: ctx.rule.symbol,
          idempotencyKey: `${actionKey}:${channelId}`,
          actionType: 'notify',
          outcome: 'sent',
          detail: `channel:${channelId}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        out.push({
          timestamp: ctx.nowSec,
          userId: ctx.rule.userId,
          ruleId: ctx.rule.id,
          symbol: ctx.rule.symbol,
          idempotencyKey: `${actionKey}:${channelId}`,
          actionType: 'notify',
          outcome: 'error',
          detail: `channel_error:${channelId}:${msg}`,
        });
      }
    }
    return out;
  }

  private async handleOrder(
    ctx: DispatchContext,
    action: OrderAction,
    actionKey: string,
  ): Promise<AuditLogEntry> {
    const base = {
      timestamp: ctx.nowSec,
      userId: ctx.rule.userId,
      ruleId: ctx.rule.id,
      symbol: ctx.rule.symbol,
      idempotencyKey: actionKey,
      actionType: 'order' as const,
    };

    if (this.killSwitch && (await this.killSwitch.isTradingKilled())) {
      return { ...base, outcome: 'blocked', detail: 'kill_switch_active' };
    }
    if (!ctx.rule.armed) {
      return { ...base, outcome: 'blocked', detail: 'rule_not_armed' };
    }
    if (action.maxPositionSize !== undefined && action.size > action.maxPositionSize) {
      return { ...base, outcome: 'blocked', detail: 'exceeds_max_position_size' };
    }
    if (!action.dryRun && !this.allowLiveOrders) {
      return { ...base, outcome: 'blocked', detail: 'live_orders_disabled' };
    }

    const broker = this.brokers.get(action.broker);
    if (!broker) {
      return { ...base, outcome: 'blocked', detail: `broker_not_configured:${action.broker}` };
    }

    const mapped = this.symbolMap?.resolve(ctx.rule.symbol);
    const instrument = mapped?.broker?.instrumentId ?? ctx.rule.symbol;

    const sign = action.side === 'buy' ? 1 : -1;
    const stop =
      action.stopDistance !== undefined
        ? ctx.triggerPrice - sign * action.stopDistance
        : undefined;
    const limit =
      action.limitDistance !== undefined
        ? ctx.triggerPrice + sign * action.limitDistance
        : undefined;

    const req: OrderRequest = {
      accountId: action.accountId,
      instrument,
      side: action.side,
      size: action.size,
      type: action.orderType,
      price: action.orderType === 'limit' ? ctx.triggerPrice : undefined,
      stop,
      limit,
      idempotencyKey: actionKey,
      dryRun: action.dryRun,
    };

    try {
      const order = await broker.placeOrder(req);
      return {
        ...base,
        outcome: action.dryRun ? 'dry_run' : order.status === 'rejected' ? 'blocked' : 'executed',
        detail: order.reason ?? order.status,
        order,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ...base, outcome: 'error', detail: `broker_error:${msg}` };
    }
  }
}
