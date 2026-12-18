import { useCallback, useRef, useState } from 'react';
import { evaluateAlertRule, type AlertRule } from '../domain/alerts';
import { playOnce, startLoop, stopLoop, type ActiveAlertBannerItem } from '../features/alerts';

/** Manages alert rules, live tick evaluation, sound playback, and banner/snooze state. */
export function useLiveAlerts() {
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [bannerAlerts, setBannerAlerts] = useState<ActiveAlertBannerItem[]>([]);
  const alertsRef = useRef<AlertRule[]>([]);
  const snoozedUntilRef = useRef<Record<string, number>>({});
  const lastPricesRef = useRef<Record<string, number>>({});

  const updateAlerts = useCallback((updater: (prev: AlertRule[]) => AlertRule[]) => {
    setAlerts((prev) => {
      const next = updater(prev);
      alertsRef.current = next;
      return next;
    });
  }, []);

  const handlePriceUpdate = useCallback((symbol: string, price: number) => {
    const prevPrice = lastPricesRef.current[symbol] ?? null;
    lastPricesRef.current[symbol] = price;
    const nowSec = Math.floor(Date.now() / 1000);

    const prevRules = alertsRef.current;
    let changed = false;
    const triggeredBanners: ActiveAlertBannerItem[] = [];
    const triggeredSounds: Array<{ id: string; sound: NonNullable<Extract<AlertRule['actions'][number], { type: 'notify' }>['sound']> }> = [];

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

    alertsRef.current = nextRules;
    setAlerts(nextRules);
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
  }, []);

  const createAlert = useCallback(
    (rule: AlertRule) => {
      updateAlerts((prev) => [rule, ...prev]);
    },
    [updateAlerts],
  );

  const toggleAlert = useCallback(
    (id: string) => {
      updateAlerts((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
    },
    [updateAlerts],
  );

  const deleteAlert = useCallback(
    (id: string) => {
      stopLoop(id);
      delete snoozedUntilRef.current[id];
      updateAlerts((prev) => prev.filter((r) => r.id !== id));
      setBannerAlerts((prev) => prev.filter((b) => b.alertId !== id));
    },
    [updateAlerts],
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
