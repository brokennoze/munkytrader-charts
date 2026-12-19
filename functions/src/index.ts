import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import * as logger from 'firebase-functions/logger'
import { onRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { ActionDispatcher } from './alerts/dispatcher'
import { runScheduledAlertBatch, type AlertStore } from './alerts/evaluator'
import {
  ServerAlertRuleSchema,
  type AuditLogEntry,
  type AuditLogSink,
  type KillSwitchProvider,
  type ServerAlertRule,
} from './alerts/types'
import { handleApi } from './api'
import { RateLimiter, TtlCache } from './cache'
import { CoinbaseProvider } from './providers/coinbase'

export { beforeUserCreated } from './auth/beforeUserCreated'

const provider = new CoinbaseProvider()
const cache = new TtlCache<unknown>()
const limiter = new RateLimiter(120, 60_000)

function getDb(): Firestore {
  if (getApps().length === 0) {
    initializeApp()
  }
  return getFirestore()
}

function createFirestoreAlertStore(db: Firestore): AlertStore {
  return {
    async listActiveRules(): Promise<ServerAlertRule[]> {
      const userRefs = await db.collection('users').listDocuments()
      const rules: ServerAlertRule[] = []
      const snaps = await Promise.all(
        userRefs.map((userRef) => userRef.collection('meta').doc('alerts').get()),
      )
      for (const snap of snaps) {
        if (!snap.exists) continue
        const raw: unknown = snap.data()
        const userId = snap.ref.parent.parent?.id
        const list =
          typeof raw === 'object' && raw !== null && 'data' in raw && Array.isArray((raw as { data: unknown }).data)
            ? ((raw as { data: unknown[] }).data)
            : []
        for (const item of list) {
          const candidate =
            typeof item === 'object' && item !== null && !('userId' in item) && userId
              ? { ...(item as Record<string, unknown>), userId }
              : item
          const parsed = ServerAlertRuleSchema.safeParse(candidate)
          if (parsed.success) {
            if (parsed.data.active) rules.push(parsed.data)
          } else {
            logger.warn('evaluateAlerts_invalid_rule', { path: snap.ref.path })
          }
        }
      }
      return rules
    },

    async getLastPrice(symbol: string): Promise<number | null> {
      const snap = await db.collection('alert_state').doc(symbol).get()
      if (!snap.exists) return null
      const price = snap.get('price') as unknown
      return typeof price === 'number' && Number.isFinite(price) ? price : null
    },

    async setLastPrice(symbol: string, price: number): Promise<void> {
      await db.collection('alert_state').doc(symbol).set({ price, updatedAt: Date.now() }, { merge: true })
    },

    async saveRule(rule: ServerAlertRule): Promise<void> {
      const ref = db.collection('users').doc(rule.userId).collection('meta').doc('alerts')
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        const raw: unknown = snap.exists ? snap.data() : null
        const version =
          typeof raw === 'object' && raw !== null && typeof (raw as { version?: unknown }).version === 'number'
            ? (raw as { version: number }).version
            : 2
        const existing =
          typeof raw === 'object' && raw !== null && Array.isArray((raw as { data?: unknown }).data)
            ? ((raw as { data: unknown[] }).data)
            : []
        const updated = existing.some((item) => typeof item === 'object' && item !== null && (item as { id?: unknown }).id === rule.id)
          ? existing.map((item) =>
              typeof item === 'object' && item !== null && (item as { id?: unknown }).id === rule.id ? rule : item,
            )
          : [...existing, rule]
        tx.set(ref, { version, updatedAt: Date.now(), data: updated })
      })
    },
  }
}

function createFirestoreKillSwitch(db: Firestore): KillSwitchProvider {
  return {
    async isTradingKilled(): Promise<boolean> {
      const snap = await db.collection('config').doc('trading').get()
      if (!snap.exists) return false
      return snap.get('killSwitch') === true
    },
  }
}

const loggerAuditSink: AuditLogSink = {
  async write(entry: AuditLogEntry): Promise<void> {
    logger.info('alert_audit', entry)
  },
}

/** Mounted at /api/** via Hosting rewrite (see firebase.json). */
export const api = onRequest(
  { region: 'us-central1', cors: false, maxInstances: 10, timeoutSeconds: 30 },
  async (req, res) => {
    const path = req.path.replace(/^\/api/, '') || '/'
    const query: Record<string, string | undefined> = {}
    for (const [k, v] of Object.entries(req.query)) query[k] = typeof v === 'string' ? v : undefined
    // Prefer the rightmost proxy-appended X-Forwarded-For entry so clients
    // cannot spoof the leftmost value to bypass per-IP rate limiting.
    const xff = req.header('x-forwarded-for')
    const clientIp = xff
      ? xff.split(',').map((part) => part.trim()).filter(Boolean).pop()
      : undefined
    const result = await handleApi(
      { method: req.method, path, query, ip: clientIp ?? req.ip ?? 'unknown' },
      { provider, cache, limiter },
    )
    res.status(result.status)
    for (const [k, v] of Object.entries(result.headers)) res.setHeader(k, v)
    res.json(result.body)
  },
)

/** Scheduled alert evaluator running every minute via Cloud Scheduler. */
export const evaluateAlerts = onSchedule(
  { schedule: 'every 1 minutes', region: 'us-central1', maxInstances: 1, timeoutSeconds: 60 },
  async () => {
    const db = getDb()
    const store = createFirestoreAlertStore(db)
    const killSwitch = createFirestoreKillSwitch(db)
    const dispatcher = new ActionDispatcher({
      killSwitch,
      auditSink: loggerAuditSink,
      allowLiveOrders: false,
    })

    const summary = await runScheduledAlertBatch({ store, provider, dispatcher })
    logger.info('evaluateAlerts_complete', {
      symbolsChecked: summary.symbolsChecked,
      quotesFetched: summary.quotesFetched,
      rulesEvaluated: summary.rulesEvaluated,
      rulesTriggered: summary.rulesTriggered,
      errorCount: summary.errors.length,
    })
  },
)
