export type ThemeId = 'classic' | 'snow' | 'gold'

export const DEFAULT_THEME: ThemeId = 'classic'

export interface ThemeDefinition {
  id: ThemeId
  label: string
  swatch: string
}

export const THEMES: readonly ThemeDefinition[] = [
  { id: 'classic', label: 'Classic', swatch: '#9f1d1d' },
  { id: 'snow', label: 'Snow', swatch: '#3b82b6' },
  { id: 'gold', label: 'Gold', swatch: '#d9b25f' },
]

export interface ThemePalette {
  backdropTop: string
  backdropBottom: string
  backdropDot: string
  cardTop: string
  cardBottom: string
  border: string
  innerBorder: string
  accent: string
  title: string
  body: string
  signature: string
  footer: string
}

export const THEME_PALETTES: Record<ThemeId, ThemePalette> = {
  classic: {
    backdropTop: '#164233',
    backdropBottom: '#0e2c22',
    backdropDot: 'rgba(255, 255, 255, 0.22)',
    cardTop: '#fffaf3',
    cardBottom: '#f4e7d2',
    border: '#e4c98a',
    innerBorder: '#d9bc7a',
    accent: '#9f1d1d',
    title: '#2c2118',
    body: '#2c2118',
    signature: '#2c2118',
    footer: '#7a6c5c',
  },
  snow: {
    backdropTop: '#1a3b56',
    backdropBottom: '#102438',
    backdropDot: 'rgba(255, 255, 255, 0.28)',
    cardTop: '#f7fbff',
    cardBottom: '#e4f1fb',
    border: '#9ec5e6',
    innerBorder: '#b9d7f0',
    accent: '#1e5f8c',
    title: '#102a43',
    body: '#1d3b53',
    signature: '#1e5f8c',
    footer: '#4b6882',
  },
  gold: {
    backdropTop: '#091120',
    backdropBottom: '#050a14',
    backdropDot: 'rgba(240, 207, 123, 0.24)',
    cardTop: '#13223b',
    cardBottom: '#0b1426',
    border: '#d9b25f',
    innerBorder: 'rgba(217, 178, 95, 0.45)',
    accent: '#f0cf7b',
    title: '#fdf4dc',
    body: '#ebe3cf',
    signature: '#f0cf7b',
    footer: '#9aa8bf',
  },
}

export function isThemeId(value: string): value is ThemeId {
  return value === 'classic' || value === 'snow' || value === 'gold'
}

export function resolveTheme(value?: string): ThemeId {
  return value !== undefined && isThemeId(value) ? value : DEFAULT_THEME
}

export function getThemePalette(theme: ThemeId): ThemePalette {
  return THEME_PALETTES[theme]
}

export function getThemeImageUrl(theme: ThemeId): string {
  return `/themes/${theme}.webp`
}
