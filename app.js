// Dashboard wiring: form state <-> live preview <-> exports.
(function () {
  'use strict';
  const SS = window.SwiftSignature;
  const STORE_KEY = 'ss-signature-v1';
  const $ = (id) => document.getElementById(id);

  let state = load();
  let model = null;
  let html = '';

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        // Earlier versions defaulted to raw.githubusercontent.com; move those to the Pages host.
        if (saved.assetBase === 'https://raw.githubusercontent.com/grass06/email-signature/main/assets/') delete saved.assetBase;
        return Object.assign({}, SS.DEFAULTS, saved);
      }
    } catch (e) { /* storage unavailable */ }
    return Object.assign({}, SS.DEFAULTS);
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  // ---- form <-> state ----
  const fields = document.querySelectorAll('[data-key]');
  function writeForm() {
    fields.forEach((el) => {
      const v = state[el.dataset.key];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    document.querySelectorAll('input[name=layout]').forEach((r) => { r.checked = r.value === state.layout; });
    document.querySelectorAll('input[name=scenerySide]').forEach((r) => { r.checked = r.value === state.scenerySide; });
  }
  fields.forEach((el) => {
    el.addEventListener('input', () => {
      const k = el.dataset.key;
      state[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
      render();
    });
  });
  document.querySelectorAll('input[name=layout]').forEach((r) => r.addEventListener('change', () => { state.layout = r.value; render(); }));
  document.querySelectorAll('input[name=scenerySide]').forEach((r) => r.addEventListener('change', () => { state.scenerySide = r.value; render(); }));
  document.querySelectorAll('input[name=backdrop]').forEach((r) => r.addEventListener('change', () => { $('stage').dataset.backdrop = r.value; }));

  $('reset').addEventListener('click', () => {
    state = Object.assign({}, SS.DEFAULTS);
    writeForm();
    render();
    toast('Signature reset to the SwiftServers default.');
  });

  const LAYOUT_HINTS = {
    classic: 'Logo and wordmark, divider, then your details. The reference design.',
    compact: 'Logo icon only, which leaves the most room for long names and emails.',
    reversed: 'Your details first, with the SwiftServers brand on the right.',
  };

  // ---- render ----
  function render() {
    model = SS.layout(state);
    $('sig').innerHTML = SS.toSVG(state, model, 1);
    html = SS.toHTML(state, model);
    $('html-out').value = html;
    $('size-out').textContent = state.logoSize + ' px';
    $('size-field').classList.toggle('disabled', !state.showLogo);
    $('side-field').classList.toggle('disabled', !state.scenery);
    $('layout-hint').textContent = LAYOUT_HINTS[state.layout] || '';
    $('notes').innerHTML = '';
    for (const n of model.notes) {
      const li = document.createElement('li');
      li.className = n.level;
      li.textContent = n.text;
      $('notes').appendChild(li);
    }
    updateScaleNote();
    save();
  }

  function updateScaleNote() {
    const svg = $('sig').querySelector('svg');
    const shown = svg ? Math.round(svg.getBoundingClientRect().width) : SS.W;
    $('scale-note').textContent = shown && shown < SS.W - 1
      ? `Scaled to fit your screen. Exports stay at 520 × 80.`
      : 'Shown at actual size.';
  }
  window.addEventListener('resize', updateScaleNote);

  // ---- exports ----
  function fileBase() {
    const n = String(state.name || 'signature').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return 'swiftservers-signature' + (n ? '-' + n : '');
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  $('dl-png').addEventListener('click', async () => {
    try {
      const scale = Number($('png-scale').value) || 1;
      const blob = await SS.toPNG(state, model, scale);
      download(blob, `${fileBase()}${scale > 1 ? '@2x' : ''}.png`);
      toast(`PNG downloaded (${SS.W * scale} × ${SS.H * scale}).`);
    } catch (e) { toast('PNG export failed: ' + e.message, true); }
  });

  const canCopyImage = !!(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
  if (!canCopyImage) {
    $('copy-img').disabled = true;
    $('copy-img').title = 'Your browser does not allow copying images. Use Download PNG instead.';
  }
  $('copy-img').addEventListener('click', async () => {
    try {
      const scale = Number($('png-scale').value) || 1;
      // Pass a promise so Safari keeps the user-gesture context.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': SS.toPNG(state, model, scale) })]);
      toast('Signature image copied to clipboard.');
    } catch (e) { toast('Could not copy the image here. Use Download PNG instead.', true); }
  });

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = $('html-out');
      ta.closest('details').open = true;
      ta.focus();
      ta.select();
      if (!document.execCommand('copy')) return toast('Copy blocked. Select the code below and copy it manually.', true);
    }
    toast(okMsg);
  }
  $('copy-html').addEventListener('click', () => copyText(html, 'HTML code copied.'));

  $('copy-rich').addEventListener('click', async () => {
    try {
      if (!window.ClipboardItem) throw new Error('unsupported');
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText()], { type: 'text/plain' }),
      })]);
      toast('Signature copied. Paste it into your email signature settings.');
    } catch (e) {
      // Fallback: select the rendered HTML in a hidden container and copy it as rich text.
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-9999px;top:0;';
      box.innerHTML = html;
      document.body.appendChild(box);
      const range = document.createRange();
      range.selectNodeContents(box);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand('copy');
      sel.removeAllRanges();
      box.remove();
      toast(ok ? 'Signature copied. Paste it into your email signature settings.' : 'Copy blocked. Use Download .html instead.', !ok);
    }
  });

  function plainText() {
    return [state.name, state.title, state.email, 'SwiftServers · https://swiftservers.org/'].map((s) => String(s || '').trim()).filter(Boolean).join('\n');
  }

  $('dl-html').addEventListener('click', () => {
    const doc = `<!doctype html>\n<html><head><meta charset="utf-8"><title>SwiftServers email signature</title></head>\n<body style="margin:0;padding:24px;background:#ffffff;">\n<!-- SwiftServers signature: copy everything between the markers into your email client. -->\n<!-- BEGIN SIGNATURE -->\n${html}\n<!-- END SIGNATURE -->\n</body></html>\n`;
    download(new Blob([doc], { type: 'text/html' }), fileBase() + '.html');
    toast('HTML signature downloaded.');
  });

  // ---- toast ----
  let toastTimer;
  function toast(msg, isError) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.toggle('error', !!isError);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  writeForm();
  render();
  // Re-measure once web fonts / layout settle (measurement uses Arial, which is local).
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
})();
