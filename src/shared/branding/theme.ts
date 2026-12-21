/**
 * System color. The Tailwind `primary` palette reads CSS variables (see index.css), so one base color
 * re-tints the whole interface at runtime. Pure module: no React, no API.
 */
export const DEFAULT_BRAND_COLOR = '#08883d';
const STORAGE_KEY = 'agromax.brandColor';
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
/** Default palette (the original Agromax green), used by documents when no color is chosen. */
const DEFAULT_PALETTE: Record<number, string> = {
  50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80', 500: '#22c55e',
  600: '#08883d', 700: '#087333', 800: '#126a32', 900: '#183d2b', 950: '#0f281d',
};
// Share of the base color mixed with white (light shades) or black (dark shades).
const TINT: Record<number, number> = { 50: 0.07, 100: 0.14, 200: 0.28, 300: 0.45, 400: 0.65, 500: 0.85 };
const SHADE: Record<number, number> = { 700: 0.15, 800: 0.3, 900: 0.5, 950: 0.65 };

let current: string | null = null;

const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

export function brandPalette(color: string | null = current): Record<number, string> {
  if (!isHex(color) || color.toLowerCase() === DEFAULT_BRAND_COLOR) return { ...DEFAULT_PALETTE };
  const base = toRgb(color);
  return Object.fromEntries(SHADES.map((shade) => {
    if (shade === 600) return [shade, color.toLowerCase()];
    if (TINT[shade] !== undefined) return [shade, toHex(base.map((c) => 255 + (c - 255) * TINT[shade]))];
    return [shade, toHex(base.map((c) => c * (1 - SHADE[shade])))];
  }));
}

/** Contrast of white text on the color (WCAG). The server rejects colors under 4.5. */
export function contrastWithWhite(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
export const MIN_BRAND_CONTRAST = 4.5;

/** Colors for PDFs: main fill, dark text and light fills. */
export function documentColors() {
  const palette = brandPalette();
  return { main: palette[600], dark: palette[900], light: palette[100], lighter: palette[50] };
}

export function currentBrandColor() { return current || DEFAULT_BRAND_COLOR; }

/** Tints the interface. `null` returns to the default green. Remembered on this device to avoid a flash on reload. */
export function applyBrandColor(color: string | null) {
  current = isHex(color) ? color.toLowerCase() : null;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const palette = brandPalette(current);
  for (const shade of SHADES) {
    if (current) root.style.setProperty(`--primary-${shade}`, toRgb(palette[shade]).join(' '));
    else root.style.removeProperty(`--primary-${shade}`);
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette[600]);
  try {
    if (current) localStorage.setItem(STORAGE_KEY, current); else localStorage.removeItem(STORAGE_KEY);
  } catch { /* private mode */ }
}

export function applyRememberedBrandColor() {
  try { applyBrandColor(localStorage.getItem(STORAGE_KEY)); } catch { /* private mode */ }
}
