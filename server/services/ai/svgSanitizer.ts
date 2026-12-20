/**
 * Pure SVG extractor & sanitizer for AI-generated vector illustrations.
 * Strips executable elements, event handlers, and external URLs so SVGs
 * are safe to store, serve with strict headers, and preview inside <img>.
 */

const FORBIDDEN_TAG_BLOCKS = [
  /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,
  /<script\b[^>]*\/\s*>/gi,
  /<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi,
  /<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi,
  /<object\b[^>]*>[\s\S]*?<\/object\s*>/gi,
  /<embed\b[^>]*>[\s\S]*?<\/embed\s*>/gi,
  /<embed\b[^>]*\/\s*>/gi,
  /<link\b[^>]*\/?>/gi,
  /<meta\b[^>]*\/?>/gi,
];

export function extractAndSanitizeSvg(rawOutput: string): string | null {
  if (!rawOutput || typeof rawOutput !== 'string') return null;

  // Strip markdown fences if present
  const unwrapped = rawOutput
    .replace(/```(?:svg|xml|html)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const match = unwrapped.match(/<svg\b[\s\S]*?<\/svg\s*>/i);
  if (!match) return null;

  let svg = match[0];

  // Remove dangerous element blocks
  for (const pattern of FORBIDDEN_TAG_BLOCKS) {
    svg = svg.replace(pattern, '');
  }

  // Neutralize CSS @import / url(http...) inside <style> blocks
  svg = svg.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_full, css: string) => {
    const cleanCss = css
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/url\s*\(\s*['"]?\s*(?:https?:|javascript:|data:)[^)]*\)/gi, 'none');
    return `<style>${cleanCss}</style>`;
  });

  // Remove inline on* event handler attributes (quoted or unquoted)
  svg = svg.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip unsafe href / xlink:href / src attributes (allow internal #fragment refs only)
  svg = svg.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_full, dq?: string, sq?: string, uq?: string) => {
      const value = (dq ?? sq ?? uq ?? '').trim();
      if (value.startsWith('#')) {
        return ` href="${value}"`;
      }
      return '';
    }
  );

  // Remove external url(...) references in attributes
  svg = svg.replace(
    /url\s*\(\s*['"]?\s*(?!#)[^)]*\)/gi,
    'none'
  );

  // Ensure root <svg> has xmlns and viewBox
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs;
    if (!/\bxmlns\s*=/i.test(nextAttrs)) {
      nextAttrs = ` xmlns="http://www.w3.org/2000/svg"${nextAttrs}`;
    }
    if (!/\bviewBox\s*=/i.test(nextAttrs)) {
      nextAttrs = `${nextAttrs} viewBox="0 0 800 800"`;
    }
    return `<svg${nextAttrs}>`;
  });

  // Basic sanity check: must still contain at least one drawing element
  if (!/<(?:path|circle|ellipse|rect|polygon|polyline|line|g|text)\b/i.test(svg)) {
    return null;
  }

  return svg;
}
