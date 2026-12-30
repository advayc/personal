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

export function archiveBackgrounds(version: Version): Record<BgStyle, { image: string; size?: string }> {
  const color = (site: number, resume: number) => `rgba(var(--accent-color-rgb),${version === 'site' ? site : resume})`;
  const grid = color(0.06, 0.07);
  const stripes = color(0.07, 0.08);
  const crosshatch = color(0.05, 0.06);
  const polka = color(0.1, 0.12);
  const diamond = color(0.04, 0.05);
  return {
    grid: {
      image: `linear-gradient(${grid} 1px, transparent 1px), linear-gradient(90deg, ${grid} 1px, transparent 1px)`,
      size: '40px 40px',
    },
    dots: {
      image: `radial-gradient(circle at 1px 1px, ${color(0.16, 0.17)} 1px, transparent 0)`,
      size: '26px 26px',
    },
    stripes: {
      image: `repeating-linear-gradient(-45deg, transparent, transparent 12px, ${stripes} 12px, ${stripes} 13px)`,
    },
    crosshatch: {
      image: `repeating-linear-gradient(0deg, transparent, transparent 12px, ${crosshatch} 12px, ${crosshatch} 13px), repeating-linear-gradient(90deg, transparent, transparent 12px, ${crosshatch} 12px, ${crosshatch} 13px)`,
    },
    polka: {
      image: `radial-gradient(circle at 30% 30%, ${polka} 2px, transparent 2px), radial-gradient(circle at 80% 80%, ${polka} 2px, transparent 2px)`,
      size: '30px 30px',
    },
    diamond: {
      image: `repeating-linear-gradient(45deg, transparent, transparent 16px, ${diamond} 16px, ${diamond} 17px), repeating-linear-gradient(-45deg, transparent, transparent 16px, ${diamond} 16px, ${diamond} 17px)`,
    },
    none: { image: 'none' },
  };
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
