/** Text size of the interface on this device. Tailwind sizes are in rem, so the root font size scales everything. */
export const UI_SCALES = [100, 110, 125] as const;
export type UiScale = (typeof UI_SCALES)[number];
const STORAGE_KEY = 'agromax.uiScale';

export function currentUiScale(): UiScale {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return (UI_SCALES as readonly number[]).includes(stored) ? (stored as UiScale) : 100;
  } catch { return 100; }
}

export function applyUiScale(scale: UiScale) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.fontSize = scale === 100 ? '' : `${scale}%`;
  try { if (scale === 100) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, String(scale)); } catch { /* private mode */ }
}

export function applyRememberedUiScale() { applyUiScale(currentUiScale()); }
