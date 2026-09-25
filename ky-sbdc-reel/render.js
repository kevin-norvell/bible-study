// Renders frames with headless Chromium. Usage:
//   node render.js <outDir> [frame,frame,...]   (serve this folder on :8765 first)
const path = require('path');
const fs = require('fs');
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [, , outDir, list] = process.argv;
const TOTAL = 900, WORKERS = 4;
const frames = list ? list.split(',').map(Number) : [...Array(TOTAL).keys()];
(async () => {
  const browser = await pw.chromium.launch();
  await Promise.all([...Array(WORKERS)].map(async (_, w) => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => console.error('pageerror', e.message));
    await page.goto('http://127.0.0.1:8765/index.html?t=0');
    await page.waitForFunction('window.READY === true');
    for (let i = w; i < frames.length; i += WORKERS) {
      const f = frames[i];
      const url = await page.evaluate(f => { window.renderFrame(f); return document.getElementById('c').toDataURL('image/png'); }, f);
      fs.writeFileSync(path.join(outDir, `f${String(f).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      if (f % 100 === 0) console.log('frame', f);
    }
  }));
  await browser.close();
})();
