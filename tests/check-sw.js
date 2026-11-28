// Checks that every file in sw.js CORE exists, and that every local script/stylesheet
// index.html loads is in CORE (so the app still opens offline). Run: node tests/check-sw.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const m = sw.match(/const CORE = (\[[\s\S]*?\]);/);
if (!m) { console.error('Could not find the CORE list in sw.js'); process.exit(1); }
const core = Function('return ' + m[1])();
const bad = [];
for (const f of core) {
  const p = path.join(root, f === './' ? 'index.html' : f);
  if (!fs.existsSync(p)) bad.push(`sw.js CORE lists ${f}, but that file does not exist`);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const local = [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+)"/g)].map(x => x[1])
  .filter(u => !/^(https?:|data:|\/\/)/.test(u) && !/manifest|icon/.test(u));
for (const u of local) if (!core.includes('./' + u)) bad.push(`index.html loads ${u}, but sw.js CORE does not list ./${u}`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`sw.js CORE ok: ${core.length} files exist; ${local.length} local scripts/styles are cached`);
