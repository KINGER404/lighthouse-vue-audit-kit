const paths = require('./urls.json');
const BASE = process.env.LHCI_BASE || 'http://localhost:4173';
const FORM = (process.env.LHCI_FORM_FACTOR || 'desktop').toLowerCase();
const USE_EXTERNAL = process.env.SKIP_SERVER === '1' || process.env.LHCI_EXTERNAL === '1';
const RUN_DIR = process.env.REPORTS_RUN_DIR || '.lighthouseci';
const START_CMD = process.env.LHCI_START_COMMAND;
const READY_PAT = process.env.LHCI_READY_PATTERN || 'Serving';

function buildSettings() {
  const settings = {};
  if (FORM === 'mobile') {
    Object.assign(settings, {
      formFactor: 'mobile',
      screenEmulation: { mobile: true, width: 360, height: 640, deviceScaleFactor: 2, disabled: false },
      throttlingMethod: 'devtools',
      throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 4 }
    });
  } else {
    Object.assign(settings, { preset: 'desktop', throttlingMethod: 'devtools' });
  }
  if (process.env.LHCI_EXTRA_HEADERS) {
    try { settings.extraHeaders = JSON.parse(process.env.LHCI_EXTRA_HEADERS); } catch {}
  }
  return settings;
}

const collect = {
  url: (paths || ['/']).map(p => (p.startsWith('http') ? p : `${BASE}${p}`)),
  numberOfRuns: Number(process.env.LHCI_NUMBER_OF_RUNS || 1),
  settings: buildSettings()
};

if (!USE_EXTERNAL) {
  collect.startServerCommand = START_CMD || ('node scripts/serve.mjs ' + (process.env.LHCI_PORT || '4173'));
  collect.startServerReadyPattern = READY_PAT;
  collect.startServerReadyTimeout = 180000;
}

module.exports = {
  ci: {
    collect,
    upload: { target: 'filesystem', outputDir: RUN_DIR + '/.lighthouseci' }
  }
};
