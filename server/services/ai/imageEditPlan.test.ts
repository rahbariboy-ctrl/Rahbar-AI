import assert from 'node:assert/strict';
import test from 'node:test';
import { formatEditPlanBrief, sanitizeImageEditPlan } from './imageEditPlan.ts';

test('sanitizeImageEditPlan clamps out-of-range values and normalizes hex/enums', () => {
  const plan = sanitizeImageEditPlan({
    summary: '  Warm golden sunset mood  ',
    brightness: 9.9,
    contrast: 0.01,
    saturate: 1.4,
    hueRotate: -400,
    warmth: 2,
    tintColor: '#f80',
    tintOpacity: 0.9,
    rotation: 450,
    cropAspect: '16:9',
    overlayText: '  Hello World  ',
    overlayColor: 'invalid-color',
    overlayPosition: 'top',
    overlayStyle: 'banner',
    borderRadius: 120,
  });

  assert.equal(plan.summary, 'Warm golden sunset mood');
  assert.equal(plan.brightness, 2);
  assert.equal(plan.contrast, 0.3);
  assert.equal(plan.saturate, 1.4);
  assert.equal(plan.hueRotate, -180);
  assert.equal(plan.warmth, 1);
  assert.equal(plan.tintColor, '#FF8800');
  assert.equal(plan.tintOpacity, 0.65);
  assert.equal(plan.rotation, 90);
  assert.equal(plan.cropAspect, '16:9');
  assert.equal(plan.overlayText, 'Hello World');
  assert.equal(plan.overlayColor, '#FFFFFF');
  assert.equal(plan.overlayPosition, 'top');
  assert.equal(plan.overlayStyle, 'banner');
  assert.equal(plan.borderRadius, 80);
});

test('sanitizeImageEditPlan falls back cleanly for invalid input', () => {
  const plan = sanitizeImageEditPlan(null);
  assert.equal(plan.brightness, 1);
  assert.equal(plan.contrast, 1);
  assert.equal(plan.cropAspect, 'original');
  assert.equal(plan.overlayText, null);
  assert.equal(plan.tintColor, null);
});

test('formatEditPlanBrief lists applied adjustments clearly', () => {
  const plan = sanitizeImageEditPlan({
    summary: 'Converted to crisp monochrome portrait.',
    grayscale: 1,
    contrast: 1.25,
    vignette: 0.4,
    overlayText: 'RAHBAR',
  });
  const md = formatEditPlanBrief(plan, 'gemini-helium', 'Make it black and white');
  assert.match(md, /Grayscale 100%/);
  assert.match(md, /Contrast 125%/);
  assert.match(md, /Vignette 40%/);
  assert.match(md, /RAHBAR/);
});
