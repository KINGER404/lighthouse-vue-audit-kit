import 'dotenv/config';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';

const project = (process.env.PROJECT_NAME || 'project').replace(/[^\w.-]+/g, '_');
const preset = (process.env.PRESET_NAME || 'default').replace(/[^\w.-]+/g, '_');
const ts = new Date().toISOString().replace(/[:]/g, '').replace(/[.].+$/, '').replace('T','-');
const runDir = path.join('reports', project, preset, ts);
fs.mkdirSync(runDir, { recursive: true });

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', ...opts });
    p.on('close', (code) => code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`)));
  });
}

function waitForPattern(proc, pattern, timeoutMs = 15000) {
  if (!pattern) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(), timeoutMs); // fallback resolve after timeout
    const re = new RegExp(pattern);
    const onData = (data) => {
      const s = data.toString();
      process.stdout.write(s);
      if (re.test(s)) {
        clearTimeout(t);
        proc.stdout?.off('data', onData);
        proc.stderr?.off('data', onData);
        resolve();
      }
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
  });
}

async function withServerForCrawl(fn) {
  const external = process.env.SKIP_SERVER === '1' || process.env.LHCI_EXTERNAL === '1';
  if (external) {
    const base = process.env.CRAWL_BASE;
    if (!base) throw new Error('External mode: set CRAWL_BASE in .env');
    await fn(base);
    return;
  }
  const custom = process.env.CRAWL_START_COMMAND;
  if (custom) {
    const p = spawn(custom, { shell: true, stdio: ['ignore','pipe','pipe'] });
    await waitForPattern(p, process.env.CRAWL_READY_PATTERN || '');
    try {
      await fn(process.env.CRAWL_BASE || 'http://localhost:' + (process.env.CRAWL_PORT || 5173));
    } finally {
      p.kill('SIGINT');
      await sleep(400);
    }
    return;
  }
  // fallback: sirv SPA
  const port = Number(process.env.CRAWL_PORT || 5173);
  const p = spawn('node', ['scripts/serve.mjs', String(port)], { stdio: 'inherit' });
  await sleep(800);
  try {
    await fn(process.env.CRAWL_BASE || ('http://localhost:' + port));
  } finally {
    p.kill('SIGINT');
    await sleep(400);
  }
}

async function main() {
  console.log('> Step 1: Crawl to collect URLs');
  await withServerForCrawl(async (base) => {
    await run('node', ['scripts/crawl.mjs', base], { env: process.env });
  });

  // copy urls.json into runDir for traceability
  fs.copyFileSync('urls.json', path.join(runDir, 'urls.json'));

  console.log('\n> Step 2: Run Lighthouse CI');
  const env = { ...process.env, REPORTS_RUN_DIR: runDir };
  await run('npx', ['lhci', 'autorun', '--config=.lighthouserc.cjs'], { env });

  console.log('\n> Step 3: Build a single summary table');
  await run('node', ['scripts/report.mjs'], { env });
  console.log(`\nDone. See ${path.join(runDir, 'index.html')} (and summary.md / summary.csv).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
