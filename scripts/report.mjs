import fs from 'node:fs';
import path from 'node:path';

const runDir = process.env.REPORTS_RUN_DIR || 'reports/latest';
const lhciDir = path.join(runDir, '.lighthouseci');
fs.mkdirSync(runDir, { recursive: true });

function readLhrs(dir) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f.includes('report'));
  } catch {}
  const results = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(dir, file), 'utf-8');
      results.push(JSON.parse(raw));
    } catch {}
  }
  return results;
}

function extractRow(lhr) {
  const url = new URL(lhr.finalUrl || lhr.requestedUrl);
  const pathOnly = url.pathname === '' ? '/' : url.pathname;

  const cat = lhr.categories || {};
  const score = s => (s == null ? '' : Math.round(s * 100));
  const audits = lhr.audits || {};

  const getNum = id => {
    const a = audits[id];
    if (!a) return '';
    const v = a.numericValue;
    if (typeof v !== 'number') return '';
    return v;
  };

  const ms = id => {
    const v = getNum(id);
    return v === '' ? '' : Math.round(v);
  };

  const bytes = id => {
    const v = getNum(id);
    return v === '' ? '' : Math.round(v);
  };

  let jsBytes = '';
  let jsRequests = '';
  try {
    const items = audits['resource-summary']?.details?.items || [];
    const js = items.find(i => i.resourceType === 'script');
    if (js) {
      jsBytes = Math.round(js.transferSize || 0);
      jsRequests = js.requestCount ?? '';
    }
  } catch {}

  return {
    url: pathOnly,
    perf: score(cat.performance?.score),
    acc: score(cat.accessibility?.score),
    bp: score(cat['best-practices']?.score),
    seo: score(cat.seo?.score),
    pwa: score(cat.pwa?.score),
    fcp: ms('first-contentful-paint'),
    lcp: ms('largest-contentful-paint'),
    tti: ms('interactive'),
    tbt: ms('total-blocking-time'),
    si: ms('speed-index'),
    cls: (audits['cumulative-layout-shift']?.numericValue ?? '').toFixed
      ? Number(audits['cumulative-layout-shift'].numericValue.toFixed(3))
      : '',
    totalBytes: bytes('total-byte-weight'),
    jsBytes,
    jsRequests
  };
}

function toCSV(rows) {
  const headers = [
    'URL','Perf','A11y','BestPr','SEO','PWA','FCP(ms)','LCP(ms)','TTI(ms)','TBT(ms)','SI(ms)','CLS','TotalBytes','JSBytes','JSReqs'
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push([
      r.url, r.perf, r.acc, r.bp, r.seo, r.pwa,
      r.fcp, r.lcp, r.tti, r.tbt, r.si, r.cls,
      r.totalBytes, r.jsBytes, r.jsRequests
    ].join(','));
  }
  return lines.join('\n');
}

function toMD(rows) {
  const headers = ['URL','Perf','A11y','BestPr','SEO','PWA','FCP(ms)','LCP(ms)','TTI(ms)','TBT(ms)','SI(ms)','CLS','TotalBytes','JSBytes','JSReqs'];
  const sep = headers.map(() => '---');
  const title = `# Lighthouse Summary — ${process.env.PROJECT_NAME || ''} / ${process.env.PRESET_NAME || ''}\n`;
  const lines = [
    title,
    `Всего страниц: **${rows.length}**\n`,
    `| ${headers.join(' | ')} |`,
    `| ${sep.join(' | ')} |`
  ];
  for (const r of rows) {
    lines.push(`| ${r.url} | ${r.perf} | ${r.acc} | ${r.bp} | ${r.seo} | ${r.pwa} | ${r.fcp} | ${r.lcp} | ${r.tti} | ${r.tbt} | ${r.si} | ${r.cls} | ${r.totalBytes} | ${r.jsBytes} | ${r.jsRequests} |`);
  }
  return lines.join('\n');
}

function toHTML(rows) {
  const escape = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const head = ['URL','Perf','A11y','BestPr','SEO','PWA','FCP(ms)','LCP(ms)','TTI(ms)','TBT(ms)','SI(ms)','CLS','TotalBytes','JSBytes','JSReqs'];
  const ths = head.map(h => '<th>' + escape(h) + '</th>').join('');
  const trs = rows.map(r => (
    '<tr>' +
    '<td><code>' + escape(r.url) + '</code></td>' +
    '<td>' + escape(r.perf) + '</td>' +
    '<td>' + escape(r.acc) + '</td>' +
    '<td>' + escape(r.bp) + '</td>' +
    '<td>' + escape(r.seo) + '</td>' +
    '<td>' + escape(r.pwa) + '</td>' +
    '<td>' + escape(r.fcp) + '</td>' +
    '<td>' + escape(r.lcp) + '</td>' +
    '<td>' + escape(r.tti) + '</td>' +
    '<td>' + escape(r.tbt) + '</td>' +
    '<td>' + escape(r.si) + '</td>' +
    '<td>' + escape(r.cls) + '</td>' +
    '<td>' + escape(r.totalBytes) + '</td>' +
    '<td>' + escape(r.jsBytes) + '</td>' +
    '<td>' + escape(r.jsRequests) + '</td>' +
    '</tr>'
  )).join('\n');

  const title = escape((process.env.PROJECT_NAME || '') + ' / ' + (process.env.PRESET_NAME || ''));

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>Lighthouse Summary — ${title}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; padding: 24px; }
  h1 { margin-top: 0; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
  th { background: #f5f5f5; position: sticky; top: 0; }
  tr:nth-child(even) { background: #fafafa; }
  code { background: #f2f2f2; padding: 2px 4px; border-radius: 4px; }
  .scores td:nth-child(2), .scores td:nth-child(3), .scores td:nth-child(4), .scores td:nth-child(5), .scores td:nth-child(6) { font-weight: 600; }
</style>
</head>
<body>
<h1>Lighthouse Summary — ${title}</h1>
<p>Total pages: <b>${rows.length}</b></p>
<table class="scores">
  <thead><tr>${ths}</tr></thead>
  <tbody>${trs}</tbody>
</table>
</body>
</html>`;
}

const lhrs = readLhrs(lhciDir);
if (!lhrs.length) {
  console.error('No Lighthouse LHR JSONs found in', lhciDir);
  process.exit(2);
}

const rows = lhrs.map(extractRow).sort((a,b) => a.url.localeCompare(b.url));

fs.writeFileSync(path.join(runDir, 'summary.csv'), toCSV(rows));
fs.writeFileSync(path.join(runDir, 'summary.md'), toMD(rows));
fs.writeFileSync(path.join(runDir, 'index.html'), toHTML(rows));

console.log('Wrote', path.join(runDir, 'summary.csv'));
console.log('Wrote', path.join(runDir, 'summary.md'));
console.log('Wrote', path.join(runDir, 'index.html'));
