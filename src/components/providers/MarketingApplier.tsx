'use client';

import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useSiteContent } from '@/components/providers/SiteContentProvider';
import { buildSiteCss, resolvePageId } from '@/lib/pageStyle';

/**
 * Applies the Studio's global brand colors and the current page's color and
 * typography overrides. Reads the settings already loaded by the layout (no
 * extra request, rendered on the server so there is no flash), and inside the
 * Studio preview it also receives unsaved edits through SiteContentProvider.
 */
export default function MarketingApplier() {
  const pathname = usePathname();
  const { get } = useSiteContent();
  const { css, fonts } = useMemo(() => buildSiteCss(get, resolvePageId(pathname)), [get, pathname]);

  return (
    <>
      {fonts.map(href => <link key={href} rel="stylesheet" href={href} />)}
      {css && <style id="mkt-studio-vars" dangerouslySetInnerHTML={{ __html: css }} />}
    </>
  );
}
