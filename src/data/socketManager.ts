import { backoffDelay } from './backoff'
import type { Tick } from './tickMerge'
import type { ConnectionState } from './types'

export interface WebSocketLike {
  readyState: number
  onopen: (() => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
  send(data: string): void
  close(): void
}

export interface SocketManagerOptions {
  url?: string
  createSocket?: (url: string) => WebSocketLike
  /** reconnect if nothing (ticker or heartbeat) arrives for this long */
  heartbeatTimeoutMs?: number
  baseMs?: number
  capMs?: number
  /** consecutive failures before state flips from 'reconnecting' to 'offline' (retries continue) */
  offlineAfter?: number
  random?: () => number
  now?: () => number
}

const OPEN = 1

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

/**
 * One shared Coinbase ticker socket with ref-counted per-symbol subscriptions,
 * exponential-backoff reconnect, heartbeat watchdog and automatic resubscribe.
 */
export class SocketManager {
  private readonly url: string
  private readonly createSocket: (url: string) => WebSocketLike
  private readonly heartbeatTimeoutMs: number
  private readonly baseMs: number
  private readonly capMs: number
  private readonly offlineAfter: number
  private readonly random: () => number
  private readonly now: () => number

  private readonly subs = new Map<string, Set<(t: Tick) => void>>()
  private readonly stateListeners = new Set<(s: ConnectionState) => void>()
  private socket: WebSocketLike | null = null
  private state: ConnectionState = 'offline'
  private attempt = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private watchdog: ReturnType<typeof setTimeout> | null = null

  constructor(opts: SocketManagerOptions = {}) {
    this.url = opts.url ?? 'wss://ws-feed.exchange.coinbase.com'
    this.createSocket = opts.createSocket ?? ((u) => new WebSocket(u) as unknown as WebSocketLike)
    this.heartbeatTimeoutMs = opts.heartbeatTimeoutMs ?? 20_000
    this.baseMs = opts.baseMs ?? 500
    this.capMs = opts.capMs ?? 30_000
    this.offlineAfter = opts.offlineAfter ?? 3
    this.random = opts.random ?? Math.random
    this.now = opts.now ?? Date.now
  }

  getState(): ConnectionState {
    return this.state
  }

  /** Observe connection state; the listener is called immediately with the current state. */
  onState(fn: (s: ConnectionState) => void): () => void {
    this.stateListeners.add(fn)
    fn(this.state)
    return () => this.stateListeners.delete(fn)
  }

  /** Subscribe to ticks for `symbol` (e.g. "BTC-USD"). Returns an idempotent unsubscribe. */
  subscribe(symbol: string, cb: (t: Tick) => void): () => void {
    let set = this.subs.get(symbol)
    const isNewSymbol = !set
    if (!set) {
      set = new Set()
      this.subs.set(symbol, set)
    }
    set.add(cb)
    if (isNewSymbol) this.sendFor('subscribe', [symbol])
    if (!this.socket && !this.reconnectTimer) this.connect()
    let done = false
    return () => {
      if (done) return
      done = true
      const cur = this.subs.get(symbol)
      if (!cur) return
      cur.delete(cb)
      if (cur.size > 0) return
      this.subs.delete(symbol)
      this.sendFor('unsubscribe', [symbol])
      if (this.subs.size === 0) this.shutdown()
    }
  }

  private setState(s: ConnectionState): void {
    if (this.state === s) return
    this.state = s
    for (const l of this.stateListeners) l(s)
  }

  private sendFor(type: 'subscribe' | 'unsubscribe', symbols: string[]): void {
    if (this.socket?.readyState !== OPEN || symbols.length === 0) return
    this.socket.send(JSON.stringify({ type, product_ids: symbols, channels: ['ticker', 'heartbeat'] }))
  }

  private connect(): void {
    this.reconnectTimer = null
    if (this.subs.size === 0) return
    if (this.state !== 'offline' || this.attempt > 0) this.setState(this.attempt >= this.offlineAfter ? 'offline' : 'reconnecting')
    else this.setState('reconnecting')
    let sock: WebSocketLike
    try {
      sock = this.createSocket(this.url)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.socket = sock
    sock.onopen = () => {
      if (this.socket !== sock) return
      this.attempt = 0
      this.setState('live')
      this.sendFor('subscribe', [...this.subs.keys()])
      this.armWatchdog(sock)
    }
    sock.onmessage = (ev) => {
      if (this.socket !== sock) return
      this.armWatchdog(sock)
      this.handleMessage(ev.data)
    }
    const lost = () => {
      if (this.socket !== sock) return
      this.dropSocket()
      this.scheduleReconnect()
    }
    sock.onclose = lost
    sock.onerror = lost
  }

  private armWatchdog(sock: WebSocketLike): void {
    if (this.watchdog) clearTimeout(this.watchdog)
    this.watchdog = setTimeout(() => {
      if (this.socket !== sock) return
      this.dropSocket()
      this.scheduleReconnect()
    }, this.heartbeatTimeoutMs)
  }

  private dropSocket(): void {
    const sock = this.socket
    this.socket = null
    if (this.watchdog) clearTimeout(this.watchdog)
    this.watchdog = null
    if (sock) {
      sock.onopen = sock.onmessage = sock.onclose = sock.onerror = null
      try {
        sock.close()
      } catch {
        /* already closed */
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.subs.size === 0) return this.shutdown()
    this.attempt += 1
    this.setState(this.attempt >= this.offlineAfter ? 'offline' : 'reconnecting')
    const delay = backoffDelay(this.attempt - 1, { baseMs: this.baseMs, capMs: this.capMs, random: this.random })
    this.reconnectTimer = setTimeout(() => this.connect(), delay)
  }

  private shutdown(): void {
    this.dropSocket()
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.attempt = 0
    this.setState('offline')
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return
    let msg: unknown
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!isRecord(msg) || msg.type !== 'ticker' || typeof msg.product_id !== 'string') return
    const price = Number(msg.price)
    if (!Number.isFinite(price) || price <= 0) return
    const size = Number(msg.last_size)
    const t = typeof msg.time === 'string' ? Date.parse(msg.time) : Number.NaN
    const tick: Tick = {
      price,
      size: Number.isFinite(size) && size > 0 ? size : 0,
      time: Number.isFinite(t) ? t / 1000 : this.now() / 1000,
    }
    const set = this.subs.get(msg.product_id)
    if (set) for (const cb of [...set]) cb(tick)
  }
}
