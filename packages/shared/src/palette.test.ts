import { describe, expect, it } from 'vitest';
import { RULE_PALETTE } from './palette.ts';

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
