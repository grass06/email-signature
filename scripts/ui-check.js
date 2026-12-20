// Loads the app (live URL or local file), runs a UI script in the page, screenshots the preview.
// Usage: node scripts/ui-check.js <url> "<js expression returning a value>" [out.png]
const { spawn } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
(async () => {
  const [url, expr, out] = process.argv.slice(2);
  const browser = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const port = 9900 + Math.floor(Math.random() * 90);
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'ss-ui-'))}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 100 && !page; i++) { await new Promise((r) => setTimeout(r, 200)); try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch (e) {} }
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const pend = new Map(); const logs = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text)); if (m.method === 'Runtime.consoleAPICalled') logs.push('console ' + m.params.args.map((a) => a.value).join(' ')); if (pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
    const send = (method, params) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable', {});
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
    await send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 2500));
    const ev = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expr });
    console.log(JSON.stringify(ev.result.value !== undefined ? ev.result.value : ev, null, 1));
    logs.forEach((l) => console.log(l));
    if (out) {
      const box = (await send('Runtime.evaluate', { returnByValue: true, expression: "(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()" })).result.value;
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: Object.assign(box, { scale: 1 }) });
      fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    }
    ws.close();
  } finally { proc.kill(); }
})();
