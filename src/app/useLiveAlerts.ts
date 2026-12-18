import { useCallback, useRef, useState } from 'react';
import { evaluateAlertRule, type AlertRule } from '../domain/alerts';
import { playOnce, startLoop, type ActiveAlertBannerItem } from '../features/alerts';

/** Manages alert rules, live tick evaluation, sound playback, and banner/snooze state. */
export function useLiveAlerts() {
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [bannerAlerts, setBannerAlerts] = useState<ActiveAlertBannerItem[]>([]);
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const lastPricesRef = useRef<Record<string, number>>({});

  const handlePriceUpdate = useCallback(
    (symbol: string, price: number) => {
      const prevPrice = lastPricesRef.current[symbol] ?? null;
      lastPricesRef.current[symbol] = price;
      const nowSec = Math.floor(Date.now() / 1000);

      setAlerts((prevRules) => {
        let changed = false;
        const triggeredBanners: ActiveAlertBannerItem[] = [];

        const nextRules = prevRules.map((rule) => {
          if (rule.symbol !== symbol) return rule;
          const snoozeExp = snoozedUntil[rule.id];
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
            if (notify.sound.repeat === 'once') {
              playOnce(notify.sound.soundId, notify.sound.volume);
            } else {
              startLoop(rule.id, notify.sound);
            }
          }
          return res.nextRule;
        });

        if (triggeredBanners.length > 0) {
          setBannerAlerts((prev) => [
            ...prev.filter((b) => !triggeredBanners.some((t) => t.alertId === b.alertId)),
            ...triggeredBanners,
          ]);
        }

        return changed ? nextRules : prevRules;
      });
    },
    [snoozedUntil],
  );

  const createAlert = useCallback((rule: AlertRule) => {
    setAlerts((prev) => [rule, ...prev]);
  }, []);

  const toggleAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  }, []);

  const deleteAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((r) => r.id !== id));
    setBannerAlerts((prev) => prev.filter((b) => b.alertId !== id));
  }, []);

  const dismissBanner = useCallback((alertId: string) => {
    setBannerAlerts((prev) => prev.filter((b) => b.alertId !== alertId));
  }, []);

  const snoozeBanner = useCallback((alertId: string, durationSec: number) => {
    setBannerAlerts((prev) => prev.filter((b) => b.alertId !== alertId));
    setSnoozedUntil((prev) => ({
      ...prev,
      [alertId]: Math.floor(Date.now() / 1000) + durationSec,
    }));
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
