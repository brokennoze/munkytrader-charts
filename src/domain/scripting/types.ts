import { z } from 'zod';

export const ScriptCandleSchema = z.object({
  time: z.number().finite(),
  open: z.number().finite(),
  high: z.number().finite(),
  low: z.number().finite(),
  close: z.number().finite(),
  volume: z.number().finite(),
});
export type ScriptCandle = z.infer<typeof ScriptCandleSchema>;

export const SavedScriptSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  code: z.string(),
  apiVersion: z.literal(1),
  enabled: z.boolean(),
  updatedAt: z.number().finite(),
});
export type SavedScript = z.infer<typeof SavedScriptSchema>;

export const SavedScriptListSchema = z.array(SavedScriptSchema);

export const ScriptPlotPointSchema = z.object({
  time: z.number().finite(),
  value: z.number().finite().nullable(),
});
export type ScriptPlotPoint = z.infer<typeof ScriptPlotPointSchema>;

export const ScriptPlotStyleSchema = z.enum(['line', 'histogram', 'area', 'dashed']);
export type ScriptPlotStyle = z.infer<typeof ScriptPlotStyleSchema>;

export const ScriptPlotSeriesSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  color: z.string().min(1),
  lineWidth: z.number().positive().max(10),
  style: ScriptPlotStyleSchema,
  overlay: z.boolean(),
  points: z.array(ScriptPlotPointSchema),
});
export type ScriptPlotSeries = z.infer<typeof ScriptPlotSeriesSchema>;

export const ScriptShapePositionSchema = z.enum(['aboveBar', 'belowBar', 'inBar']);
export type ScriptShapePosition = z.infer<typeof ScriptShapePositionSchema>;

export const ScriptShapeKindSchema = z.enum([
  'circle',
  'arrowUp',
  'arrowDown',
  'square',
  'diamond',
]);
export type ScriptShapeKind = z.infer<typeof ScriptShapeKindSchema>;

export const ScriptPlotShapeSchema = z.object({
  time: z.number().finite(),
  position: ScriptShapePositionSchema,
  shape: ScriptShapeKindSchema,
  color: z.string().min(1),
  text: z.string().optional(),
});
export type ScriptPlotShape = z.infer<typeof ScriptPlotShapeSchema>;

export const ScriptAlertEventSchema = z.object({
  time: z.number().finite(),
  message: z.string(),
  title: z.string().optional(),
});
export type ScriptAlertEvent = z.infer<typeof ScriptAlertEventSchema>;

export const ScriptLogLevelSchema = z.enum(['info', 'warn', 'error']);
export type ScriptLogLevel = z.infer<typeof ScriptLogLevelSchema>;

export const ScriptLogEntrySchema = z.object({
  level: ScriptLogLevelSchema,
  message: z.string(),
  timestamp: z.number().finite(),
});
export type ScriptLogEntry = z.infer<typeof ScriptLogEntrySchema>;

export const ScriptInputDefSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('number'),
    name: z.string().min(1),
    label: z.string().optional(),
    defaultValue: z.number().finite(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().optional(),
  }),
  z.object({
    type: z.literal('boolean'),
    name: z.string().min(1),
    label: z.string().optional(),
    defaultValue: z.boolean(),
  }),
  z.object({
    type: z.literal('string'),
    name: z.string().min(1),
    label: z.string().optional(),
    defaultValue: z.string(),
    options: z.array(z.string()).optional(),
  }),
]);
export type ScriptInputDef = z.infer<typeof ScriptInputDefSchema>;

export const ScriptErrorSchema = z.object({
  message: z.string(),
  line: z.number().int().positive().optional(),
  column: z.number().int().nonnegative().optional(),
  phase: z.enum(['transpile', 'runtime', 'timeout']),
});
export type ScriptError = z.infer<typeof ScriptErrorSchema>;

export const ScriptRunResultSchema = z.object({
  ok: z.boolean(),
  plots: z.array(ScriptPlotSeriesSchema),
  shapes: z.array(ScriptPlotShapeSchema),
  alerts: z.array(ScriptAlertEventSchema),
  logs: z.array(ScriptLogEntrySchema),
  inputs: z.array(ScriptInputDefSchema),
  durationMs: z.number().nonnegative(),
  error: ScriptErrorSchema.optional(),
});
export type ScriptRunResult = z.infer<typeof ScriptRunResultSchema>;

export type ScriptInputValues = Record<string, number | boolean | string>;

/** Parse untrusted persisted scripts; invalid entries are dropped. */
export function parseSavedScripts(raw: unknown): SavedScript[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedScript[] = [];
  for (const item of raw) {
    const parsed = SavedScriptSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}
