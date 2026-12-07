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
