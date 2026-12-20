import type { ImageEditPlan } from '../../../src/types/rahbar.ts';

export const DEFAULT_IMAGE_EDIT_PLAN: ImageEditPlan = {
  summary: 'Balanced enhancement applied.',
  brightness: 1,
  contrast: 1,
  saturate: 1,
  hueRotate: 0,
  sepia: 0,
  grayscale: 0,
  blur: 0,
  warmth: 0,
  vignette: 0,
  tintColor: null,
  tintOpacity: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  cropAspect: 'original',
  overlayText: null,
  overlayPosition: 'bottom',
  overlayColor: '#FFFFFF',
  overlayStyle: 'clean',
  borderRadius: 0,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

function normalizeRotation(value: unknown): 0 | 90 | 180 | 270 {
  const n = Math.round(Number(value) || 0);
  const mod = ((n % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

function normalizeAspect(value: unknown): ImageEditPlan['cropAspect'] {
  if (value === '1:1' || value === '16:9' || value === '9:16' || value === '4:5') {
    return value;
  }
  return 'original';
}

function normalizeOverlayPosition(value: unknown): ImageEditPlan['overlayPosition'] {
  if (value === 'top' || value === 'center' || value === 'bottom') {
    return value;
  }
  return 'bottom';
}

function normalizeOverlayStyle(value: unknown): ImageEditPlan['overlayStyle'] {
  if (value === 'clean' || value === 'banner' || value === 'glow') {
    return value;
  }
  return 'clean';
}

export function sanitizeImageEditPlan(raw: unknown): ImageEditPlan {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const overlayTextRaw = typeof input.overlayText === 'string' ? input.overlayText.trim() : '';

  return {
    summary:
      typeof input.summary === 'string' && input.summary.trim()
        ? input.summary.trim().slice(0, 260)
        : DEFAULT_IMAGE_EDIT_PLAN.summary,
    brightness: Number(clampNumber(input.brightness, 0.3, 2.0, 1).toFixed(2)),
    contrast: Number(clampNumber(input.contrast, 0.3, 2.0, 1).toFixed(2)),
    saturate: Number(clampNumber(input.saturate, 0, 2.5, 1).toFixed(2)),
    hueRotate: Math.round(clampNumber(input.hueRotate, -180, 180, 0)),
    sepia: Number(clampNumber(input.sepia, 0, 1, 0).toFixed(2)),
    grayscale: Number(clampNumber(input.grayscale, 0, 1, 0).toFixed(2)),
    blur: Number(clampNumber(input.blur, 0, 12, 0).toFixed(1)),
    warmth: Number(clampNumber(input.warmth, -1, 1, 0).toFixed(2)),
    vignette: Number(clampNumber(input.vignette, 0, 1, 0).toFixed(2)),
    tintColor: normalizeHexColor(input.tintColor),
    tintOpacity: Number(clampNumber(input.tintOpacity, 0, 0.65, 0).toFixed(2)),
    rotation: normalizeRotation(input.rotation),
    flipH: Boolean(input.flipH),
    flipV: Boolean(input.flipV),
    cropAspect: normalizeAspect(input.cropAspect),
    overlayText: overlayTextRaw ? overlayTextRaw.slice(0, 120) : null,
    overlayPosition: normalizeOverlayPosition(input.overlayPosition),
    overlayColor: normalizeHexColor(input.overlayColor) || '#FFFFFF',
    overlayStyle: normalizeOverlayStyle(input.overlayStyle),
    borderRadius: Math.round(clampNumber(input.borderRadius, 0, 80, 0)),
  };
}

export function formatEditPlanBrief(plan: ImageEditPlan, modelUsed: string, prompt: string): string {
  const adjustments: string[] = [];
  if (plan.brightness !== 1) adjustments.push(`Brightness ${Math.round(plan.brightness * 100)}%`);
  if (plan.contrast !== 1) adjustments.push(`Contrast ${Math.round(plan.contrast * 100)}%`);
  if (plan.saturate !== 1) adjustments.push(`Saturation ${Math.round(plan.saturate * 100)}%`);
  if (plan.warmth !== 0) {
    adjustments.push(plan.warmth > 0 ? `Warm tone +${Math.round(plan.warmth * 100)}%` : `Cool tone ${Math.round(plan.warmth * 100)}%`);
  }
  if (plan.hueRotate !== 0) adjustments.push(`Hue ${plan.hueRotate}°`);
  if (plan.grayscale > 0) adjustments.push(`Grayscale ${Math.round(plan.grayscale * 100)}%`);
  if (plan.sepia > 0) adjustments.push(`Sepia ${Math.round(plan.sepia * 100)}%`);
  if (plan.blur > 0) adjustments.push(`Soft blur ${plan.blur}px`);
  if (plan.vignette > 0) adjustments.push(`Vignette ${Math.round(plan.vignette * 100)}%`);
  if (plan.tintColor && plan.tintOpacity > 0) {
    adjustments.push(`Tint ${plan.tintColor} (${Math.round(plan.tintOpacity * 100)}%)`);
  }
  if (plan.rotation !== 0) adjustments.push(`Rotate ${plan.rotation}°`);
  if (plan.flipH) adjustments.push('Flip horizontal');
  if (plan.flipV) adjustments.push('Flip vertical');
  if (plan.cropAspect !== 'original') adjustments.push(`Crop ${plan.cropAspect}`);
  if (plan.borderRadius > 0) adjustments.push(`Rounded corners ${plan.borderRadius}px`);
  if (plan.overlayText) adjustments.push(`Text overlay "${plan.overlayText}"`);

  const detailsLine =
    adjustments.length > 0 ? adjustments.join(' · ') : 'Balanced subtle refinement';

  return `**Edit Mode:** Photo Edit (Original preserved for Before / After comparison)  \n**Engine:** \`${modelUsed}\`  \n**Prompt:** ${prompt}  \n\n**Applied Adjustments:** ${detailsLine}\n\n> ${plan.summary}`;
}
