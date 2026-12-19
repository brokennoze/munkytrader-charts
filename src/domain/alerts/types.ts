import { z } from 'zod';

export const ALERT_SOUND_IDS = [
  'none',
  'chime',
  'bell',
  'ping',
  'double_beep',
  'radar',
  'siren',
  'horn',
  'pulse',
] as const;

export const AlertSoundIdSchema = z.enum(ALERT_SOUND_IDS);
export type AlertSoundId = z.infer<typeof AlertSoundIdSchema>;

export const AlertSoundRepeatSchema = z.enum(['once', 'times', 'until_dismissed']);
export type AlertSoundRepeat = z.infer<typeof AlertSoundRepeatSchema>;

export const AlertSoundConfigSchema = z.object({
  soundId: AlertSoundIdSchema.default('chime'),
  repeat: AlertSoundRepeatSchema.default('once'),
  repeatCount: z.number().int().min(1).max(20).default(3),
  repeatIntervalSec: z.number().min(0.5).max(300).default(5),
  volume: z.number().min(0).max(1).default(0.7),
});
export type AlertSoundConfig = z.infer<typeof AlertSoundConfigSchema>;

export const DEFAULT_SOUND_CONFIG: AlertSoundConfig = {
  soundId: 'chime',
  repeat: 'once',
  repeatCount: 3,
  repeatIntervalSec: 5,
  volume: 0.7,
};

export const AlertAnchorSchema = z.object({
  time: z.number().finite(),
  price: z.number().finite(),
});
export type AlertAnchor = z.infer<typeof AlertAnchorSchema>;

export const AlertConditionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('price_above'),
    price: z.number().finite(),
  }),
  z.object({
    kind: z.literal('price_below'),
    price: z.number().finite(),
  }),
  z.object({
    kind: z.literal('price_crossing'),
    price: z.number().finite(),
  }),
  z.object({
    kind: z.literal('price_crossing_up'),
    price: z.number().finite(),
  }),
  z.object({
    kind: z.literal('price_crossing_down'),
    price: z.number().finite(),
  }),
  z.object({
    kind: z.literal('drawing_touch'),
    drawingId: z.string().min(1),
    anchors: z.tuple([AlertAnchorSchema, AlertAnchorSchema]),
    extendRight: z.boolean().default(true),
    tolerancePct: z.number().min(0).max(5).default(0.05),
  }),
]);
export type AlertCondition = z.infer<typeof AlertConditionSchema>;

export const NotifyChannelSchema = z.enum(['push', 'email', 'in_app']);
export type NotifyChannel = z.infer<typeof NotifyChannelSchema>;

export const NotifyActionSchema = z.object({
  type: z.literal('notify'),
  channels: z.array(NotifyChannelSchema).min(1),
  sound: AlertSoundConfigSchema.default(DEFAULT_SOUND_CONFIG),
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

export const AlertFrequencySchema = z.enum(['once', 'every_time']);
export type AlertFrequency = z.infer<typeof AlertFrequencySchema>;

export const AlertRuleSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1).optional(),
  symbol: z.string().min(1),
  name: z.string().max(120).optional(),
  message: z.string().max(500).optional(),
  condition: AlertConditionSchema,
  frequency: AlertFrequencySchema.default('once'),
  cooldownSec: z.number().min(0).max(86_400).default(60),
  active: z.boolean().default(true),
  armed: z.boolean().default(false),
  actions: z.array(AlertActionSchema).min(1),
  lastTriggeredAt: z.number().finite().nullable().default(null),
  triggerCount: z.number().int().min(0).default(0),
  createdAt: z.number().finite(),
  expiresAt: z.number().finite().nullable().optional(),
});
export type AlertRule = z.infer<typeof AlertRuleSchema>;

export interface AlertEvaluationResult {
  triggered: boolean;
  reason: string;
  triggerPrice?: number;
  targetPrice?: number;
  idempotencyKey?: string;
  nextRule?: AlertRule;
}

/** Parse untrusted persisted alert rules; invalid entries are dropped. */
export function parseAlertRules(raw: unknown): AlertRule[] {
  if (!Array.isArray(raw)) return [];
  const out: AlertRule[] = [];
  for (const item of raw) {
    const parsed = AlertRuleSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}
