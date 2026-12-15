/**
 * Pages build as `/path/index.html`, so `/path/` is the one address search engines should see.
 * Linking `/path` costs a redirect and lets crawlers index a second copy of the page.
 */
export function withSlash(href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? '' : href.slice(cut);
  if (path.endsWith('/') || /\.[a-z0-9]+$/i.test(path)) return href;
  return `${path}/${rest}`;
}
