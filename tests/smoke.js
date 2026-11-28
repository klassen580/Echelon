// Boots Echelon in headless Chromium and fails on any page error or console error.
// No API keys and no outside requests: everything not served from this folder gets an empty reply.
// Run: node tests/smoke.js   (needs the playwright package and its Chromium)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root)) { s.writeHead(403); s.end(); return; }
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
});
const fail = [];
srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.fulfill({ status: 204, body: '' }));
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') fail.push(`console error: ${m.text()} (${m.location().url || ''})`); });
    page.on('pageerror', e => fail.push(`page error: ${e.message}`));
    page.on('requestfailed', r => { if (r.url().startsWith(base)) fail.push(`failed to load ${r.url()}`); });
    page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) fail.push(`HTTP ${r.status()} for ${r.url()}`); });

    await page.goto(base); await page.waitForTimeout(800);
    // fake settings with the app's real key name, then reload so start-up reads them
    await page.evaluate(() => localStorage.setItem('concordium.settings', JSON.stringify({ k_anthropic: 'sk-ant-TEST-NOT-REAL' })));
    await page.reload(); await page.waitForTimeout(1200);

    const tabs = { work: 'run', create: 'run', sum: 'sum', library: 'library', settings: 'settings' };
    for (const [tab, panel] of Object.entries(tabs)) {
      await page.click(`nav button[data-tab="${tab}"]`); await page.waitForTimeout(500);
      const st = await page.evaluate(p => { const el = document.getElementById('tab-' + p); return el && { hidden: el.hidden, text: el.innerText.trim().length }; }, panel);
      if (!st || st.hidden || st.text < 20) fail.push(`tab "${tab}" did not show its panel (${JSON.stringify(st)})`);
      else console.log(`tab ${tab}: ok (${st.text} characters)`);
    }
    const key = await page.inputValue('#k_anthropic');
    if (key !== 'sk-ant-TEST-NOT-REAL') fail.push('saved settings were not loaded into the Settings tab');
    const status = await page.evaluate(() => document.querySelector('#aistatus span.on')?.textContent);
    if (status !== 'Claude') fail.push(`status bar should show Claude connected, got ${status}`);
    // the version in the page must match version.json, or users get a wrong "update available"
    const vj = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
    const app = await page.evaluate(() => ({ version: APP.version, build: APP.build }));
    if (app.version !== vj.version || app.build !== vj.build) fail.push(`APP in js/boot.js is ${app.version}/${app.build} but version.json is ${vj.version}/${vj.build}`);
    await page.click('#vchip'); await page.waitForTimeout(200);
    if (!await page.$('#vpanel')) fail.push('version panel did not open');
  } catch (e) { fail.push('smoke test crashed: ' + e.message); }
  await browser.close(); srv.close();
  if (fail.length) { console.error('FAILED:\n' + fail.join('\n')); process.exit(1); }
  console.log('Smoke test passed');
});
