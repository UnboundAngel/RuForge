import type { ThemeRegistration } from 'shiki';

/** Neutral base with warm gold syntax hues, aligned with rf-* site tokens. */
export const ruforgeShikiTheme: ThemeRegistration = {
  name: 'ruforge',
  displayName: 'RuForge',
  type: 'dark',
  bg: '#141414',
  fg: '#e5e5e5',
  settings: [
    { settings: { foreground: '#e5e5e5' } },
    {
      scope: ['comment', 'punctuation.definition.comment', 'string.comment'],
      settings: { foreground: '#737373', fontStyle: 'italic' },
    },
    {
      scope: ['string', 'constant.other.symbol', 'constant.other.key'],
      settings: { foreground: '#d4a373' },
    },
    {
      scope: [
        'keyword',
        'storage.type',
        'storage.modifier',
        'keyword.control',
        'keyword.operator.new',
      ],
      settings: { foreground: '#c9956a', fontStyle: 'bold' },
    },
    {
      scope: ['entity.name.function', 'support.function', 'meta.function'],
      settings: { foreground: '#e8c078' },
    },
    {
      scope: ['variable', 'entity.name.variable', 'meta.definition.variable'],
      settings: { foreground: '#e5e5e5' },
    },
    {
      scope: ['constant.numeric', 'constant.language'],
      settings: { foreground: '#b8894f' },
    },
    {
      scope: ['entity.name.type', 'support.type', 'entity.other.inherited-class'],
      settings: { foreground: '#ddb86a' },
    },
    {
      scope: ['punctuation', 'meta.brace'],
      settings: { foreground: '#a3a3a3' },
    },
    {
      scope: ['entity.name.tag', 'support.class.component'],
      settings: { foreground: '#e0b86a' },
    },
    {
      scope: ['entity.other.attribute-name'],
      settings: { foreground: '#d9ae72' },
    },
  ],
};
