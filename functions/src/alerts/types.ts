import { z } from 'zod';
import type { Order } from '../broker/types';

export const AlertSoundIdSchema = z.enum([
  'none',
  'chime',
  'bell',
  'ping',
  'double_beep',
  'radar',
  'siren',
  'horn',
  'pulse',
]);
export type AlertSoundId = z.infer<typeof AlertSoundIdSchema>;

export const AlertSoundConfigSchema = z.object({
  soundId: AlertSoundIdSchema.default('chime'),
  repeat: z.enum(['once', 'times', 'until_dismissed']).default('once'),
  repeatCount: z.number().int().min(1).max(20).default(3),
  repeatIntervalSec: z.number().min(0.5).max(300).default(5),
  volume: z.number().min(0).max(1).default(0.7),
});
export type AlertSoundConfig = z.infer<typeof AlertSoundConfigSchema>;

export const AlertAnchorSchema = z.object({
  time: z.number().finite(),
  price: z.number().finite(),
});
export type AlertAnchor = z.infer<typeof AlertAnchorSchema>;

export const AlertConditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('price_above'), price: z.number().finite() }),
  z.object({ kind: z.literal('price_below'), price: z.number().finite() }),
  z.object({ kind: z.literal('price_crossing'), price: z.number().finite() }),
  z.object({ kind: z.literal('price_crossing_up'), price: z.number().finite() }),
  z.object({ kind: z.literal('price_crossing_down'), price: z.number().finite() }),
  z.object({
    kind: z.literal('drawing_touch'),
    drawingId: z.string().min(1),
    anchors: z.tuple([AlertAnchorSchema, AlertAnchorSchema]),
    extendRight: z.boolean().default(true),
    tolerancePct: z.number().min(0).max(5).default(0.05),
  }),
]);
export type AlertCondition = z.infer<typeof AlertConditionSchema>;

export const NotifyChannelIdSchema = z.enum(['push', 'email', 'in_app']);
export type NotifyChannelId = z.infer<typeof NotifyChannelIdSchema>;

export const NotifyActionSchema = z.object({
  type: z.literal('notify'),
  channels: z.array(NotifyChannelIdSchema).min(1),
  sound: AlertSoundConfigSchema,
});
export type NotifyAction = z.infer<typeof NotifyActionSchema>;

export const OrderActionSchema = z.object({
  type: z.literal('order'),
  broker: z.enum(['paper', 'ig']),
  accountId: z.string().min(1),
  side: z.enum(['buy', 'sell']),
  size: z.number().positive().finite(),
  orderType: z.enum(['market', 'limit']),
  stopDistance: z.number().positive().finite().optional(),
  limitDistance: z.number().positive().finite().optional(),
  maxPositionSize: z.number().positive().finite().optional(),
  dryRun: z.boolean().default(true),
});
export type OrderAction = z.infer<typeof OrderActionSchema>;

export const AlertActionSchema = z.discriminatedUnion('type', [
  NotifyActionSchema,
  OrderActionSchema,
]);
export type AlertAction = z.infer<typeof AlertActionSchema>;

export const ServerAlertRuleSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  symbol: z.string().min(1),
  name: z.string().max(120).optional(),
  message: z.string().max(500).optional(),
  condition: AlertConditionSchema,
  frequency: z.enum(['once', 'every_time']).default('once'),
  cooldownSec: z.number().min(0).max(86_400).default(60),
  active: z.boolean().default(true),
  armed: z.boolean().default(false),
  actions: z.array(AlertActionSchema).min(1),
  lastTriggeredAt: z.number().finite().nullable().default(null),
  triggerCount: z.number().int().min(0).default(0),
  createdAt: z.number().finite(),
  expiresAt: z.number().finite().nullable().optional(),
});
export type ServerAlertRule = z.infer<typeof ServerAlertRuleSchema>;

export interface NotificationPayload {
  userId: string;
  ruleId: string;
  symbol: string;
  title: string;
  body: string;
  triggerPrice: number;
  idempotencyKey: string;
  soundId: AlertSoundId;
}

export interface NotificationChannel {
  readonly id: NotifyChannelId;
  send(payload: NotificationPayload): Promise<void>;
}

export interface KillSwitchProvider {
  isTradingKilled(): Promise<boolean>;
}

export type AuditOutcome = 'sent' | 'executed' | 'dry_run' | 'blocked' | 'error';

export interface AuditLogEntry {
  timestamp: number;
  userId: string;
  ruleId: string;
  symbol: string;
  idempotencyKey: string;
  actionType: 'notify' | 'order';
  outcome: AuditOutcome;
  detail: string;
  order?: Order;
}

export interface AuditLogSink {
  write(entry: AuditLogEntry): Promise<void>;
}
