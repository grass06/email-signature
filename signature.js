// SwiftServers signature engine: layout, SVG rendering, PNG export, HTML export.
// One layout model feeds every output, so the preview, PNG and HTML always agree.
(function (global) {
  'use strict';

  const W = 520;
  const H = 80;
  const BRAND = { bg: '#0d0d0d', mint: '#4dcda4', white: '#ffffff', grey: '#a6aeab' };
  const FONT = 'Arial, Helvetica, sans-serif';
  const PAD = 14;        // outer horizontal padding
  const GAP = 16;        // space either side of the divider
  const LOGO_GAP = 12;   // logo to wordmark
  const ICON_W = 14;
  const ICON_H = 10;
  const ICON_GAP = 6;
  const GLOBE_H = 12;
  const SITE = { text: 'swiftservers.org', url: 'https://swiftservers.org/' };

  const LOGO_SVG = global.SS_LOGO_SVG;
  const LOGO_URI = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(LOGO_SVG)));

  // Pixel-art mountain scene, anchored to the right edge at full signature height.
  const SCENERY = global.SS_SCENERY;
  const SCENE_W = Math.round((H * SCENERY.width / SCENERY.height) * 100) / 100;
  const SCENE_CLEAR = 80; // content stops this far from the scenery's edge so the peaks stay clear
  const CENTER_OPACITY = 0.75; // centre scenery sits behind the wordmark, so it is dimmed to keep it readable
  const CENTER_SCALE = 1.25;   // and drawn larger, anchored to the bottom, so the peaks fill the brand area
  const CENTER_FOCUS = 0.62;   // horizontal position of the peaks within the art; this point is centred on the brand
  const CENTER_W = Math.round(SCENE_W * CENTER_SCALE * 100) / 100;
  const CENTER_H = Math.round(H * CENTER_SCALE * 100) / 100;

  const DEFAULTS = Object.freeze({
    name: 'grass06',
    title: 'Founder & CEO',
    email: 'grass06@swiftservers.org',
    layout: 'classic',
    showLogo: true,
    logoSize: 56,
    rounded: true,
    showWebsite: true,
    scenery: true,
    scenerySide: 'right',
    assetBase: 'https://grass06.github.io/email-signature/assets/',
  });

  // ---- text measurement ---------------------------------------------------
  const mctx = document.createElement('canvas').getContext('2d');
  // Text area: on the scenery side, name/title/email keep SCENE_CLEAR away from the edge.
  // The logo and wordmark never move; the mountains simply sit behind them.
  function sceneryOn(st) { return !!st.scenery; }
  function sceneSide(st) { return st.scenerySide === 'left' || st.scenerySide === 'center' ? st.scenerySide : 'right'; }
  function leftLimit(st) { return sceneryOn(st) && sceneSide(st) === 'left' ? SCENE_CLEAR : PAD; }
  function rightLimit(st) { return W - (sceneryOn(st) && sceneSide(st) === 'right' ? SCENE_CLEAR : PAD); }

  function textWidth(text, size, weight) {
    mctx.font = `${weight} ${size}px ${FONT}`;
    return mctx.measureText(text).width;
  }

  // Shrinks text to fit maxW (down to min size), then ellipsizes as a last resort.
  function fitText(text, size, min, weight, maxW) {
    for (let s = size; s >= min; s -= 0.5) {
      const w = textWidth(text, s, weight);
      if (w <= maxW) return { text, size: s, width: w, shrunk: s < size, truncated: false };
    }
    let t = text;
    while (t.length > 1 && textWidth(t + '…', min, weight) > maxW) t = t.slice(0, -1);
    const out = t + '…';
    return { text: out, size: min, width: textWidth(out, min, weight), shrunk: true, truncated: true };
  }

  const LINE_SPECS = {
    name:  { size: 17,   min: 11, weight: 700, fill: BRAND.white },
    title: { size: 11.5, min: 9,  weight: 400, fill: BRAND.grey },
    email: { size: 11.5, min: 9,  weight: 400, fill: BRAND.white },
    website: { size: 11.5, min: 9, weight: 400, fill: BRAND.mint },
  };
  const LINE_KEYS = ['name', 'title', 'email', 'website'];
  const hasIcon = (key) => key === 'email' || key === 'website';
  const lineValue = (st, key) => (key === 'website' ? (st.showWebsite ? SITE.text : '') : clean(st[key]));

  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function naturalDetailsWidth(st) {
    let w = 0;
    for (const key of LINE_KEYS) {
      const v = lineValue(st, key);
      if (!v) continue;
      const spec = LINE_SPECS[key];
      w = Math.max(w, textWidth(v, spec.size, spec.weight) + (hasIcon(key) ? ICON_W + ICON_GAP : 0));
    }
    return Math.ceil(w);
  }

  // Lays out name / title / email in a column of width maxW, vertically centred.
  function detailsSeg(st, x, maxW) {
    const lines = [];
    for (const key of LINE_KEYS) {
      const v = lineValue(st, key);
      if (!v) continue;
      const spec = LINE_SPECS[key];
      const avail = maxW - (hasIcon(key) ? ICON_W + ICON_GAP : 0);
      lines.push(Object.assign({ key, raw: v, weight: spec.weight, fill: spec.fill }, fitText(v, spec.size, spec.min, spec.weight, avail)));
    }
    // Box per line: cap height + descender (~0.95em). Gaps tuned to the reference.
    const gaps = lines.length > 3 ? { name: 4, title: 5, email: 5, website: 0 } : { name: 7, title: 8, email: 7, website: 0 };
    let total = 0;
    lines.forEach((l, i) => {
      l.box = Math.max(l.size * 0.95, hasIcon(l.key) ? ICON_H : 0);
      total += l.box + (i < lines.length - 1 ? gaps[l.key] : 0);
    });
    let top = (H - total) / 2;
    lines.forEach((l) => {
      l.baseline = top + l.size * 0.76;
      if (hasIcon(l.key)) {
        l.iconY = l.baseline - l.size * 0.36 - (l.key === 'website' ? GLOBE_H : ICON_H) / 2;
        l.textX = x + ICON_W + ICON_GAP;
      } else {
        l.textX = x;
      }
      top += l.box + gaps[l.key];
    });
    return { type: 'details', x, w: maxW, lines };
  }

  function wordSeg(x, size) {
    return { type: 'word', x, size, w: Math.ceil(textWidth('SwiftServers', size, 700)) };
  }

  // Picks the largest wordmark size (26 → 18) that leaves the details room to breathe.
  function pickWordSize(fixedWidth, need) {
    for (let ws = 26; ws > 18; ws--) {
      const avail = W - fixedWidth - textWidth('SwiftServers', ws, 700);
      if (avail >= need) return ws;
    }
    return 18;
  }

  // ---- layouts --------------------------------------------------------------
  const LAYOUTS = {
    // Logo + wordmark | details  (the reference design)
    classic(st) {
      const ls = st.showLogo ? st.logoSize : 0;
      const need = naturalDetailsWidth(st);
      const L0 = PAD;
      const fixed = L0 + (ls ? ls + LOGO_GAP : 0) + GAP * 2 + 2 + (W - rightLimit(st));
      const word = wordSeg(L0 + (ls ? ls + LOGO_GAP : 0), pickWordSize(fixed, need));
      const segs = [];
      if (ls) segs.push({ type: 'logo', x: L0, w: ls });
      segs.push(word);
      const divX = word.x + word.w + GAP;
      segs.push({ type: 'divider', x: divX, w: 2 });
      const dx = divX + 2 + GAP;
      segs.push(detailsSeg(st, dx, rightLimit(st) - dx));
      return segs;
    },
    // Logo icon only | details  (most room for long names and addresses)
    compact(st) {
      const segs = [];
      let x = PAD;
      if (st.showLogo) {
        segs.push({ type: 'logo', x, w: st.logoSize });
        x += st.logoSize;
      } else {
        const word = wordSeg(x, 20);
        segs.push(word);
        x += word.w;
      }
      // With the mountains behind the brand, the bar moves to the centre and the
      // open space between the logo and the bar becomes the scene's stage.
      const staged = sceneryOn(st) && sceneSide(st) === 'center';
      const divX = staged ? Math.round(W / 2 - 1) : x + GAP;
      if (staged) segs.push({ type: 'scene', x, w: divX - x });
      segs.push({ type: 'divider', x: divX, w: 2 });
      const dx = divX + 2 + GAP;
      segs.push(detailsSeg(st, dx, rightLimit(st) - dx));
      return segs;
    },
    // Details | wordmark + logo  (brand anchored on the right)
    reversed(st) {
      const ls = st.showLogo ? st.logoSize : 0;
      const need = naturalDetailsWidth(st);
      const L0 = leftLimit(st), R0 = W - PAD;
      const fixed = L0 + GAP * 2 + 2 + (ls ? LOGO_GAP + ls : 0) + (W - R0);
      const ws = pickWordSize(fixed, need);
      const wordW = Math.ceil(textWidth('SwiftServers', ws, 700));
      const brandX = R0 - (ls ? ls + LOGO_GAP : 0) - wordW;
      const divX = brandX - GAP - 2;
      const segs = [detailsSeg(st, L0, divX - GAP - L0), { type: 'divider', x: divX, w: 2 }, wordSeg(brandX, ws)];
      if (ls) segs.push({ type: 'logo', x: R0 - ls, w: ls });
      return segs;
    },
  };

  // What the centre scene is centred on: a dedicated stage if the layout made one, else the brand.
  function sceneAnchor(segs) {
    return segs.find((s) => s.type === 'scene') || segs.find((s) => s.type === 'word') || segs.find((s) => s.type === 'logo');
  }

  function layout(st) {
    const segs = (LAYOUTS[st.layout] || LAYOUTS.classic)(st);
    const notes = [];
    const details = segs.find((s) => s.type === 'details');
    for (const l of details.lines) {
      const label = { name: 'Name', title: 'Job title', email: 'Email', website: 'Website' }[l.key];
      if (l.truncated) {
        const tips = [];
        if (st.layout !== 'compact') tips.push('the Compact layout');
        if (sceneryOn(st)) tips.push('turning off the mountain scenery');
        notes.push({ level: 'warn', text: `${label} is too long and was shortened with “…”.` + (tips.length ? ` Try ${tips.join(' or ')} for more room.` : '') });
      }
      else if (l.shrunk) notes.push({ level: 'info', text: `${label} text was scaled down slightly to fit.` });
    }
    const scenery = sceneryOn(st) ? sceneSide(st) : null;
    let sceneryX = null;
    if (scenery === 'center') {
      // Centred behind the brand: the wordmark, or the logo when there is no wordmark.
      const anchor = sceneAnchor(segs);
      sceneryX = r2(Math.max(0, Math.min(W - CENTER_W, anchor.x + anchor.w / 2 - CENTER_W * CENTER_FOCUS)));
    }
    return { segs, notes, scenery, sceneryX };
  }

  // ---- SVG ------------------------------------------------------------------
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  const r2 = (n) => Math.round(n * 100) / 100;

  function globeSVG(x, y) {
    return `<g transform="translate(${r2(x)} ${r2(y)})" fill="none" stroke="${BRAND.mint}" stroke-width="1.2">` +
      '<circle cx="7" cy="6" r="5.2"/><ellipse cx="7" cy="6" rx="2.2" ry="5.2"/><path d="M1.8 6H12.2"/></g>';
  }

  function envelopeSVG(x, y) {
    return `<rect x="${r2(x)}" y="${r2(y)}" width="${ICON_W}" height="${ICON_H}" rx="2" fill="${BRAND.mint}"/>` +
      `<path d="M${r2(x + 1.6)} ${r2(y + 2)} L${r2(x + ICON_W / 2)} ${r2(y + 6)} L${r2(x + ICON_W - 1.6)} ${r2(y + 2)}" fill="none" stroke="${BRAND.bg}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // The mountains hug the chosen edge; on the left they are mirrored so the peaks face inwards.
  function sceneryImage(side, x) {
    const img = `<image x="0" y="0" width="${SCENE_W}" height="${H}" preserveAspectRatio="none" href="${SCENERY.uri}"/>`;
    if (side === 'center') {
      const big = `<image x="0" y="${r2(H - CENTER_H)}" width="${CENTER_W}" height="${CENTER_H}" preserveAspectRatio="none" href="${SCENERY.uri}"/>`;
      return `<g transform="translate(${x || 0} 0)">${centerScene(big)}</g>`;
    }
    return side === 'left'
      ? `<g transform="matrix(-1 0 0 1 ${SCENE_W} 0)">${img}</g>`
      : `<g transform="translate(${r2(W - SCENE_W)} 0)">${img}</g>`;
  }

  // Behind the brand the scene is dimmed and faded at both edges so it has no hard sides.
  function centerScene(img) {
    return `<defs><linearGradient id="ss-center-fade" x1="0" x2="1" y1="0" y2="0">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff"/>` +
      `<stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<mask id="ss-center-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${CENTER_W}" height="${H}">` +
      `<rect width="${CENTER_W}" height="${H}" fill="url(#ss-center-fade)"/></mask></defs>` +
      `<g mask="url(#ss-center-mask)" opacity="${CENTER_OPACITY}">${img}</g>`;
  }

  // Transparent centre scene on its own, hosted for the HTML signature (sits behind the wordmark cell).
  function sceneryCenterSVG() {
    const w = Math.round(CENTER_W);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${sceneryImage('center', 0)}</svg>`;
  }

  // 520x80 charcoal + mountains, used as the HTML signature's background image.
  function sceneryBackgroundSVG(side) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${BRAND.bg}"/>${sceneryImage(side)}</svg>`;
  }

  function toSVG(st, model, scale) {
    scale = scale || 1;
    const out = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}" role="img" aria-label="SwiftServers email signature">`,
      `<rect width="${W}" height="${H}" rx="${st.rounded ? 8 : 0}" fill="${BRAND.bg}"/>`,
    ];
    if (model.scenery) {
      out.push(`<defs><clipPath id="ss-sig-clip"><rect width="${W}" height="${H}" rx="${st.rounded ? 8 : 0}"/></clipPath></defs>`,
        `<g clip-path="url(#ss-sig-clip)">${sceneryImage(model.scenery, model.sceneryX)}</g>`);
    }
    for (const s of model.segs) {
      if (s.type === 'logo') {
        out.push(`<image x="${s.x}" y="${r2((H - s.w) / 2)}" width="${s.w}" height="${s.w}" preserveAspectRatio="xMidYMid meet" href="${LOGO_URI}"/>`);
      } else if (s.type === 'word') {
        out.push(`<text x="${s.x}" y="${r2(H / 2 + s.size * 0.358)}" font-family="${FONT}" font-size="${s.size}" font-weight="700" fill="${BRAND.white}">Swift<tspan fill="${BRAND.mint}">Servers</tspan></text>`);
      } else if (s.type === 'divider') {
        out.push(`<rect x="${s.x}" y="14" width="2" height="52" rx="1" fill="${BRAND.mint}"/>`);
      } else if (s.type === 'details') {
        for (const l of s.lines) {
          if (l.key === 'email') out.push(envelopeSVG(s.x, l.iconY));
          if (l.key === 'website') out.push(globeSVG(s.x, l.iconY));
          out.push(`<text x="${r2(l.textX)}" y="${r2(l.baseline)}" font-family="${FONT}" font-size="${l.size}" font-weight="${l.weight}" fill="${l.fill}" xml:space="preserve">${esc(l.text)}</text>`);
        }
      }
    }
    out.push('</svg>');
    return out.join('');
  }

  // ---- PNG ------------------------------------------------------------------
  async function toCanvas(st, model, scale) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toSVG(st, model, scale));
    await img.decode();
    const c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  async function toPNG(st, model, scale) {
    const c = await toCanvas(st, model, scale || 1);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'));
  }

  // ---- email HTML (tables + inline CSS for Gmail / Outlook) -------------------
  function toHTML(st, model) {
    const base = String(st.assetBase || DEFAULTS.assetBase).replace(/\/?$/, '/');
    const cells = [];
    const spacer = (w) => w > 0 && cells.push(`<td width="${w}" style="width:${w}px;font-size:0;line-height:0;">&nbsp;</td>`);
    let cursor = 0;
    // Centre scenery rides on the brand cell it is centred on.
    const anchor = model.scenery === 'center' ? sceneAnchor(model.segs) : null;
    let sceneOffset = 0;
    const cellBg = (s) => s === anchor
      ? ` background="${esc(base)}scenery-center.png" height="${H}"` : '';
    const cellBgCss = (s) => s === anchor
      ? `height:${H}px;background-image:url('${esc(base)}scenery-center.png');background-repeat:no-repeat;background-position:${sceneOffset}px 0;` : '';
    for (const s of model.segs) {
      const x = Math.round(s.x);
      const w = Math.round(s.w);
      // The wordmark cell absorbs the gap before it as padding, giving the centre scene room to
      // start left of the text exactly where the PNG draws it.
      const pad = s === anchor && s.type === 'word' ? x - cursor : 0;
      if (s === anchor) sceneOffset = Math.round(model.sceneryX) - (x - pad);
      if (!pad) spacer(x - cursor);
      if (s.type === 'logo') {
        cells.push(`<td width="${w}" valign="middle"${cellBg(s)} style="width:${w}px;line-height:0;${cellBgCss(s)}"><a href="${SITE.url}" target="_blank" style="text-decoration:none;"><img src="${esc(base)}logo.png" width="${w}" height="${w}" alt="SwiftServers" style="display:block;width:${w}px;height:${w}px;border:0;outline:none;text-decoration:none;"></a></td>`);
      } else if (s.type === 'scene') {
        cells.push(`<td width="${w}"${cellBg(s)} style="width:${w}px;${cellBgCss(s)}font-size:0;line-height:0;">&nbsp;</td>`);
      } else if (s.type === 'word') {
        cells.push(`<td width="${w + pad}" valign="middle"${cellBg(s)} style="width:${w}px;${pad ? `padding:0 0 0 ${pad}px;` : ''}${cellBgCss(s)}white-space:nowrap;font-family:${FONT};font-size:${s.size}px;line-height:${s.size}px;font-weight:bold;color:${BRAND.white};"><a href="${SITE.url}" target="_blank" style="color:${BRAND.white};text-decoration:none;">Swift<span style="color:${BRAND.mint};">Servers</span></a></td>`);
      } else if (s.type === 'divider') {
        cells.push(`<td width="2" valign="middle" style="width:2px;font-size:0;line-height:0;"><img src="${esc(base)}divider.png" width="2" height="52" alt="" style="display:block;width:2px;height:52px;border:0;"></td>`);
      } else if (s.type === 'details') {
        const rows = s.lines.map((l, i) => {
          const mt = i === 0 ? 0 : s.lines.length > 3 ? 2 : (s.lines[i - 1].key === 'name' ? 5 : 6);
          const common = `font-family:${FONT};font-size:${l.size}px;line-height:${Math.round(l.size * 1.2)}px;font-weight:${l.weight === 700 ? 'bold' : 'normal'};white-space:nowrap;padding-top:${mt}px;`;
          if (l.key === 'website') {
            return `<tr><td style="${common}color:${l.fill};"><img src="${esc(base)}globe.png" width="${ICON_W}" height="${GLOBE_H}" alt="" style="display:inline-block;width:${ICON_W}px;height:${GLOBE_H}px;border:0;vertical-align:middle;margin-right:${ICON_GAP}px;"><a href="${SITE.url}" target="_blank" style="color:${l.fill};text-decoration:none;">${esc(l.text)}</a></td></tr>`;
          }
          if (l.key === 'email') {
            return `<tr><td style="${common}color:${BRAND.white};"><img src="${esc(base)}envelope.png" width="${ICON_W}" height="${ICON_H}" alt="" style="display:inline-block;width:${ICON_W}px;height:${ICON_H}px;border:0;vertical-align:middle;margin-right:${ICON_GAP}px;"><a href="mailto:${esc(l.raw)}" style="color:${BRAND.white};text-decoration:none;">${esc(l.text)}</a></td></tr>`;
          }
          return `<tr><td style="${common}color:${l.fill};">${esc(l.text)}</td></tr>`;
        }).join('');
        cells.push(`<td width="${w}" valign="middle" style="width:${w}px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${rows}</table></td>`);
      }
      cursor = x + w;
    }
    spacer(W - cursor);
    // The charcoal is always a 520x80 image (with or without mountains): dark-mode email clients
    // recolour CSS colours but not images. The CSS colour stays as a fallback.
    const bgFile = { left: 'scenery-bg-left.png', right: 'scenery-bg.png' }[model.scenery] || 'bg.png';
    const bgImg = ` background="${esc(base)}${bgFile}"`;
    const bgCss = `background-image:url('${esc(base)}${bgFile}');background-repeat:no-repeat;background-position:0 0;`;
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${W}" height="${H}" bgcolor="${BRAND.bg}"${bgImg} style="width:${W}px;height:${H}px;background-color:${BRAND.bg};${bgCss}border-collapse:separate;border-radius:${st.rounded ? 8 : 0}px;mso-table-lspace:0pt;mso-table-rspace:0pt;"><tr>${cells.join('')}</tr></table>`;
  }

  global.SwiftSignature = { SITE, globeSVG, W, H, BRAND, SCENE_W, CENTER_W, CENTER_FOCUS, SCENE_CLEAR, SCENERY, sceneryBackgroundSVG, sceneryCenterSVG, DEFAULTS, LOGO_SVG, LOGO_URI, layout, toSVG, toCanvas, toPNG, toHTML };
})(window);
