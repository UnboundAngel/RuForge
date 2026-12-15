#!/usr/bin/env node
/**
 * Post-build SEO guard, run by `npm run build`. Reads dist/ only, no network.
 *   1. Every URL in seo-manifest.json still builds or has a _redirects rule (no silent 404s).
 *   2. Every sitemap URL builds, is indexable, has a self canonical and is not a redirect source.
 *   3. Every internal link in the built HTML resolves to a file, a /api route or a redirect.
 *
 *   node scripts/check-seo.mjs            check dist/
 *   node scripts/check-seo.mjs --update   add new built routes to the manifest (never removes)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(siteDir, 'dist');
const manifestPath = join(siteDir, 'seo-manifest.json');
const ORIGIN = 'https://ruforge.app';
const update = process.argv.includes('--update');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

if (!existsSync(dist)) {
  console.error('check-seo: dist/ missing, run astro build first');
  process.exit(1);
}

const files = walk(dist).map((f) => relative(dist, f).split(sep).join('/'));
const fileSet = new Set(files);

/** Built page routes in trailing-slash form; 404 pages are not routes. */
const routes = new Set();
for (const f of files) {
  if (!f.endsWith('.html')) continue;
  if (f === '404.html' || f.endsWith('/404.html')) continue;
  const route = f === 'index.html' ? '/' : '/' + f.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '/');
  routes.add(route);
}

const redirectSources = new Set();
// Old URLs Google already knows; the manifest keeps them so a redirect cannot be deleted quietly.
const permanentSources = new Set();
const redirectTargets = [];
const redirectFile = join(dist, '_redirects');
if (existsSync(redirectFile)) {
  for (const line of readFileSync(redirectFile, 'utf8').split(/\r?\n/)) {
    const [src, dest, status] = line.trim().split(/\s+/);
    if (!src || src.startsWith('#')) continue;
    redirectSources.add(src);
    if (dest?.startsWith('/')) redirectTargets.push({ src, dest });
    if (status === '301' && dest?.startsWith('/')) permanentSources.add(src.replace(/\/?$/, '/'));
  }
}
const hasRedirect = (route) => {
  const bare = route.length > 1 ? route.replace(/\/$/, '') : route;
  return redirectSources.has(route) || redirectSources.has(bare);
};

const toRoute = (p) => (p.endsWith('/') ? p : p + '/');
const problems = [];
const fail = (group, msg) => problems.push(`[${group}] ${msg}`);

// 0. Redirect targets: one hop to a built page in its final URL form (no chains, no extra 308).
for (const { src, dest } of redirectTargets) {
  const path = dest.replace(/[?#].*$/, '');
  if (path.startsWith('/api/')) continue;
  if (!routes.has(path)) fail('redirect', `${src} targets ${dest}, which is not a built page in trailing-slash form`);
  else if (hasRedirect(path)) fail('redirect', `${src} targets ${dest}, which is itself redirected (chain)`);
}

// 1. Manifest: published URLs must not vanish.
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { urls: [] };
if (update) {
  const merged = [...new Set([...manifest.urls, ...routes, ...permanentSources])].sort();
  writeFileSync(manifestPath, JSON.stringify({ urls: merged }, null, 2) + '\n');
  console.log(`check-seo: manifest now lists ${merged.length} URLs`);
  manifest.urls = merged;
}
for (const url of manifest.urls) {
  if (routes.has(url) || hasRedirect(url)) continue;
  fail('removed', `${url} was published but no longer builds and has no _redirects rule (add both slash forms)`);
}

// 2. Sitemap URLs.
const sitemapUrls = [];
for (const f of files.filter((n) => /^sitemap-\d+\.xml$/.test(n))) {
  const xml = readFileSync(join(dist, f), 'utf8');
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapUrls.push(m[1]);
}
if (sitemapUrls.length === 0) fail('sitemap', 'no sitemap URLs found in dist');
const canonicalOf = (html) =>
  html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1] ??
  html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i)?.[1];

for (const url of sitemapUrls) {
  if (!url.startsWith(ORIGIN + '/') || !url.endsWith('/')) {
    fail('sitemap', `${url} must start with ${ORIGIN} and use the trailing-slash form`);
    continue;
  }
  const route = url.slice(ORIGIN.length);
  if (hasRedirect(route)) fail('sitemap', `${url} is a redirect source`);
  const file = route === '/' ? 'index.html' : route.slice(1) + 'index.html';
  if (!fileSet.has(file)) {
    fail('sitemap', `${url} has no built page`);
    continue;
  }
  const html = readFileSync(join(dist, file), 'utf8');
  if (/<meta[^>]*name=["']robots["'][^>]*noindex/i.test(html)) fail('sitemap', `${url} is noindex`);
  const canonical = canonicalOf(html);
  if (canonical !== url) fail('sitemap', `${url} canonical is ${canonical ?? 'missing'}`);
}

// 3. Internal links.
const apiRoots = existsSync(join(siteDir, 'functions', 'api')) ? ['/api/'] : [];
const checkedLinks = new Set();
for (const f of files.filter((n) => n.endsWith('.html'))) {
  const html = readFileSync(join(dist, f), 'utf8');
  for (const m of html.matchAll(/https?:\/\/www\.ruforge\.app[^"'<\s]*/g)) fail('www', `${m[0]} in /${f}; use ${ORIGIN}`);
  for (const m of html.matchAll(/\shref=["'](?:https:\/\/ruforge\.app)?(\/[^"'#?]*)/g)) {
    const path = m[1];
    if (path.startsWith('//') || checkedLinks.has(path + '|' + f)) continue;
    checkedLinks.add(path + '|' + f);
    const clean = path.replace(/^\//, '');
    // A page linked without its slash is a second address Google indexes on its own, splitting the page's ranking.
    if (!path.endsWith('/') && !fileSet.has(clean) && routes.has(toRoute(path))) {
      fail('slash', `${path} linked from /${f}; link ${toRoute(path)}`);
      continue;
    }
    if (fileSet.has(clean) || routes.has(toRoute(path)) || hasRedirect(path) || hasRedirect(toRoute(path))) continue;
    if (apiRoots.some((r) => path.startsWith(r))) continue;
    fail('link', `${path} linked from /${f} does not exist`);
  }
}

if (problems.length) {
  console.error(`check-seo: ${problems.length} problem(s)\n` + problems.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
console.log(
  `check-seo: ok (${routes.size} routes, ${manifest.urls.length} manifest URLs, ${sitemapUrls.length} sitemap URLs)`,
);
