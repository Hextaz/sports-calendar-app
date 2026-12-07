import { describe, expect, it } from 'vitest';
import type { FilterRule } from './contracts/filters.ts';
import { nextRuleColor, RULE_PALETTE, ruleColor, ruleColorTokens, withExplicitColors } from './palette.ts';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('RULE_PALETTE', () => {
  it('has the 8 colours of docs/design/README.md, in assignment order', () => {
    expect(RULE_PALETTE.map((c) => [c.name, c.base, c.tint, c.ink])).toEqual([
      ['Ambre', '#D97706', '#FEF3C7', '#78350F'],
      ['Violet', '#7C3AED', '#EDE9FE', '#4C1D95'],
      ['Bleu', '#2563EB', '#DBEAFE', '#1E3A8A'],
      ['Rouge', '#DC2626', '#FEE2E2', '#7F1D1D'],
      ['Émeraude', '#059669', '#D1FAE5', '#064E3B'],
      ['Rose', '#DB2777', '#FCE7F3', '#831843'],
      ['Cyan', '#0891B2', '#CFFAFE', '#164E63'],
      ['Ardoise', '#475569', '#E2E8F0', '#0F172A'],
    ]);
  });

  it('uses valid #RRGGBB codes and unique base colours', () => {
    for (const c of RULE_PALETTE) {
      for (const hex of [c.base, c.tint, c.ink]) expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(new Set(RULE_PALETTE.map((c) => c.base)).size).toBe(RULE_PALETTE.length);
  });

  it('WEB-01: slot text (ink) on its tint keeps a contrast of at least 4.5:1', () => {
    for (const c of RULE_PALETTE) expect(contrast(c.ink, c.tint), c.name).toBeGreaterThanOrEqual(4.5);
  });
});

const rule = (id: string, color?: string): FilterRule => ({ id, disciplines: ['f1'], includeTbd: true, ...(color ? { color } : {}) });

describe('ruleColorTokens', () => {
  it('returns the documented tint and ink for a palette colour (case-insensitive)', () => {
    expect(ruleColorTokens('#2563eb')).toEqual({ base: '#2563EB', tint: '#DBEAFE', ink: '#1E3A8A' });
  });

  it('WEB-01: free colours keep ink on tint at 4.5:1 or more, from very light to very dark', () => {
    for (const hex of ['#FFFF99', '#FFFFFF', '#FDE047', '#00FF00', '#808080', '#123456', '#000000', '#FF00FF']) {
      const t = ruleColorTokens(hex);
      expect(t.base).toBe(hex.toUpperCase());
      for (const v of [t.tint, t.ink]) expect(v).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrast(t.ink, t.tint), hex).toBeGreaterThanOrEqual(4.5);
      expect(luminance(t.tint), `${hex} tint stays light`).toBeGreaterThan(0.6);
    }
  });

  it('keeps the hue of a free colour in its ink (not plain black)', () => {
    const { ink } = ruleColorTokens('#0EA5E9');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)) as [number, number, number];
    expect(b).toBeGreaterThan(r);
    expect(ink).not.toBe('#000000');
    expect(g + b).toBeGreaterThan(0);
  });
});

describe('ruleColor / nextRuleColor', () => {
  it('FLT-11: a rule without colour takes the palette colour of its position, deterministically', () => {
    expect(ruleColor(rule('a'), 0)).toBe('#D97706');
    expect(ruleColor(rule('b'), 2)).toBe('#2563EB');
    expect(ruleColor(rule('i'), 8)).toBe('#D97706');
    expect(ruleColor(rule('b'), 2)).toBe(ruleColor(rule('b'), 2));
  });

  it('prefers the colour chosen by the user', () => {
    expect(ruleColor(rule('a', '#123456'), 0)).toBe('#123456');
  });

  it('proposes the first palette colour not used yet, explicit or positional', () => {
    expect(nextRuleColor([])).toBe('#D97706');
    // rule 0 has no colour (positional amber), rule 1 picked blue
    expect(nextRuleColor([rule('a'), rule('b', '#2563eb')])).toBe('#7C3AED');
    const all = RULE_PALETTE.map((c, i) => rule(String(i), c.base));
    expect(nextRuleColor(all)).toBe('#D97706');
  });
});

describe('withExplicitColors', () => {
  it('FLT-11: makes positional colours explicit, so reordering keeps each rule its colour', () => {
    const explicit = withExplicitColors([rule('a'), rule('b', '#123456'), rule('c')]);
    expect(explicit.map((r) => r.color)).toEqual(['#D97706', '#123456', '#2563EB']);
    const reordered = [...explicit].reverse();
    expect(reordered.map((r, i) => ruleColor(r, i))).toEqual(['#2563EB', '#123456', '#D97706']);
  });

  it('FLT-11: a stored view without colours shows the same colours before and after the editor opens', () => {
    const stored = [rule('a'), rule('b'), rule('c')];
    expect(withExplicitColors(stored).map((r, i) => ruleColor(r, i))).toEqual(stored.map((r, i) => ruleColor(r, i)));
  });

  it('does not mutate its input', () => {
    const stored = [rule('a')];
    withExplicitColors(stored);
    expect(stored[0]!.color).toBeUndefined();
  });
});
