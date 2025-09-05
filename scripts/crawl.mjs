import 'dotenv/config';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.argv[2] || process.env.CRAWL_BASE || 'http://localhost:5173';
const maxPages = Number(process.env.MAX_PAGES || 200);
const origin = new URL(base).origin;
const allowed = new Set([origin, ...((process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean))]);
const hashRouter = process.env.HASH_ROUTER === '1';

const normalizeHref = (href, ctx) => {
  if (hashRouter && href.startsWith('#/')) {
    const b = new URL(ctx);
    return b.origin + href.slice(1);
  }
  return new URL(href.split('#')[0], ctx).href;
};

const normalizePath = (u) => {
  const url = new URL(u);
  let p = hashRouter && url.hash.startsWith('#/') ? url.hash.slice(1) : url.pathname;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p || '/';
};

const browser = await chromium.launch();
const context = await browser.newContext();

// Extra headers (auth)
if (process.env.LHCI_EXTRA_HEADERS) {
  try {
    const headers = JSON.parse(process.env.LHCI_EXTRA_HEADERS);
    await context.setExtraHTTPHeaders(headers);
  } catch {}
}

const page = await context.newPage();

const queue = [base];
const seen = new Set(queue);

// Seeds
const seeds = (process.env.SEED_PATHS || '').split(',').map(s => s.trim()).filter(Boolean);
for (const p of seeds) {
  const abs = new URL(p, base).href;
  if (!seen.has(abs)) { seen.add(abs); queue.push(abs); }
}

while (queue.length && seen.size <= maxPages) {
  const url = queue.shift();
  try {
    const waitUntil = process.env.SSR_WAIT || 'domcontentloaded';
    await page.goto(url, { waitUntil });
    const readySel = process.env.READY_SELECTOR;
    if (readySel) {
      await page.waitForSelector(readySel, { timeout: 5000 }).catch(() => {});
    }
    const readyFunc = process.env.READY_FUNC;
    if (readyFunc) {
      await page.waitForFunction(readyFunc, { timeout: 5000 }).catch(() => {});
    }
    const settle = Number(process.env.SETTLE_MS || 150);
    if (settle) await page.waitForTimeout(settle);
  } catch (e) {
    console.warn('Failed to open', url, e?.message);
    continue;
  }

  const hrefs = await page.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).filter(Boolean));
  for (const hrefRaw of hrefs) {
    try {
      if (hrefRaw.startsWith('mailto:') || hrefRaw.startsWith('tel:')) continue;
      const abs = normalizeHref(hrefRaw, url);
      const u = new URL(abs);
      if (!allowed.has(u.origin)) continue;
      if (seen.has(abs)) continue;
      seen.add(abs);
      queue.push(abs);
      if (seen.size >= maxPages) break;
    } catch {}
  }
}

const paths = Array.from(seen).map(normalizePath);
const uniquePaths = Array.from(new Set(paths)).sort();

await writeFile('./urls.json', JSON.stringify(uniquePaths, null, 2));
await browser.close();

console.log(`Collected ${uniquePaths.length} paths -> urls.json (base: ${base})`);
