import type { ImageEditPlan } from '../types/rahbar';

function parseAspectRatio(aspect: ImageEditPlan['cropAspect']): number | null {
  switch (aspect) {
    case '1:1':
      return 1;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '4:5':
      return 4 / 5;
    default:
      return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded image for editing.'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r);
  ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h);
  ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
}

/**
 * Renders a real high-resolution PNG from a source image data/blob URL + Gemini ImageEditPlan.
 */
export async function renderEditedImageToPngDataUrl(
  sourceUrl: string,
  plan: ImageEditPlan,
  maxDimension = 1600
): Promise<string> {
  const img = await loadImage(sourceUrl);
  const srcW = img.naturalWidth || 1024;
  const srcH = img.naturalHeight || 1024;

  // Step 1: Compute rotation & crop dimensions
  const isRotatedQuarter = plan.rotation === 90 || plan.rotation === 270;
  const baseW = isRotatedQuarter ? srcH : srcW;
  const baseH = isRotatedQuarter ? srcW : srcH;

  let drawW = baseW;
  let drawH = baseH;
  const desiredAspect = parseAspectRatio(plan.cropAspect);
  if (desiredAspect !== null) {
    const currentAspect = baseW / baseH;
    if (currentAspect > desiredAspect) {
      drawW = Math.round(baseH * desiredAspect);
    } else {
      drawH = Math.round(baseW / desiredAspect);
    }
  }

  const scale = Math.min(1, maxDimension / Math.max(drawW, drawH));
  const outW = Math.max(1, Math.round(drawW * scale));
  const outH = Math.max(1, Math.round(drawH * scale));

  // Intermediate rotated/flipped canvas
  const temp = document.createElement('canvas');
  temp.width = Math.max(1, Math.round(baseW * scale));
  temp.height = Math.max(1, Math.round(baseH * scale));
  const tctx = temp.getContext('2d');
  if (!tctx) throw new Error('Canvas 2D context unavailable.');

  tctx.filter = [
    `brightness(${plan.brightness})`,
    `contrast(${plan.contrast})`,
    `saturate(${plan.saturate})`,
    `hue-rotate(${plan.hueRotate}deg)`,
    `sepia(${plan.sepia})`,
    `grayscale(${plan.grayscale})`,
    plan.blur > 0 ? `blur(${(plan.blur * scale).toFixed(1)}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');

  tctx.save();
  tctx.translate(temp.width / 2, temp.height / 2);
  tctx.rotate((plan.rotation * Math.PI) / 180);
  tctx.scale(plan.flipH ? -1 : 1, plan.flipV ? -1 : 1);
  tctx.drawImage(
    img,
    (-srcW * scale) / 2,
    (-srcH * scale) / 2,
    srcW * scale,
    srcH * scale
  );
  tctx.restore();

  // Final cropped output canvas
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (plan.borderRadius > 0) {
    drawRoundedRectPath(ctx, outW, outH, plan.borderRadius * (outW / 800));
    ctx.clip();
  }

  const sx = Math.max(0, (temp.width - outW) / 2);
  const sy = Math.max(0, (temp.height - outH) / 2);
  ctx.drawImage(temp, sx, sy, outW, outH, 0, 0, outW, outH);

  // Warmth / Coolness grading overlay
  if (plan.warmth > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(255, 165, 65, ${(plan.warmth * 0.55).toFixed(2)})`;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  } else if (plan.warmth < 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(75, 155, 255, ${(Math.abs(plan.warmth) * 0.55).toFixed(2)})`;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Optional color tint overlay
  if (plan.tintColor && plan.tintOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = plan.tintOpacity;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = plan.tintColor;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Optional vignette
  if (plan.vignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.25,
      outW / 2,
      outH / 2,
      Math.max(outW, outH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(plan.vignette * 0.78).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Optional crisp text overlay
  if (plan.overlayText) {
    ctx.save();
    const fontSize = Math.max(22, Math.round(Math.min(outW, outH) * 0.068));
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const y =
      plan.overlayPosition === 'top'
        ? Math.max(fontSize * 1.15, outH * 0.12)
        : plan.overlayPosition === 'center'
          ? outH / 2
          : Math.min(outH - fontSize * 1.15, outH * 0.88);

    const metrics = ctx.measureText(plan.overlayText);
    const padX = fontSize * 0.55;
    const padY = fontSize * 0.35;
    const boxW = Math.min(outW * 0.9, metrics.width + padX * 2);
    const boxH = fontSize + padY * 2;

    if (plan.overlayStyle === 'banner') {
      ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
      ctx.fillRect(0, y - boxH / 2, outW, boxH);
    } else if (plan.overlayStyle === 'glow') {
      ctx.shadowColor = plan.overlayColor;
      ctx.shadowBlur = fontSize * 0.45;
      ctx.strokeStyle = 'rgba(7, 11, 20, 0.52)';
      ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.08));
      ctx.lineJoin = 'round';
      ctx.strokeText(plan.overlayText, outW / 2, y, outW * 0.88);
    } else {
      ctx.fillStyle = 'rgba(7, 11, 20, 0.5)';
      ctx.beginPath();
      const bx = (outW - boxW) / 2;
      const by = y - boxH / 2;
      const br = 12;
      ctx.moveTo(bx + br, by);
      ctx.lineTo(bx + boxW - br, by);
      ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + br);
      ctx.lineTo(bx + boxW, by + boxH - br);
      ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - br, by + boxH);
      ctx.lineTo(bx + br, by + boxH);
      ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - br);
      ctx.lineTo(bx, by + br);
      ctx.quadraticCurveTo(bx, by, bx + br, by);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = plan.overlayColor;
    ctx.fillText(plan.overlayText, outW / 2, y, outW * 0.88);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
