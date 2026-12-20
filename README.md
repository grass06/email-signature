# SwiftServers signature generator

A web app for making SwiftServers email signatures. **Live: https://grass06.github.io/email-signature/**

- Edit your name, job title and email, then watch the 520 × 80 preview update as you type.
- Pick a Classic, Compact or Reversed layout. You can toggle the logo, resize it (it stays in proportion) and turn rounded corners on or off.
- Export a PNG (exactly 520 × 80, or 2× for retina screens), copy the image, or copy or download table-based HTML with inline styles for Gmail and Outlook.

The logo is the original `assets/logo.svg`. `scripts/build-logo.js` embeds it byte for byte, and the HTML export loads `assets/logo.png`, which is rendered straight from that SVG.

## Development

No build step and no dependencies. Open `index.html` in a browser.

```sh
node scripts/build-logo.js   # after replacing assets/logo.svg
node scripts/run-tests.js    # headless Edge/Chrome: sizes, logo fidelity, long text, HTML export
```

## Hosted signature image

![SwiftServers email signature](signature-v3.png)

`https://raw.githubusercontent.com/grass06/email-signature/main/signature-v3.png`
