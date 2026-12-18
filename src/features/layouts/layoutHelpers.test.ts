import { describe, expect, it } from 'vitest';
import type { GridPreset, IndicatorConfig } from '../../storage/schemas';
import { gridPaneCount, gridTemplate, toIndicatorInstances } from './layoutHelpers';

describe('layoutHelpers', () => {
  it('returns the right pane count and CSS template for every grid preset', () => {
    const cases: Array<[GridPreset, number, string, string]> = [
      ['1x1', 1, '1fr', '1fr'],
      ['1x2', 2, '1fr 1fr', '1fr'],
      ['2x1', 2, '1fr', '1fr 1fr'],
      ['1x3', 3, '1fr 1fr 1fr', '1fr'],
      ['2x2', 4, '1fr 1fr', '1fr 1fr'],
      ['2x3', 6, '1fr 1fr 1fr', '1fr 1fr'],
      ['3x3', 9, '1fr 1fr 1fr', '1fr 1fr 1fr'],
    ];

    for (const [preset, count, columns, rows] of cases) {
      expect(gridPaneCount(preset)).toBe(count);
      expect(gridTemplate(preset)).toEqual({ columns, rows });
    }
  });

  it('converts valid indicator configs and skips unknown types', () => {
    const configs: IndicatorConfig[] = [
      { id: 'ind-1', type: 'sma', enabled: true, inputs: { period: 20 }, color: '#ff0000', lineWidth: 10 },
      { id: 'ind-bad', type: 'nonexistent_indicator', enabled: true, inputs: {} },
    ];

    const instances = toIndicatorInstances(configs);
    expect(instances).toHaveLength(1);
    expect(instances[0].id).toBe('ind-1');
    expect(instances[0].indicatorId).toBe('sma');
    expect(instances[0].style.color).toBe('#ff0000');
    expect(instances[0].style.lineWidth).toBe(6); // clamped to [1, 6]
  });
});
