import { buildSiteCss, resolvePageId } from '@/lib/pageStyle';
import { canEditStudio } from '@/lib/studioAccess';

const getter = (s: Record<string, string>) => (k: string) => (s[k] ? s[k] : undefined);

describe('buildSiteCss', () => {
  it('applies brand colors and the page overrides of the current page only', () => {
    const { css } = buildSiteCss(getter({
      '--makay-peachy-rose': '#112233',
      'page:home:colors:primary': '#445566',
      'page:products:colors:primary': '#778899',
    }), 'home');
    expect(css).toContain('--makay-peachy-rose:#112233');
    expect(css).toContain('--makay-peachy-rose:#445566');
    expect(css).not.toContain('#778899');
  });

  it('drops values that are not valid colors or known options (no CSS/HTML injection)', () => {
    const { css, fonts } = buildSiteCss(getter({
      '--makay-mauve': 'red}</style><script>alert(1)</script>',
      'page:home:colors:bg': '#12',
      'page:home:typography:headingScale': '9}',
      'page:home:typography:headingFont': 'custom',
      'page:home:typography:headingFontCustomName': "Lato'; }",
    }), 'home');
    expect(css).toBe('');
    expect(fonts).toEqual([]);
  });

  it('turns typography choices into rules that beat inline heading styles', () => {
    const { css, fonts } = buildSiteCss(getter({
      'page:products:typography:headingFont': 'custom',
      'page:products:typography:headingFontCustomName': 'Lato',
      'page:products:typography:headingScale': 'lg',
      'page:products:typography:bodySize': 'sm',
      'page:products:typography:letterSpacing': 'wide',
    }), 'products');
    expect(css).toContain("--mkt-heading-font:'Lato'");
    expect(css).toContain('font-family:var(--mkt-heading-font)!important');
    expect(css).toContain('zoom:1.12');
    expect(css).toContain('font-size:93.75%');
    expect(css).toContain('--mkt-letter-spacing:0.08em');
    expect(fonts[0]).toContain('family=Lato');
  });

  it('emits nothing for default typography', () => {
    const { css } = buildSiteCss(getter({
      'page:home:typography:headingFont': 'playfair',
      'page:home:typography:headingScale': 'md',
      'page:home:typography:bodySize': 'md',
    }), 'home');
    expect(css).toBe('');
  });

  it('maps URLs to Studio pages', () => {
    expect(resolvePageId('/')).toBe('home');
    expect(resolvePageId('/products/membership-gold')).toBe('product-detail');
    expect(resolvePageId('/checkout')).toBe('checkout');
    expect(resolvePageId('/seller/studio')).toBeNull();
  });
});

describe('canEditStudio', () => {
  it('allows admins (role or roles[]) and staff granted studio', () => {
    expect(canEditStudio({ role: 'admin' })).toBe(true);
    expect(canEditStudio({ role: 'seller', roles: ['admin'] })).toBe(true);
    expect(canEditStudio({ role: 'seller', permissions: ['studio'] })).toBe(true);
  });
  it('rejects staff without the grant and customers with it', () => {
    expect(canEditStudio({ role: 'seller' })).toBe(false);
    expect(canEditStudio({ role: 'customer', permissions: ['studio'] })).toBe(false);
    expect(canEditStudio(undefined)).toBe(false);
  });
});
