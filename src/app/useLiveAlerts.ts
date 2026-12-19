import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateAlertRule, type AlertRule } from '../domain/alerts';
import { playOnce, startLoop, stopLoop, type ActiveAlertBannerItem } from '../features/alerts';
import { getActiveRepository } from '../store';

/** Manages alert rules, persistence, live tick evaluation, sound playback, and banner/snooze state. */
export function useLiveAlerts() {
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [bannerAlerts, setBannerAlerts] = useState<ActiveAlertBannerItem[]>([]);
  const alertsRef = useRef<AlertRule[]>([]);
  const snoozedUntilRef = useRef<Record<string, number>>({});
  const lastPricesRef = useRef<Record<string, number>>({});

  useEffect(() => {
    let cancelled = false;
    void getActiveRepository()
      .getAlerts()
      .then((loaded) => {
        if (cancelled) return;
        alertsRef.current = loaded;
        setAlerts(loaded);
      })
      .catch(() => {
        // Non-fatal: keep empty alerts list if repository read fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistAlerts = useCallback((next: AlertRule[]) => {
    alertsRef.current = next;
    setAlerts(next);
    void getActiveRepository()
      .saveAlerts(next)
      .catch(() => {
        // Non-fatal: UI state remains updated even if persistence fails
      });
  }, []);

  const handlePriceUpdate = useCallback(
    (symbol: string, price: number) => {
      const prevPrice = lastPricesRef.current[symbol] ?? null;
      lastPricesRef.current[symbol] = price;
      const nowSec = Math.floor(Date.now() / 1000);

      const prevRules = alertsRef.current;
      let changed = false;
      const triggeredBanners: ActiveAlertBannerItem[] = [];
      const triggeredSounds: Array<{
        id: string;
        sound: NonNullable<Extract<AlertRule['actions'][number], { type: 'notify' }>['sound']>;
      }> = [];

      const nextRules = prevRules.map((rule) => {
        if (rule.symbol !== symbol) return rule;
        const snoozeExp = snoozedUntilRef.current[rule.id];
        if (snoozeExp && nowSec < snoozeExp) return rule;
        const res = evaluateAlertRule(rule, prevPrice, price, nowSec);
        if (!res.triggered || !res.nextRule) return rule;
        changed = true;
        triggeredBanners.push({
          alertId: rule.id,
          symbol: rule.symbol,
          message: rule.message ?? `Alert triggered (${res.reason.replaceAll('_', ' ')})`,
          triggerPrice: res.triggerPrice ?? price,
          triggeredAt: nowSec,
        });
        const notify = rule.actions.find((a) => a.type === 'notify');
        if (notify?.sound) {
          triggeredSounds.push({ id: rule.id, sound: notify.sound });
        }
        return res.nextRule;
      });

      if (!changed) return;

      persistAlerts(nextRules);
      setBannerAlerts((prev) => [
        ...prev.filter((b) => !triggeredBanners.some((t) => t.alertId === b.alertId)),
        ...triggeredBanners,
      ]);

      for (const { id, sound } of triggeredSounds) {
        if (sound.repeat === 'once') {
          playOnce(sound.soundId, sound.volume);
        } else {
          startLoop(id, sound);
        }
      }
    },
    [persistAlerts],
  );

  const createAlert = useCallback(
    (rule: AlertRule) => {
      persistAlerts([rule, ...alertsRef.current]);
    },
    [persistAlerts],
  );

  const toggleAlert = useCallback(
    (id: string) => {
      persistAlerts(alertsRef.current.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
    },
    [persistAlerts],
  );

  const deleteAlert = useCallback(
    (id: string) => {
      stopLoop(id);
      delete snoozedUntilRef.current[id];
      persistAlerts(alertsRef.current.filter((r) => r.id !== id));
      setBannerAlerts((prev) => prev.filter((b) => b.alertId !== id));
    },
    [persistAlerts],
  );

  const dismissBanner = useCallback((alertId: string) => {
    stopLoop(alertId);
    setBannerAlerts((prev) => prev.filter((b) => b.alertId !== alertId));
  }, []);

  const snoozeBanner = useCallback((alertId: string, durationSec: number) => {
    stopLoop(alertId);
    setBannerAlerts((prev) => prev.filter((b) => b.alertId !== alertId));
    snoozedUntilRef.current[alertId] = Math.floor(Date.now() / 1000) + durationSec;
  }, []);

  return {
    alerts,
    bannerAlerts,
    handlePriceUpdate,
    createAlert,
    toggleAlert,
    deleteAlert,
    dismissBanner,
    snoozeBanner,
  };
}
