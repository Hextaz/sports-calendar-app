import type { FilterRule } from './contracts/filters.ts';

/**
 * Rule colours (docs/design/README.md, « Palette des règles »), in automatic
 * assignment order. A slot uses `tint` as background, `ink` as text and `base`
 * (25 % opacity) as border. Single source for the web app and, later, the feeds.
 */
export interface RuleColor {
  readonly name: string;
  readonly base: string;
  readonly tint: string;
  readonly ink: string;
}

export const RULE_PALETTE: readonly RuleColor[] = Object.freeze([
  { name: 'Ambre', base: '#D97706', tint: '#FEF3C7', ink: '#78350F' },
  { name: 'Violet', base: '#7C3AED', tint: '#EDE9FE', ink: '#4C1D95' },
  { name: 'Bleu', base: '#2563EB', tint: '#DBEAFE', ink: '#1E3A8A' },
  { name: 'Rouge', base: '#DC2626', tint: '#FEE2E2', ink: '#7F1D1D' },
  { name: 'Émeraude', base: '#059669', tint: '#D1FAE5', ink: '#064E3B' },
  { name: 'Rose', base: '#DB2777', tint: '#FCE7F3', ink: '#831843' },
  { name: 'Cyan', base: '#0891B2', tint: '#CFFAFE', ink: '#164E63' },
  { name: 'Ardoise', base: '#475569', tint: '#E2E8F0', ink: '#0F172A' },
]);

export type RuleColorTokens = Pick<RuleColor, 'base' | 'tint' | 'ink'>;

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Linear blend of `rgb` towards `target` (0 = rgb, 1 = target). */
function mix(rgb: Rgb, target: number, amount: number): Rgb {
  return rgb.map((c) => c + (target - c) * amount) as Rgb;
}

/** WCAG 2.x relative luminance. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Share of white in a free colour's tint: light enough for dark text whatever the base. */
const TINT_WHITE = 0.85;
/** Starting share of black in a free colour's ink, increased until the contrast passes. */
const INK_BLACK = 0.6;
const MIN_CONTRAST = 4.5;

/**
 * Slot colours for a rule colour (#RRGGBB). A palette colour returns its documented
 * values; a free colour gets a light tint and a darkened ink of the same hue, with
 * ink on tint guaranteed ≥ 4.5:1 (pure black on the tint always passes, so the loop ends).
 */
export function ruleColorTokens(hex: string): RuleColorTokens {
  const base = hex.toUpperCase();
  const known = RULE_PALETTE.find((c) => c.base === base);
  if (known) return { base: known.base, tint: known.tint, ink: known.ink };

  const rgb = toRgb(base);
  const tint = mix(rgb, 255, TINT_WHITE);
  let black = INK_BLACK;
  let ink = mix(rgb, 0, black);
  while (contrast(ink, tint) < MIN_CONTRAST && black < 1) {
    black = Math.min(1, black + 0.05);
    ink = mix(rgb, 0, black);
  }
  return { base, tint: toHex(tint), ink: toHex(ink) };
}

/** Colour of the rule at `index`: the user's choice, else the palette colour of its position. */
export function ruleColor(rule: Pick<FilterRule, 'color'>, index: number): string {
  return rule.color ?? RULE_PALETTE[index % RULE_PALETTE.length]!.base;
}

/** Colour proposed for a new rule appended to `rules`: the first palette colour not used yet. */
export function nextRuleColor(rules: ReadonlyArray<Pick<FilterRule, 'color'>>): string {
  const used = new Set(rules.map((r, i) => ruleColor(r, i).toUpperCase()));
  return (RULE_PALETTE.find((c) => !used.has(c.base)) ?? RULE_PALETTE[rules.length % RULE_PALETTE.length]!).base;
}

/** Give every rule an explicit colour (its positional one if unset), so reordering keeps colours. */
export function withExplicitColors<R extends Pick<FilterRule, 'color'>>(rules: readonly R[]): R[] {
  return rules.map((rule, index) => ({ ...rule, color: ruleColor(rule, index) }));
}
