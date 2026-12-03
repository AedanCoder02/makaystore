/**
 * Studio brand colors and per-page color/typography overrides, turned into CSS.
 * Used by MarketingApplier on the live site; the Studio preview reaches it
 * through the same path (unsaved settings are posted into SiteContentProvider).
 *
 * Every value is validated here because the result is written into a <style>
 * tag: colors must be hex, options must be known ids, font names plain text.
 */

/** Global brand palette keys (stored as-is in the settings blob). */
export const BRAND_COLOR_KEYS = [
  '--makay-peachy-rose', '--makay-soft-coral', '--makay-sand-cream', '--makay-premium-cream',
  '--makay-ocean-teal', '--makay-warm-gold', '--makay-dark-navy', '--makay-mauve',
] as const;

/** Per-page color override key -> CSS variable it sets. */
export const PAGE_COLOR_VARS: Record<string, string> = {
  bg:        '--makay-premium-cream',
  sectionBg: '--makay-sand-cream',
  primary:   '--makay-peachy-rose',
  text:      '--makay-dark-navy',
  muted:     '--makay-mauve',
};

export const FONT_OPTIONS = [
  { id: 'playfair',   label: 'Playfair Display', value: "var(--font-playfair-display), 'Playfair Display', Georgia, serif" },
  { id: 'montserrat', label: 'Montserrat',       value: "var(--font-montserrat), 'Montserrat', sans-serif" },
  { id: 'georgia',    label: 'Georgia',          value: "Georgia, 'Times New Roman', serif" },
  { id: 'system',     label: 'System UI',        value: 'system-ui, -apple-system, sans-serif' },
  { id: 'custom',     label: 'Google Font…',     value: '' },
];
export const SCALE_OPTIONS = [
  { id: 'xs', label: 'XS', value: '0.82' }, { id: 'sm', label: 'SM', value: '0.92' }, { id: 'md', label: 'MD', value: '1' },
  { id: 'lg', label: 'LG', value: '1.12' }, { id: 'xl', label: 'XL', value: '1.28' },
];
/** Body size scales the root font size, so all rem-based text on the page follows. */
export const BODY_SIZE_OPTIONS = [
  { id: 'sm', label: 'Small', value: '93.75%' }, { id: 'md', label: 'Medium', value: '100%' }, { id: 'lg', label: 'Large', value: '106.25%' },
];
export const LETTER_SPACING_OPTIONS = [
  { id: 'tight', label: 'Tight', value: '-0.01em' }, { id: 'normal', label: 'Normal', value: '0.02em' }, { id: 'wide', label: 'Wide', value: '0.08em' },
];
/** The value each typography control has when nothing is saved. */
export const TYPOGRAPHY_DEFAULTS: Record<string, string> = {
  headingFont: 'playfair', headingScale: 'md', bodySize: 'md', letterSpacing: 'normal',
};

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const isHex = (v: string | undefined): v is string => !!v && HEX.test(v);
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/;
export const isFontName = (v: string | undefined): v is string => !!v && FONT_NAME.test(v.trim());

export function googleFontHref(name: string) {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name.trim()).replace(/%20/g, '+')}:wght@400;600;700&display=swap`;
}

/** Pages whose color/typography overrides exist, by URL. */
export function resolvePageId(pathname: string): string | null {
  if (pathname === '/') return 'home';
  if (pathname === '/products') return 'products';
  if (pathname.startsWith('/products/')) return 'product-detail';
  if (pathname === '/checkout' || pathname === '/cart') return 'checkout';
  return null;
}

type Getter = (key: string) => string | undefined;
const pick = (opts: { id: string; value: string }[], id: string | undefined) => opts.find(o => o.id === id)?.value;

export function buildSiteCss(get: Getter, pageId: string | null): { css: string; fonts: string[] } {
  const vars: string[] = [];
  const rules: string[] = [];
  const fonts: string[] = [];

  for (const k of BRAND_COLOR_KEYS) {
    const v = get(k);
    if (isHex(v)) vars.push(`${k}:${v}`);
  }

  if (pageId) {
    const p = (k: string) => get(`page:${pageId}:${k}`);
    for (const [key, cssVar] of Object.entries(PAGE_COLOR_VARS)) {
      const v = p(`colors:${key}`);
      if (isHex(v)) vars.push(`${cssVar}:${v}`);
    }

    const fontId = p('typography:headingFont');
    let font: string | undefined;
    if (fontId === 'custom') {
      const name = p('typography:headingFontCustomName');
      if (isFontName(name)) { font = `'${name.trim()}', ${FONT_OPTIONS[0].value}`; fonts.push(googleFontHref(name)); }
    } else if (fontId && fontId !== TYPOGRAPHY_DEFAULTS.headingFont) {
      font = pick(FONT_OPTIONS, fontId);
    }
    if (font) {
      vars.push(`--mkt-heading-font:${font}`);
      // Most headings set their font inline; an override has to win over that.
      rules.push(`html:root :is(h1,h2,h3,h4,h5,h6){font-family:var(--mkt-heading-font)!important}`);
    }

    const scale = pick(SCALE_OPTIONS, p('typography:headingScale'));
    if (scale && scale !== '1') rules.push(`html:root :is(h1,h2,h3,h4,h5,h6){zoom:${scale}}`);

    const body = pick(BODY_SIZE_OPTIONS, p('typography:bodySize'));
    if (body && body !== '100%') rules.push(`html:root{font-size:${body}}`);

    const tracking = pick(LETTER_SPACING_OPTIONS, p('typography:letterSpacing'));
    if (tracking) vars.push(`--mkt-letter-spacing:${tracking}`);
  }

  const css = [vars.length ? `html:root{${vars.join(';')}}` : '', ...rules].filter(Boolean).join('\n');
  return { css, fonts };
}
