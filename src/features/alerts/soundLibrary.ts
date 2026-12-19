import type { AlertSoundConfig, AlertSoundId } from '../../domain/alerts';

export const SOUND_LABELS: Readonly<Record<AlertSoundId, string>> = {
  none: 'None (Silent)',
  chime: 'Chime',
  bell: 'Bell',
  ping: 'Ping',
  double_beep: 'Double Beep',
  radar: 'Radar',
  siren: 'Siren',
  horn: 'Horn',
  pulse: 'Pulse',
};

interface ActiveLoop {
  timerId: ReturnType<typeof setInterval>;
  remaining: number | null;
}

type AudioContextCtor = new () => AudioContext;

let sharedCtx: AudioContext | null = null;
const activeLoops = new Map<string, ActiveLoop>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) return sharedCtx;
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Call from a user gesture (click/tap) to unlock Web Audio autoplay policies. */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    volume: number;
  },
): void {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.startFreq, now);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }

  const peak = Math.max(0.0001, Math.min(1, opts.volume) * 0.45);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.02, opts.duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

/** Play a single synthesized alert sound. Safe no-op in SSR/test environments. */
export function playOnce(soundId: AlertSoundId, volume = 0.7): void {
  if (soundId === 'none' || volume <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  switch (soundId) {
    case 'chime':
      scheduleTone(ctx, { type: 'sine', startFreq: 523.25, startOffset: 0, duration: 0.22, volume });
      scheduleTone(ctx, { type: 'sine', startFreq: 659.25, startOffset: 0.14, duration: 0.25, volume });
      scheduleTone(ctx, { type: 'sine', startFreq: 783.99, startOffset: 0.28, duration: 0.35, volume });
      break;
    case 'bell':
      scheduleTone(ctx, { type: 'triangle', startFreq: 880, startOffset: 0, duration: 0.55, volume });
      scheduleTone(ctx, { type: 'sine', startFreq: 1760, startOffset: 0, duration: 0.4, volume: volume * 0.5 });
      break;
    case 'ping':
      scheduleTone(ctx, { type: 'sine', startFreq: 1320, endFreq: 1046, startOffset: 0, duration: 0.24, volume });
      break;
    case 'double_beep':
      scheduleTone(ctx, { type: 'square', startFreq: 880, startOffset: 0, duration: 0.11, volume: volume * 0.65 });
      scheduleTone(ctx, { type: 'square', startFreq: 880, startOffset: 0.17, duration: 0.11, volume: volume * 0.65 });
      break;
    case 'radar':
      scheduleTone(ctx, { type: 'sine', startFreq: 1200, endFreq: 1600, startOffset: 0, duration: 0.18, volume });
      scheduleTone(ctx, { type: 'sine', startFreq: 1200, endFreq: 1600, startOffset: 0.26, duration: 0.18, volume: volume * 0.7 });
      break;
    case 'siren':
      scheduleTone(ctx, { type: 'sawtooth', startFreq: 520, endFreq: 980, startOffset: 0, duration: 0.28, volume: volume * 0.6 });
      scheduleTone(ctx, { type: 'sawtooth', startFreq: 980, endFreq: 520, startOffset: 0.28, duration: 0.28, volume: volume * 0.6 });
      break;
    case 'horn':
      scheduleTone(ctx, { type: 'sawtooth', startFreq: 220, startOffset: 0, duration: 0.42, volume: volume * 0.7 });
      scheduleTone(ctx, { type: 'sawtooth', startFreq: 277.18, startOffset: 0, duration: 0.42, volume: volume * 0.5 });
      break;
    case 'pulse':
      scheduleTone(ctx, { type: 'triangle', startFreq: 440, startOffset: 0, duration: 0.12, volume });
      scheduleTone(ctx, { type: 'triangle', startFreq: 554.37, startOffset: 0.15, duration: 0.12, volume });
      scheduleTone(ctx, { type: 'triangle', startFreq: 659.25, startOffset: 0.3, duration: 0.14, volume });
      break;
  }
}

/** Stop a repeating alert loop by alert id. */
export function stopLoop(alertId: string): void {
  const existing = activeLoops.get(alertId);
  if (!existing) return;
  clearInterval(existing.timerId);
  activeLoops.delete(alertId);
}

/** Stop all currently repeating alert loops. */
export function stopAll(): void {
  for (const loop of activeLoops.values()) {
    clearInterval(loop.timerId);
  }
  activeLoops.clear();
}

/**
 * Play an alert according to its `AlertSoundConfig` (`once`, `times`, or `until_dismissed`).
 * Replaces any existing loop for the same `alertId`.
 */
export function startLoop(alertId: string, config: AlertSoundConfig): void {
  stopLoop(alertId);
  if (config.soundId === 'none' || config.volume <= 0) return;

  playOnce(config.soundId, config.volume);
  if (config.repeat === 'once') return;

  const remaining = config.repeat === 'times' ? Math.max(0, config.repeatCount - 1) : null;
  if (remaining === 0) return;

  const intervalMs = Math.max(500, Math.round(config.repeatIntervalSec * 1000));
  const entry: ActiveLoop = {
    remaining,
    timerId: setInterval(() => {
      playOnce(config.soundId, config.volume);
      if (entry.remaining !== null) {
        entry.remaining -= 1;
        if (entry.remaining <= 0) {
          stopLoop(alertId);
        }
      }
    }, intervalMs),
  };

  activeLoops.set(alertId, entry);
}
