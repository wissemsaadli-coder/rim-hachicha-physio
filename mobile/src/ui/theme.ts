import type { BrandColor } from '@shared/types';

interface Brand {
  50: string;
  100: string;
  200: string;
  600: string;
  700: string;
  800: string;
  900: string;
}

/** The colour themes a clinic can choose, the same as client/src/index.css. */
export const BRANDS: Record<BrandColor, Brand> = {
  teal: { 50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a' },
  blue: { 50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af', 900: '#1e3a8a' },
  indigo: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81' },
  violet: { 50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95' },
  rose: { 50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 600: '#e11d48', 700: '#be123c', 800: '#9f1239', 900: '#881337' },
  green: { 50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 600: '#16a34a', 700: '#15803d', 800: '#166534', 900: '#14532d' },
};

export const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  line: '#e2e8f0',
  soft: '#f1f5f9',
  text: '#0f172a',
  body: '#334155',
  muted: '#64748b',
  faint: '#94a3b8',
  red: '#b91c1c',
  redBg: '#fef2f2',
  green: '#047857',
  greenBg: '#ecfdf5',
  amber: '#92400e',
  amberBg: '#fffbeb',
  amberLine: '#fcd34d',
};
