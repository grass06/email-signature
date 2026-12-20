// Emulates a 390px phone, reports horizontal overflow, and saves a screenshot.
const { spawn } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
(async () => {
  const root = path.join(__dirname, '..');
  const browser = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const port = 9800 + Math.floor(Math.random() * 100);
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'ss-m-'))}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 100 && !page; i++) { await new Promise((r) => setTimeout(r, 200)); try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch (e) {} }
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const pend = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
    const send = (method, params) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const width = Number(process.argv[2] || 390);
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: 'file:///' + path.join(root, 'index.html').replace(/\\/g, '/') });
    await new Promise((r) => setTimeout(r, 1500));
    const ev = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const wide = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => el.tagName + '.' + el.className + ' ' + Math.round(el.getBoundingClientRect().right)).slice(0, 8);
      return { innerWidth, scrollWidth: document.documentElement.scrollWidth, sigWidth: document.querySelector('#sig svg').getBoundingClientRect().width, wide, h: document.documentElement.scrollHeight };
    })()` });
    const info = ev.result.value; console.log(JSON.stringify(info, null, 1));
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: info.h, scale: 1 } });
    fs.writeFileSync(path.join(root, `tests/out/ui-mobile-${width}.png`), Buffer.from(shot.data, 'base64'));
    ws.close();
  } finally { proc.kill(); }
})();
