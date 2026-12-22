import { z } from 'zod';

export const DRAWING_KINDS = [
  'trendline',
  'ray',
  'hline',
  'vline',
  'rect',
  'ellipse',
  'fib',
  'arrow',
  'text',
  'callout',
  'measure',
  'pricerange',
] as const;

export const DrawingKindSchema = z.enum(DRAWING_KINDS);
export type DrawingKind = z.infer<typeof DrawingKindSchema>;

export const AnchorSchema = z.object({
  /** Unix seconds. May lie beyond the last candle. */
  time: z.number().finite(),
  price: z.number().finite(),
});
export type Anchor = z.infer<typeof AnchorSchema>;

export const DrawingStyleSchema = z.object({
  color: z.string().min(1),
  width: z.number().positive().max(20),
  dash: z.enum(['solid', 'dashed', 'dotted']),
  opacity: z.number().min(0).max(1),
  fill: z.string().optional(),
});
export type DrawingStyle = z.infer<typeof DrawingStyleSchema>;

export const DrawingSchema = z.object({
  id: z.string().min(1),
  kind: DrawingKindSchema,
  anchors: z.array(AnchorSchema).min(1).max(4),
  style: DrawingStyleSchema,
  text: z.string().optional(),
  extendLeft: z.boolean().optional(),
  extendRight: z.boolean().optional(),
  locked: z.boolean(),
  visible: z.boolean(),
  zIndex: z.number().int(),
  symbol: z.string().min(1),
  createdAt: z.number().finite(),
});
export type Drawing = z.infer<typeof DrawingSchema>;

export const DrawingListSchema = z.array(DrawingSchema);

export const DEFAULT_STYLE: DrawingStyle = {
  color: '#2962ff',
  width: 2,
  dash: 'solid',
  opacity: 1,
};

/** Parse untrusted persisted data; invalid entries are dropped. */
export function parseDrawings(raw: unknown): Drawing[] {
  if (!Array.isArray(raw)) return [];
  const out: Drawing[] = [];
  for (const item of raw) {
    const r = DrawingSchema.safeParse(item);
    if (r.success) out.push(r.data);
  }
  return out;
}
