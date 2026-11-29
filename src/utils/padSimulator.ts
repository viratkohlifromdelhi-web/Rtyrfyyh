/**
 * Pure helpers for the owner-only `?pad_sim=1` Redmi Pad 2 Pro phone simulator.
 * Zero side effects; never alters normal app visits.
 */

export type PadSimPresetId =
  | 'chrome-portrait'
  | 'chrome-landscape'
  | 'ig-landscape'
  | 'pwa-portrait'
  | 'pwa-landscape';

export interface PadSimPreset {
  id: PadSimPresetId;
  label: string;
  description: string;
  width: number;
  height: number;
  previewPwa?: boolean;
}

export const PAD_SIM_PRESETS: readonly PadSimPreset[] = [
  {
    id: 'chrome-portrait',
    label: 'Portrait 800×1138',
    description: 'Chrome Portrait',
    width: 800,
    height: 1138,
    previewPwa: false,
  },
  {
    id: 'chrome-landscape',
    label: 'Landscape 1280×658',
    description: 'Chrome Landscape',
    width: 1280,
    height: 658,
    previewPwa: false,
  },
  {
    id: 'ig-landscape',
    label: 'IG 1280×706',
    description: 'Instagram Landscape',
    width: 1280,
    height: 706,
    previewPwa: false,
  },
  {
    id: 'pwa-portrait',
    label: 'PWA 800×1234',
    description: 'Standalone PWA Portrait',
    width: 800,
    height: 1234,
    previewPwa: true,
  },
  {
    id: 'pwa-landscape',
    label: 'PWA 1280×765',
    description: 'Standalone PWA Landscape',
    width: 1280,
    height: 765,
    previewPwa: true,
  },
] as const;

/**
 * Activates ONLY when `?pad_sim=1` is present in the URL search string
 * AND the page is loaded in the top-level window (never inside an iframe).
 */
export function isPadSimulatorActive(search: string, isTopWindow: boolean): boolean {
  if (!isTopWindow || !search) return false;
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(normalized);
    return params.get('pad_sim') === '1';
  } catch {
    return /(?:^|[?&])pad_sim=1(?:&|$)/.test(search);
  }
}

/**
 * Builds the inner iframe URL (`/?preview_pad=1`, plus `&preview_pwa=1` for
 * standalone PWA presets, preserving any extra QA params like `autostart=1`
 * while stripping `pad_sim` so recursion is impossible).
 */
export function buildSimulatorIframeSrc(
  search: string,
  options?: { previewPwa?: boolean },
): string {
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(normalized);
    params.delete('pad_sim');
    params.set('preview_pad', '1');
    if (options?.previewPwa) {
      params.set('preview_pwa', '1');
    } else {
      params.delete('preview_pwa');
    }
    return `/?${params.toString()}`;
  } catch {
    return options?.previewPwa ? '/?preview_pad=1&preview_pwa=1' : '/?preview_pad=1';
  }
}

export interface SimulatorScaleInput {
  viewportWidth: number;
  viewportHeight: number;
  topBarHeight: number;
  framePaddingX: number;
  framePaddingY: number;
  targetWidth: number;
  targetHeight: number;
}

export interface SimulatorScaleResult {
  scale: number;
  scaledWidth: number;
  scaledHeight: number;
}

/**
 * Calculates an exact uniform `transform: scale(...)` factor so the full
 * tablet pixel viewport fits live inside any phone screen with zero horizontal
 * or vertical cutoff.
 */
export function calculateSimulatorScale(input: SimulatorScaleInput): SimulatorScaleResult {
  const safeTargetW = Math.max(1, Number(input.targetWidth) || 800);
  const safeTargetH = Math.max(1, Number(input.targetHeight) || 1138);
  const availW = Math.max(120, (Number(input.viewportWidth) || 360) - input.framePaddingX * 2);
  const availH = Math.max(
    120,
    (Number(input.viewportHeight) || 640) - input.topBarHeight - input.framePaddingY * 2,
  );

  const rawScale = Math.min(availW / safeTargetW, availH / safeTargetH, 1);
  const scale = Number(Math.max(0.1, rawScale).toFixed(4));

  return {
    scale,
    scaledWidth: Math.floor(safeTargetW * scale),
    scaledHeight: Math.floor(safeTargetH * scale),
  };
}
