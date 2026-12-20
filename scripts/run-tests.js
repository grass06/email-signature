// Runs tests/test.html in headless Edge/Chrome, prints results, writes rendered files.
// Usage: node scripts/run-tests.js [path-to-browser]
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

(async () => {
const root = path.join(__dirname, '..');
const browser = process.argv[2] || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-test-'));
const url = 'file:///' + path.join(root, 'tests/test.html').replace(/\\/g, '/');

let failures = 0;

// Launches the browser with DevTools enabled and waits for the page to publish its results.
async function runInBrowser() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, url], { stdio: 'ignore' });
  try {
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      await new Promise((r) => setTimeout(r, 200));
      try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch (e) { /* not up yet */ }
    }
    if (!page) throw new Error('browser did not start');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    const evaluate = (expression) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
    for (let i = 0; i < 150; i++) {
      const res = await evaluate("(document.getElementById('out')||{}).textContent");
      const v = res.result && res.result.result && res.result.result.value;
      if (v && v !== 'running') { ws.close(); return JSON.parse(v); }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('timed out waiting for test results');
  } finally { proc.kill(); }
}


// The logo shipped to the app must be byte-identical to the original file.
const original = fs.readFileSync(path.join(root, 'assets/logo.svg'), 'utf8');
const embedded = fs.readFileSync(path.join(root, 'assets/logo-data.js'), 'utf8').match(/window\.SS_LOGO_SVG = (.*);\n$/)[1];
const same = JSON.parse(embedded) === original;
console.log(`${same ? 'PASS' : 'FAIL'}  embedded logo is byte-identical to assets/logo.svg`);
if (!same) failures++;

const data = await runInBrowser();

for (const r of data.results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail && !r.ok ? '  (' + r.detail + ')' : r.detail ? '  [' + r.detail + ']' : ''}`);
  if (!r.ok) failures++;
}
if (data.error) { console.log('ERROR', data.error); failures++; }

for (const [rel, uri] of Object.entries(data.files || {})) {
  const out = path.join(root, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(uri.split(',')[1], 'base64'));
}
if (data.html) fs.writeFileSync(path.join(root, 'tests/out/default.html'),
  `<!doctype html><meta charset="utf-8"><body style="margin:24px;background:#fff">${data.html}</body>`);

console.log(failures ? `\n${failures} failing` : '\nall passing');
process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
