import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BUILT_IN_SCRIPTS,
  loadSavedScripts,
  saveScript,
  deleteScript,
  type ScriptTrigger,
} from '../scripting';
import { DEFAULT_INDICATORS } from '../indicators';
import { formatPrice } from '../../utils/formatters';

describe('integration', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    };
    vi.stubGlobal('localStorage', mockStorage);
    vi.stubGlobal('window', { localStorage: mockStorage });
  });

  describe('scripting persistence', () => {
    it('loadSavedScripts returns all 28+ BUILT_IN_SCRIPTS', () => {
      const scripts = loadSavedScripts();
      expect(BUILT_IN_SCRIPTS.length).toBeGreaterThanOrEqual(28);
      expect(scripts.length).toBe(BUILT_IN_SCRIPTS.length);
      for (const builtIn of BUILT_IN_SCRIPTS) {
        expect(scripts.some((s) => s.id === builtIn.id)).toBe(true);
      }
    });

    it('saveScript and deleteScript round-trip cleanly', () => {
      const custom: ScriptTrigger = {
        id: 'custom-test-script',
        name: 'Custom Test',
        source: '//@version=5\nindicator("Custom Test")\nplot(close)',
        enabled: true,
      };

      const afterSave = saveScript(custom);
      expect(afterSave.some((s) => s.id === custom.id)).toBe(true);

      const loaded = loadSavedScripts();
      expect(loaded.some((s) => s.id === custom.id)).toBe(true);

      const afterDelete = deleteScript(custom.id);
      expect(afterDelete.some((s) => s.id === custom.id)).toBe(false);
      expect(loadSavedScripts().some((s) => s.id === custom.id)).toBe(false);
    });
  });

  describe('formatPrice', () => {
    it('formats prices < 10 to 4 decimals and >= 10 to 2 decimals', () => {
      expect(formatPrice(0)).toBe('0.0000');
      expect(formatPrice(1.23456)).toBe('1.2346');
      expect(formatPrice(9.9999)).toBe('9.9999');
      expect(formatPrice(10)).toBe('10.00');
      expect(formatPrice(123.456)).toBe('123.46');
    });
  });

  describe('DEFAULT_INDICATORS', () => {
    it('all have valid id, name, period, and color', () => {
      expect(DEFAULT_INDICATORS.length).toBeGreaterThan(0);
      for (const ind of DEFAULT_INDICATORS) {
        expect(typeof ind.id).toBe('string');
        expect(ind.id.length).toBeGreaterThan(0);
        expect(typeof ind.name).toBe('string');
        expect(ind.name.length).toBeGreaterThan(0);
        expect(typeof ind.period).toBe('number');
        expect(ind.period).toBeGreaterThanOrEqual(0);
        expect(typeof ind.color).toBe('string');
        expect(ind.color.length).toBeGreaterThan(0);
      }
    });
  });
});
