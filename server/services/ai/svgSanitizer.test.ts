import test from 'node:test';
import assert from 'node:assert/strict';
import { extractAndSanitizeSvg } from './svgSanitizer';

test('extractAndSanitizeSvg unwraps markdown SVG and preserves valid vector shapes', () => {
  const raw = 'Here is your tree:\n```svg\n<svg viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f172a"/><circle cx="256" cy="200" r="100" fill="#22c55e"/></svg>\n```';
  const clean = extractAndSanitizeSvg(raw);
  assert.ok(clean);
  assert.match(clean, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(clean, /<circle cx="256"/);
});

test('extractAndSanitizeSvg strips script, foreignObject, on* handlers, and external hrefs', () => {
  const raw = `<svg viewBox="0 0 100 100" onload="alert(1)">
    <script>alert('xss')</script>
    <foreignObject><div>evil</div></foreignObject>
    <defs><linearGradient id="g1"></linearGradient></defs>
    <a href="javascript:alert(1)"><circle cx="50" cy="50" r="40" fill="url(#g1)" onclick="bad()"/></a>
    <use href="#ok" />
    <image href="https://evil.example/a.png" />
  </svg>`;
  const clean = extractAndSanitizeSvg(raw);
  assert.ok(clean);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /foreignObject/i);
  assert.doesNotMatch(clean, /onload=/i);
  assert.doesNotMatch(clean, /onclick=/i);
  assert.doesNotMatch(clean, /javascript:/i);
  assert.doesNotMatch(clean, /evil\.example/i);
  assert.match(clean, /href="#ok"/);
  assert.match(clean, /url\(#g1\)/);
});

test('extractAndSanitizeSvg returns null when no SVG or drawable element exists', () => {
  assert.equal(extractAndSanitizeSvg('Just plain text'), null);
  assert.equal(extractAndSanitizeSvg('<svg></svg>'), null);
});
