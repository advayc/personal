import { useCallback, useEffect, useState } from 'react';

export const backgroundStyles = ['grid', 'dots', 'none', 'stripes', 'crosshatch', 'polka', 'diamond'] as const;
export type BgStyle = typeof backgroundStyles[number];

type Version = 'site' | 'resume';
export interface Appearance {
  accentColor: string;
  fontFamily: string;
  bgStyle: BgStyle;
  bgColor: string;
  theme: 'light' | 'dark';
  textTransform?: 'normal' | 'uppercase' | 'lowercase';
}

const defaults: Record<Version, Appearance> = {
  site: {
    accentColor: '#22D3EE', bgStyle: 'grid', bgColor: '#0a0a0a', theme: 'dark',
    fontFamily: '"SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  },
  resume: {
    accentColor: '#ff3908', bgStyle: 'none', bgColor: '#171717', theme: 'dark',
    fontFamily: 'Helvetica Neue, Helvetica, ui-sans-serif, sans-serif', textTransform: 'normal',
  },
};

// Both archives use siteTheme. The other keys predate the versions menu.
function storageKey(version: Version, field: string) {
  return field === 'theme' ? 'siteTheme' : version + field[0].toUpperCase() + field.slice(1);
}

function readAppearance(version: Version) {
  const saved = { ...defaults[version] };
  try {
    const read = (field: keyof Appearance) => localStorage.getItem(storageKey(version, field));
    const accent = read('accentColor') ?? (version === 'resume' && localStorage.getItem('siteAccentColor'));
    const color = read('bgColor');
    const style = read('bgStyle');
    const theme = read('theme');
    if (accent && /^#[0-9a-f]{6}$/i.test(accent)) saved.accentColor = accent;
    if (color && /^#[0-9a-f]{6}$/i.test(color)) saved.bgColor = color;
    if (theme === 'light' || theme === 'dark') saved.theme = theme;
    saved.bgStyle = backgroundStyles.find(name => name === style) ?? saved.bgStyle;
    saved.fontFamily = read('fontFamily') || saved.fontFamily;
    if (version === 'resume') {
      const transform = read('textTransform');
      if (transform === 'uppercase' || transform === 'lowercase') saved.textTransform = transform;
    }
  } catch {
    // Storage can be denied even when reading it.
  }
  return saved;
}

export function useArchiveAppearance(version: Version) {
  const [appearance, setAppearance] = useState(defaults[version]);
  const { theme, accentColor } = appearance;

  useEffect(() => setAppearance(readAppearance(version)), [version]);

  const update = useCallback((patch: Partial<Appearance>) => {
    setAppearance(current => ({ ...current, ...patch }));
    try {
      for (const [field, value] of Object.entries(patch)) {
        localStorage.setItem(storageKey(version, field), value);
      }
    } catch {
      // Changes still apply to this page without persistent storage.
    }
  }, [version]);

  const reset = useCallback(() => update(defaults[version]), [update, version]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme === 'dark');
    if (version === 'resume') root.style.colorScheme = theme;
    root.style.setProperty('--accent-color', accentColor);
    const rgb = [1, 3, 5].map(i => parseInt(accentColor.slice(i, i + 2), 16));
    root.style.setProperty('--accent-color-rgb', rgb.join(', '));
  }, [accentColor, theme, version]);

  return { appearance, update, reset };
}
