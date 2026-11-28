/* Echelon: App studio: building apps and webpages, Work/Create sections, team rules, approvals, council, training studio, markdown, improve, restyle and rebuild an app.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- studio: build apps and webpages ---------- */
const DEV_RULES = 'Write ONE complete, self-contained HTML file starting with <!DOCTYPE html>: inline CSS and JS; libraries only from cdnjs.cloudflare.com or cdn.jsdelivr.net with pinned versions; Google Fonts allowed. Mobile-first for Chrome on Android: viewport meta, 44px+ touch targets, no horizontal scrolling at 360px wide, readable in light and dark. Where the app should remember things, use localStorage wrapped in try/catch. No backend, no API keys, no external data calls unless the user asked. For artwork use exactly src="{{IMG:<id>}}" with the image ids given (or url({{IMG:<id>}}) in CSS); never invent other image URLs. Polished, distinctive design that fits the subject. Return ONLY the HTML, no explanation.';
const htmlOf = t => { const m = String(t).match(/```(?:html)?\s*([\s\S]*?)```/i); const h = (m ? m[1] : String(t)).trim(); const i = h.search(/<!DOCTYPE html|<html/i); return i >= 0 ? h.slice(i) : h; };
const DEMO_APP = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo app</title><style>body{font:16px system-ui;margin:0;background:#0f172a;color:#e2e8f0}main{max-width:520px;margin:auto;padding:20px}img{width:100%;border-radius:12px}button{font:inherit;min-height:48px;width:100%;border:0;border-radius:10px;background:#38bdf8;color:#04121f;margin-top:12px}.card{background:#1e293b;border-radius:14px;padding:18px;margin-top:14px;min-height:120px}</style></head><body><main><h1>Flashcards (demo)</h1><img src="{{IMG:s3}}" alt="Artwork"><div class="card" id="c">Tap to flip</div><button id="b">Next card</button></main><script>const cards=[['Question one','Answer one'],['Question two','Answer two']];let i=0,f=false;const c=document.getElementById('c');const show=()=>c.textContent=cards[i][f?1:0];c.onclick=()=>{f=!f;show()};document.getElementById('b').onclick=()=>{i=(i+1)%cards.length;f=false;show()};show();<\/script></body></html>`;

async function shrink(src, max = 1280){
  const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  if (!img) return src;
  const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.84);
}
async function inlineImages(src, results, data){
  let out = data && data.length ? src.replace(/\{\{DATA:(\d+)\}\}/g, (m, k) => data[+k] ?? m) : src;
  for (const [id, r] of Object.entries(results)) if (r.images.length && out.includes(`{{IMG:${id}}}`)) out = out.split(`{{IMG:${id}}}`).join(await shrink(r.images[r.pick ?? 0]));
  return out.replace(/\{\{IMG:[^}]*\}\}/g, 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
}
const SHIM = `<script>(function(){function M(){const d={};return{getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v)},removeItem:k=>{delete d[k]},clear:()=>{for(const k in d)delete d[k]},key:i=>Object.keys(d)[i]??null,get length(){return Object.keys(d).length}}}try{window.localStorage}catch(e){try{Object.defineProperty(window,'localStorage',{value:M()});Object.defineProperty(window,'sessionStorage',{value:M()})}catch(e2){}}})();<\/script>`;
const withShim = html => /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + SHIM) : SHIM + html;
function qaRun(html){
  return new Promise(resolve => {
    const errs = [];
    if (!/<meta[^>]+viewport/i.test(html)) errs.push('missing viewport meta tag');
    if (!/<title>/i.test(html)) errs.push('missing <title>');
    const probe = `<script>addEventListener('error',e=>parent.postMessage({qa:'err',m:(e.message||'resource failed to load')+(e.lineno?' (line '+e.lineno+')':'')},'*'),true);addEventListener('unhandledrejection',e=>parent.postMessage({qa:'err',m:'Unhandled promise: '+e.reason},'*'));<\/script>`;
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.cssText = 'position:absolute;left:-9999px;width:390px;height:800px';
    const onMsg = e => { if (e.source === f.contentWindow && e.data && e.data.qa === 'err') errs.push(String(e.data.m).slice(0, 200)); };
    addEventListener('message', onMsg);
    f.srcdoc = withShim(html).replace(/<head[^>]*>/i, m => m + probe);
    document.body.appendChild(f);
    setTimeout(() => { removeEventListener('message', onMsg); f.remove(); resolve([...new Set(errs)]); }, 3500);
  });
}
async function studioBuild(goal, results, prior){
  const imgs = Object.entries(results).filter(([, r]) => r.images.length).map(([id, r]) => `- ${id}: ${r.text.split('Shows: ')[1]?.split('. Critic')[0] || id}`).join('\n') || '(none)';
  const material = Object.entries(results).map(([id, r]) => `### ${id}\n${r.text}`).join('\n\n');
  const R = (r, c) => role('studio', 'app', r, c);
  let spec = prior?.spec;
  if (!prior) {
    R('Product planner', 'live'); log('Studio', 'app', 'Product planner writing the spec');
    spec = await claude('You are a product planner for small single-file web apps. Write a tight spec: purpose, users, screens and flows, features (must-have first), data to store, visual direction that fits the subject, and 5-8 acceptance checks. Keep it practical for one HTML file.', `REQUEST: ${goal}\n\nAVAILABLE ARTWORK (image ids):\n${imgs}\n\nMATERIAL FROM THE TEAMS:\n${material}`, {mock: '[demo spec] Flashcard app with flip and next.'});
    R('Product planner', 'done');
  }
  R('Developer', 'live'); log('Studio', 'app', prior ? `Developer building v${prior.version + 1}` : 'Developer writing the app');
  let html = htmlOf(await claude('You are a senior front-end developer. ' + DEV_RULES,
    prior ? `CURRENT APP (v${prior.version}):\n${prior.src}\n\nCHANGE REQUEST: ${prior.change}\n\nApply the change, keep everything else working, and return the complete updated file.\n\nAVAILABLE ARTWORK (image ids):\n${imgs}`
          : `SPEC:\n${spec}\n\nAVAILABLE ARTWORK (image ids):\n${imgs}\n\nMATERIAL:\n${material}`, {model: BLD(), max: 32000, mock: DEMO_APP}));
  R('Developer', 'done');
  R('Code reviewer', 'live'); log('Studio', 'app', 'Code reviewer checking for bugs and phone layout issues');
  html = htmlOf(await claude('You are a meticulous code reviewer. Find and fix bugs, broken logic, missing features from the spec, accessibility problems and layouts that break on a 360px-wide phone. ' + DEV_RULES + ' Return the complete corrected file.', `SPEC:\n${spec}\n${prior ? '\nLATEST CHANGE REQUEST: ' + prior.change + '\n' : ''}\nAPP:\n${html}`, {model: BLD(), max: 32000, mock: html}));
  R('Code reviewer', 'done');
  R('QA tester', 'live'); log('Studio', 'app', 'QA tester running the app');
  let errs = await qaRun(await inlineImages(html, results));
  if (errs.length) {
    log('Studio', 'app', 'QA found: ' + esc(errs.slice(0, 3).join('; ')) + ' - sending back to the developer', 'err');
    html = htmlOf(await claude('You are a senior front-end developer fixing errors found in testing. ' + DEV_RULES, `ERRORS FROM TESTING:\n${errs.join('\n')}\n\nAPP:\n${html}\n\nFix every error and return the complete file.`, {model: BLD(), max: 32000, mock: html}));
    errs = await qaRun(await inlineImages(html, results));
  }
  log('Studio', 'app', 'QA: ' + (errs.length ? esc(errs.join('; ')) : 'runs with no errors'), errs.length ? 'err' : 'ok');
  R('QA tester', 'done');
  return {spec, src: html};
}
async function showApp(run){
  const v = run.app.versions[run.app.versions.length - 1];
  const html = await inlineImages(v.src, run.results, run.app.data);
  $('appwrap').hidden = false; $('appver').textContent = v.version === 0 ? 'Preview: original' : `Preview: version ${v.version}`;
  $('preview').srcdoc = withShim(html);
  setFull(html);
  $('versions').innerHTML = run.app.versions.length > 1 ? run.app.versions.map((x, i) => `<button class="sm" data-ver="${i}">${x.version === 0 ? 'Original' : 'v' + x.version}${x.change && x.version ? ': ' + esc(x.change.slice(0, 24)) : ''}</button>`).join('') : '';
  return html;
}
const unbase = h => String(h).replace(/<base [^>]*data-echelon[^>]*>/gi, '');
async function appFiles(run){
  const v = run.app.versions[run.app.versions.length - 1], html = unbase(await inlineImages(v.src, run.results, run.app.data));
  const nm = run.app.mode === 'edit' ? run.app.name + ' improved' + (v.version > 1 ? ' v' + v.version : '') : run.title + (v.version > 1 ? ' v' + v.version : '');
  return [{label: 'app', name: fileName(nm, 'html'), blob: new Blob([html], {type: 'text/html'})}, ...run.files.filter(f => f.label === 'team notes' || f.label === 'change report')];
}
$('revise').onclick = async () => {
  const change = $('change').value.trim(); if (!CURRENT?.app) return; if (!change) { toast('Describe the change first'); return; }
  if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { toast('Add your Claude key in Settings'); return; }
  $('revise').disabled = true; $('board').hidden = false; drawBoard(false, 'app'); $('dirst').textContent = 'Studio revising';
  try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  try {
    const last = CURRENT.app.versions[CURRENT.app.versions.length - 1];
    let src;
    if (CURRENT.app.mode === 'edit') {
      CUR_RULES = rulesFor('create'); $('agents').innerHTML = improveBoard(false);
      src = (await editPass('Developer', `Make this change: ${change}`, last.src)).src;
      const errs = await qaRun(await inlineImages(src, CURRENT.results, CURRENT.app.data));
      if (errs.length) { log('Studio', 'app', 'QA found: ' + esc(errs.slice(0, 3).join('; ')), 'err'); src = (await editPass('Developer', 'Fix these errors found when running the app:\n' + errs.join('\n'), src)).src; }
      else log('Studio', 'app', 'QA: runs with no errors', 'ok');
    } else src = (await studioBuild(CURRENT.goal, CURRENT.results, {spec: CURRENT.app.spec, src: last.src, version: last.version, change})).src;
    CURRENT.app.versions.push({version: last.version + 1, src, change});
    CURRENT.files = await appFiles(CURRENT); await dbPut('runs', CURRENT);
    downloadButtons(CURRENT.files); await showApp(CURRENT); $('change').value = ''; $('dirst').textContent = 'Done';
    log('Studio', 'app', `<b>Version ${last.version + 1} ready</b>`, 'ok'); $('appwrap').scrollIntoView({behavior: 'smooth'});
  } catch (e) { log('Studio', 'app', 'Revision failed: ' + esc(e.message), 'err'); toast('Revision failed: ' + e.message); }
  $('revise').disabled = false; try { await wake?.release(); } catch (e) {} wake = null;
};
document.addEventListener('click', async e => {
  const i = e.target.dataset.ver; if (i == null || !CURRENT?.app) return;
  const v = CURRENT.app.versions[+i], html = await inlineImages(v.src, CURRENT.results, CURRENT.app.data);
  $('preview').srcdoc = withShim(html); $('appver').textContent = v.version === 0 ? 'Preview: original' : `Preview: version ${v.version}`; setFull(html);
});


/* ---------- sections: Work and Create ---------- */
const OUTPUTS = {
  work: [['pptx','PowerPoint deck'],['tomaster','Update a deck to my master'],['course','Full course (all modules)'],['drill','Procedure / memory-item trainer'],['lesson','Lesson plan'],['grading','CBTA grading sheet'],['debrief','Sim debrief form'],['quiz','Quiz / exam bank'],['cards','Memory-item flashcards'],['scenario','Scenario / LOFT script'],['cbta','Objectives → CBTA map'],['text','Document'],['ask','Ask the library'],['council','Ask the council']],
  create: [['pptx','PowerPoint deck'],['tomaster','Update a deck to my master'],['app','App or webpage'],['improve','Improve my app'],['restyle','Restyle my app (look and pictures)'],['rebuild','Rebuild from a website'],['appimages','Pictures for my app'],['text','Document'],['council','Ask the council']]
};
const COUNT = {course:['Modules (approx.)',5], drill:['Procedures (approx.)',6], pptx:['Slides (approx.)',10], quiz:['Questions',15], cards:['Cards',20], cbta:['Objectives (approx.)',8]};
const EXAMPLE = {work:'Build a ground school deck on the 737 MAX hydraulic system with 3 illustrations', create:'Make a fun quiz app for my kids about planets with bright illustrations'};
const OUT_DESC = {
  drill: n => `An interactive procedure and memory-item trainer covering about ${n} procedures, flows or memory items, built by the Training studio at the end. Plan only the content steps it needs (Claude teams pulling exact procedure wording from the library). No images.`,
  lesson: () => 'A detailed instructor lesson plan written by the Training studio at the end. Plan only the content steps it needs. No images.',
  grading: () => 'A CBTA grading sheet for this session, written by the Training studio at the end. Plan only the content steps it needs. No images.',
  debrief: () => 'A simulator debrief form for this session, written by the Training studio at the end. Plan only the content steps it needs. No images.',
  quiz: n => `A quiz / exam bank of about ${n} multiple-choice questions, written by the Training studio at the end. Plan only the content steps it needs (Claude teams gathering and structuring the material). No images unless asked.`,
  cards: n => `About ${n} memory-item flashcards, written by the Training studio at the end. Plan only the content steps it needs. No images.`,
  scenario: () => 'A scenario / LOFT script written by the Training studio at the end. Plan only the content steps it needs (systems, procedures, threats). No images unless asked.',
  cbta: n => `About ${n} learning objectives mapped to ICAO competencies, written by the Training studio at the end. Plan only the content steps it needs.`
};
function setMode(m){
  MODE = m; try { renderSpaceSelect(); } catch (e) {} const w = m === 'work';
  $('modetitle').textContent = w ? 'Work' : 'Create';
  $('modepill').textContent = w ? ($('outside').checked ? 'Library + flagged outside' : 'Library only') : 'Open';
  $('modehint').textContent = w ? 'Everything here is built only from the documents in your Library, with page citations. No web research and no general knowledge for technical content.' : 'Apps, webpages, decks and ideas for anything. Web research is on. Tick "Use my library" to ground it in your documents.';
  $('projrow').hidden = !w; $('uselibrow').hidden = w; $('outrow').hidden = !w; LIBVIEW = m; document.querySelectorAll('[data-libview]').forEach(x => x.setAttribute('aria-pressed', x.dataset.libview === m));
  const cur = $('otype').value;
  $('otype').innerHTML = OUTPUTS[m].map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  if (OUTPUTS[m].some(o => o[0] === cur)) $('otype').value = cur;
  if (!$('goal').dataset.touched) $('goal').value = EXAMPLE[m];
  $('histtitle').textContent = w ? 'Work projects' : 'Recent creations'; renderIdle();
  outChanged(); renderHistory(); renderLibrary();
}
const DECKIN = o => o === 'redesign' || o === 'tomaster';
function outChanged(){
  const o = $('otype').value, c = COUNT[o];
  $('nwrap').hidden = !c; if (c) { $('nlabel').textContent = c[0]; if (!$('nslides').dataset.touched) $('nslides').value = c[1]; }
  $('goallabel').textContent = o === 'council' ? 'Your question for the council' : o === 'ask' ? 'Your question for the library' : o === 'rebuild' ? 'Anything to change in the new site? (optional)' : o === 'appimages' ? 'The pictures, one per line: name: what it shows (add wide, square, tall, icon, thumb or banner in brackets)' : (o === 'improve' || o === 'restyle') ? 'Anything to focus on? (optional)' : o === 'redesign' ? 'Anything else to change? (optional)' : o === 'tomaster' ? 'Title prefix for this deck (optional, e.g. FMA)' : 'What should the team make?';
  $('uprow').hidden = o !== 'improve' && o !== 'restyle'; $('rbrow').hidden = o !== 'rebuild'; $('airow').hidden = o !== 'appimages'; $('sugrow').hidden = o !== 'improve'; $('deckrow').hidden = !DECKIN(o); $('rdopts').hidden = o !== 'redesign'; $('tmhint').hidden = o !== 'tomaster';
  const libSide = !DECKIN(o); $('pickwrap').hidden = !libSide && MODE === 'work'; $('outrow').hidden = MODE !== 'work' || !libSide;
  $('narrrow').hidden = !(o === 'pptx' && (S.k_gemini || $('demo').checked));
  $('bgrow').hidden = !((o === 'pptx' && masterFor(MODE)) || (o === 'tomaster' && MASTER));
  if ((o === 'improve' || o === 'restyle' || o === 'rebuild' || DECKIN(o)) && !$('goal').dataset.touched) $('goal').value = '';
}
$('otype').onchange = outChanged; $('demo').addEventListener('change', outChanged);
$('updeck').onchange = () => { const f = $('updeck').files[0]; $('deckinfo').textContent = f ? `${f.name} · ${(f.size / 1048576).toFixed(1)} MB` : ''; };
try { $('eco').checked = ls.get('concordium.eco') === '1'; } catch (e) {}
$('eco').addEventListener('change', () => { if ($('eco').checked) $('best').checked = false; ls.set('concordium.eco', $('eco').checked ? '1' : '0'); });
$('best').addEventListener('change', () => { if ($('best').checked && $('eco').checked) { $('eco').checked = false; ls.set('concordium.eco', '0'); } });
$('upfile').onchange = () => { const f = $('upfile').files[0]; $('upinfo').textContent = f ? `${f.name} · ${Math.round(f.size / 1024)} KB` : ''; if (f) $('upurl').value = ''; };
$('upurl').oninput = () => { if ($('upurl').value.trim()) { $('upfile').value = ''; $('upinfo').textContent = ''; } };
// fetch an app by its web address: GitHub Pages sites and GitHub file links allow this; most other sites block it
function ghRaw(u){
  let m = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i); if (m) return [`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}`, m[4].split('/').pop()];
  m = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)\/?$/i); if (m) return [`https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/index.html`, m[2] + '.html'];
  return null;
}
async function appFromUrl(raw){
  let u = raw.trim(); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  const gh = ghRaw(u); let url = gh ? gh[0] : u, name = gh ? gh[1] : '';
  if (!name) { const path = new URL(u).pathname.split('/').filter(Boolean); const last = path[path.length - 1] || new URL(u).hostname.split('.')[0];
    name = /\.html?$/i.test(last) ? last : (last || 'site') + '.html'; }
  let r; try { r = await fetch(url, {cache: 'no-store'}); }
  catch (e) { throw new Error(`that website doesn't let other sites read its pages (only GitHub sites do). Open it in your browser, save the page as a .html file, and upload that instead`); }
  if (!r.ok) throw new Error(`couldn't open ${url} (HTTP ${r.status}). Check the address`);
  let text = await r.text(); if (!/<html|<body|<script|<div/i.test(text)) throw new Error('that address didn\'t return a web page');
  // pictures kept as separate files (images/...) load from the site in Echelon's previews; this tag is removed again from every file Echelon gives back
  const dir = url.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  if (!/<base\s/i.test(text)) text = /<head[^>]*>/i.test(text) ? text.replace(/<head[^>]*>/i, m => `${m}<base href="${dir}" data-echelon>`) : `<base href="${dir}" data-echelon>` + text;
  const ext = [...text.matchAll(/<(?:script[^>]+src|link[^>]+rel=["']?stylesheet[^>]*href)=?["']?([^"' >]+)/gi)].map(m => m[1]).filter(h => !/^(https?:)?\/\//i.test(h) && !/^data:/i.test(h));
  if (ext.length) log('Studio', 'improve', `This site also loads ${ext.length} separate file(s) (${esc(ext.slice(0, 3).join(', '))}${ext.length > 3 ? '...' : ''}); Echelon edits only the page itself`, 'err');
  log('Studio', 'improve', `Fetched ${esc(name)} from ${esc(url)} (${Math.round(text.length / 1024)} KB)`, 'ok');
  return new File([text], name, {type: 'text/html'});
}
const appSource = async () => $('upfile').files[0] || ($('upurl').value.trim() ? await appFromUrl($('upurl').value) : null);
$('goal').oninput = () => $('goal').dataset.touched = 1; $('nslides').oninput = () => $('nslides').dataset.touched = 1;

/* ---------- team rules (learned from feedback) ---------- */
let RULES = JSON.parse(ls.get('concordium.rules') || '[]');
const saveRules = () => { ls.set('concordium.rules', JSON.stringify(RULES)); renderRules(); try { scheduleSync(); } catch (e) {} };
const scopeRule = m => !S.scope || !S.scope.trim() || !['work', 'sum', 'web'].includes(m) ? '' : m === 'sum'
  ? `\n\nOUR OPERATION: ${S.scope.trim()}\nFocus the summary on what applies to this operation. If the document also covers things that don't apply (for example other aircraft categories), say so in one line instead of summarizing them, unless the user's focus asks for them.`
  : `\n\nOUR OPERATION (applies to everything you produce): ${S.scope.trim()}\nLeave out rules, procedures and content that don't apply to this operation, unless the task explicitly asks for them. Don't mention what you left out unless it matters.`;
const rulesFor = m => { const r = RULES.filter(x => x.scope === 'all' || x.scope === (m === 'web' ? 'work' : m)).map(x => '- ' + x.text); return scopeRule(m) + (r.length ? '\n\nSTANDING RULES FROM THE USER (always follow these):\n' + r.join('\n') : ''); };
function renderRules(){
  $('rules').innerHTML = RULES.length ? RULES.map(r => `<div class="item"><div>${esc(r.text)}<small>${{all:'Everywhere',work:'Work only',create:'Create only'}[r.scope]}</small></div><button class="sm" data-delrule="${esc(r.id)}">Remove</button></div>`).join('') : '<p class="hint">No rules yet.</p>';
}
document.addEventListener('click', e => { if (e.target.dataset.delrule) { RULES = RULES.filter(r => r.id !== e.target.dataset.delrule); saveRules(); } });
$('addrule').onclick = () => { const t = $('newrule').value.trim(); if (!t) return; RULES.push({id: uid(), text: t, scope: $('newrulescope').value}); $('newrule').value = ''; saveRules(); toast('Rule added'); };
$('teach').onclick = async () => {
  const fb = $('lesson').value.trim(); if (!fb) { toast('Write what to change first'); return; }
  const scope = $('lessonscope').value === 'all' ? 'all' : (CURRENT?.mode || MODE);
  if (opBusy()) return; $('teach').disabled = true; DEMO = $('demo').checked; CUR_RULES = '';
  try {
    let out = [fb];
    if (!DEMO && S.k_anthropic) {
      const j = jsonOf(await claude('Turn the user\'s feedback on a training-material run into 1-3 short, general, reusable instructions for an AI team (imperative, under 25 words each). Keep the user\'s specifics (names, colours, formats). Return ONLY JSON: {"rules": [str]}', `WHAT WAS MADE: ${CURRENT?.otype} - ${CURRENT?.goal}\n\nFEEDBACK: ${fb}`, {max: 400}));
      if (Array.isArray(j.rules) && j.rules.length) out = j.rules;
    }
    out.forEach(t => RULES.push({id: uid(), text: String(t).trim(), scope})); saveRules();
    $('lesson').value = ''; toast(`Saved ${out.length} rule${out.length > 1 ? 's' : ''}. See Settings → Team rules`);
  } catch (e) { toast('Could not save: ' + e.message); }
  $('teach').disabled = false;
};
renderRules();

/* ---------- approval checkpoints ---------- */
function gate(html, collect, est){
  return new Promise((resolve, reject) => {
    const g = $('gate'); g.hidden = false; g.innerHTML = html + '<div class="btns"><button class="go" id="g_ok" style="margin-top:6px">Approve and continue</button><button id="g_no">Cancel run</button></div>';
    // the main tick box of each row: select all / none, a live count and (optionally) a live cost estimate
    const boxes = [...g.querySelectorAll('.gi > label > input[type=checkbox]')];
    if (boxes.length > 1) {
      const bar = document.createElement('div'); bar.className = 'gbar';
      bar.innerHTML = '<span id="g_cnt"></span><span id="g_est"></span><span class="gbtns"><button class="sm" id="g_all" type="button">Select all</button><button class="sm" id="g_none" type="button">Select none</button></span>';
      g.querySelector('h3').after(bar);
      const upd = () => { const n = boxes.filter(b => b.checked).length; $('g_cnt').textContent = `${n} of ${boxes.length} selected`; if (est) $('g_est').innerHTML = est(n); boxes.forEach(b => b.closest('.gi').classList.toggle('off', !b.checked)); };
      boxes.forEach(b => b.addEventListener('change', upd));
      $('g_all').onclick = () => { boxes.forEach(b => b.checked = true); upd(); };
      $('g_none').onclick = () => { boxes.forEach(b => b.checked = false); upd(); };
      upd();
    }
    g.scrollIntoView({behavior: 'smooth'});
    $('g_ok').onclick = () => { let v; try { v = collect(); } catch (e) { toast(e.message); return; } g.hidden = true; g.innerHTML = ''; resolve(v); };
    $('g_no').onclick = () => { g.hidden = true; g.innerHTML = ''; reject(new Error('cancelled by you')); };
  });
}
const approvePlan = (p, est) => gate(`<h3>Approve the plan</h3><p class="hint" style="color:var(--go)">${est || ''}</p><p class="hint">Untick steps to skip them, or edit what each team does.</p>` +
  p.steps.map((s, i) => `<div class="gi"><label><input type="checkbox" id="gp_c${i}" checked> ${s.id} · ${AGENTS[s.agent].n}, ${s.team.replace('_', ' ')}${s.needs.length ? ' (after ' + s.needs.join(', ') + ')' : ''}</label><textarea id="gp_t${i}" aria-label="Task for ${s.id}">${esc(s.task)}</textarea>${s.team === 'images' && BANK.length ? `<select id="gp_b${i}" aria-label="Image source for ${s.id}" style="margin-top:6px"><option value="">Draw a new image</option>${BANK.map(b => `<option value="${esc(b.id)}"${s.bank === b.id ? ' selected' : ''}>Use from bank: ${esc(b.title.slice(0, 60))}</option>`).join('')}</select>` : ''}</div>`).join(''),
  () => { const keep = p.steps.filter((s, i) => { s.task = $('gp_t' + i).value.trim() || s.task; const bs = $('gp_b' + i); if (bs) { if (bs.value) s.bank = bs.value; else delete s.bank; } return $('gp_c' + i).checked; });
    if (!keep.length) throw new Error('Keep at least one step'); const ids = new Set(keep.map(s => s.id)); keep.forEach(s => s.needs = s.needs.filter(n => ids.has(n))); return {...p, steps: keep}; });
const approveCourse = (d, est) => gate(`<h3>Approve the course: ${esc(d.title)}</h3><p class="hint" style="color:var(--go)">${est}</p><p class="hint">${esc(d.summary || '')} Edit module titles and focus, choose what to build for each, or untick a module to skip it.</p>` +
  d.modules.map((m, i) => `<div class="gi"><label><input type="checkbox" id="gc_c${i}" checked> Module ${i + 1}</label><textarea id="gc_t${i}" aria-label="Module ${i + 1}" style="min-height:90px">${esc([m.title, m.focus, ...(m.objectives || []).map(o => '- ' + o)].join('\n'))}</textarea>
    <div class="chips" style="margin-top:6px">${[['pptx', 'Deck'], ['quiz', 'Quiz'], ['cards', 'Flashcards'], ['drill', 'Trainer']].map(([v, l]) => `<label class="chip"><input type="checkbox" id="gc_${v}${i}"${(m.outputs || []).includes(v) ? ' checked' : ''}> ${l}</label>`).join('')}</div></div>`).join(''),
  () => { const mods = d.modules.map((m, i) => { const L = $('gc_t' + i).value.split('\n').map(x => x.trim()).filter(Boolean);
      return $('gc_c' + i).checked ? {...m, title: L[0] || m.title, focus: L[1] && !L[1].startsWith('- ') ? L[1] : m.focus, objectives: L.filter(x => x.startsWith('- ')).map(x => x.slice(2)), outputs: ['pptx', 'quiz', 'cards', 'drill'].filter(v => $(`gc_${v}${i}`).checked)} : null; }).filter(m => m && m.outputs.length);
    if (!mods.length) throw new Error('Keep at least one module with something to build'); return {...d, modules: mods}; });
const approveSlides = spec => gate(`<h3>Approve the slide outline</h3><p class="hint">First line is the slide title, each line after it is a bullet. Untick to drop a slide.</p>` +
  (spec.slides || []).map((sl, i) => `<div class="gi"><label><input type="checkbox" id="gs_c${i}" checked> Slide ${i + 2}${sl.image ? ' · image ' + esc(sl.image) : ''}</label><textarea id="gs_t${i}" aria-label="Slide ${i + 2}" style="min-height:110px">${esc([sl.title, ...(sl.bullets || [])].join('\n'))}</textarea></div>`).join(''),
  () => ({...spec, slides: spec.slides.filter((sl, i) => { const L = $('gs_t' + i).value.split('\n').map(x => x.trim()).filter(Boolean); if (L.length) { sl.title = L[0]; sl.bullets = L.slice(1); } return $('gs_c' + i).checked; })}));
const approveItems = (title, items, label, est) => gate(`<h3>${title}</h3><p class="hint">Tap a row to tick or untick it. You can fix wording in the downloaded file.</p>` +
  items.map((it, i) => `<div class="gi"><label><input type="checkbox" id="gi_c${i}" checked><span>${i + 1}. ${esc(label(it))}</span></label></div>`).join(''),
  () => { const k = items.filter((_, i) => $('gi_c' + i).checked); if (!k.length) throw new Error('Keep at least one'); return k; }, est);

/* ---------- council ---------- */
async function council(q, mode, useLib){
  const members = [['Claude', p => claude(C_SYS, p)], ['ChatGPT', p => gptText(C_SYS, p)]];
  if (hasGem()) members.push(['Gemini', p => gemini(C_SYS, p, {model: S.m_gem_review})]);
  if (mode === 'create' || OUTSIDE) members.push([S.k_perplexity && !pplxBlocked ? 'Perplexity' : 'Claude web', p => research(C_SYS, p)]);
  let sources = '';
  if (useLib && !OUTSIDE && (!LIB || !LIB.search(q, 8).length)) throw new Error('none of the approved documents match this question, so the council was not asked (nothing was sent). Try other words or tick other folders.');
  if (useLib && LIB) { const hits = LIB.search(q, 8); hits.forEach(h => USED.add(LIB.cite(h))); sources = hits.map(h => `[${LIB.cite(h)}]\n${h.text}`).join('\n\n'); log('Library', '', `${hits.length} approved passages given to every member`); }
  $('agents').innerHTML = members.map(([n]) => `<div class="agent"><h3 class="Council">${n}</h3><div class="role live" id="cm-${slug(n)}"><span class="dot"></span>Answering</div></div>`).join('') + `<div class="agent"><h3 class="Council">Chair (Claude)</h3><div class="role" id="cm-chair"><span class="dot"></span>Compare and decide</div></div>`;
  const prompt = `QUESTION: ${q}\n` + (sources ? (OUTSIDE ? `\nAPPROVED SOURCE EXCERPTS (use these first and cite them like [FCOM Vol 1 Rev 47, p.12]; you may add outside knowledge, but tag every outside fact [UNVERIFIED: source]):\n${sources}\n` : `\nAPPROVED SOURCE EXCERPTS (answer ONLY from these and cite them like [FCOM Vol 1 Rev 47, p.12]; if they don't cover it, say "not covered by the library"):\n${sources}\n`) : '');
  log('Council', '', `asking ${members.map(m => m[0]).join(', ')} in parallel`);
  const answers = await Promise.all(members.map(async ([n, fn]) => {
    try { const a = await fn(prompt); $('cm-' + slug(n)).className = 'role done'; log('Council', '', `${n} answered`, 'ok'); return [n, a]; }
    catch (e) { $('cm-' + slug(n)).className = 'role'; log('Council', '', `${n} failed: ${esc(e.message)}`, 'err'); return [n, `(no answer: ${e.message})`]; }
  }));
  $('cm-chair').className = 'role live'; log('Council', '', 'Chair comparing the answers');
  const names = answers.map(a => a[0]);
  const verdict = await claude(`You chair a council of AI models. Compare their answers to the user's question carefully and honestly.${sources ? ' The APPROVED SOURCE EXCERPTS are the authority: where a member disagrees with them, the excerpt wins.' : ''}${OUTSIDE ? ' Outside information is allowed but must stay labelled: every point in your answer that is not backed by an approved excerpt MUST carry [UNVERIFIED: source].' : ''} Write Markdown with exactly these sections:\n## Answer\nThe best-supported answer, concise, with citations where available.\n## Where they agree\nBullets.\n## Where they disagree\nA table: | Point | ${names.join(' | ')} | Most likely right, and why |. Write "None" if they fully agree.\n## Check before using\nAnything uncertain, unsupported or safety-critical, marked [VERIFY].`,
    prompt + '\n\n' + answers.map(([n, a]) => `### ${n}'s answer\n${a}`).join('\n\n'), {model: DIR(), max: 4000,
    mock: `## Answer\nDemo consensus answer to: ${q}\n\n## Where they agree\n- Point one\n- Point two\n\n## Where they disagree\n| Point | ${names.join(' | ')} | Most likely right, and why |\n|---|${names.map(() => '---').join('|')}|---|\n| Example detail | ${names.map((n, i) => i ? 'Says B' : 'Says A').join(' | ')} | A, it matches the source [VERIFY] |\n\n## Check before using\n- [VERIFY] Example detail${OUTSIDE ? '\n- Extra outside detail [UNVERIFIED: general knowledge]' : ''}`});
  $('cm-chair').className = 'role done';
  return {verdict, answers};
}
const C_SYS = 'Answer the question accurately and directly. Lead with the answer, then the key supporting points. Be explicit about uncertainty. End with one line: "Confidence: high / medium / low" and why.';

/* ---------- training studio ---------- */
const COMPETENCIES = 'APK Application of knowledge; PRO Application of procedures and compliance with regulations; COM Communication; FPA Flight path management - automation; FPM Flight path management - manual control; LTW Leadership and teamwork; PSD Problem solving and decision making; SAW Situation awareness and management of information; WLM Workload management';
const TRAIN = {
  quiz: {writer: n => `Write ${n} multiple-choice questions that test understanding, not trivia. Each: one unambiguous correct answer, three plausible distractors, a short explanation, and the source citation. Return ONLY JSON: {"title": str, "items": [{"q": str, "options": [4 strings], "answer": index 0-3, "explanation": str, "source": str, "competency": ICAO code or ""}]}`,
         reviewer: 'Check every question against the material: fix wrong answer keys, remove ambiguity, make distractors plausible but clearly wrong, keep citations. Drop any question the material does not support. Return the corrected JSON in the same schema.',
         check: j => (j.items || []).filter(it => !(Array.isArray(it.options) && it.options.length === 4 && Number.isInteger(+it.answer) && +it.answer >= 0 && +it.answer < 4 && new Set(it.options).size === 4 && it.q)).length,
         label: it => it.q},
  cards: {writer: n => `Write ${n} flashcards for memorising items exactly (memory items, limitations, callouts, key numbers). Front: a short prompt. Back: the exact wording from the source. Return ONLY JSON: {"title": str, "items": [{"front": str, "back": str, "source": str}]}`,
          reviewer: 'Check every card back against the material word for word; correct any drift; remove anything not supported. Return the corrected JSON in the same schema.',
          check: j => (j.items || []).filter(it => !(it.front && it.back)).length, label: it => it.front},
  drill: {writer: n => `Write about ${n} procedures, flows or memory items for drill practice. Copy every step's wording exactly from the source. Each step: the action, the expected response or callout (if any), and whether it is a memory item. Return ONLY JSON: {"title": str, "items": [{"name": str, "trigger": "when it is used", "steps": [{"action": str, "response": str, "memory": true|false}], "source": str}]}`,
         reviewer: 'Check every procedure against the material word for word and step order; fix drift, missing or extra steps, and wrong memory-item flags; drop anything not supported. Return the corrected JSON in the same schema.',
         check: j => (j.items || []).filter(it => !(it.name && Array.isArray(it.steps) && it.steps.length && it.steps.every(st => st && st.action))).length, label: it => `${it.name} (${(it.steps || []).length} steps)`},
  cbta: {writer: n => `Write about ${n} measurable learning objectives for this course and map each to the ICAO pilot competencies (${COMPETENCIES}). Return ONLY JSON: {"title": str, "items": [{"objective": str, "competencies": [codes], "behaviours": [observable behaviours], "assessment": "how it is assessed", "source": str}]}`,
         reviewer: 'Check objectives are measurable (action verb, condition, standard), competency codes are valid and genuinely fit, and behaviours are observable. Return the corrected JSON in the same schema.',
         check: j => (j.items || []).filter(it => !(it.objective && (it.competencies || []).length)).length, label: it => it.objective}
};
async function trainingKit(otype, goal, results, n){
  const R = (r, c) => role('trainer', 'kit', r, c);
  const material = Object.entries(results).map(([id, r]) => `### ${id}\n${r.text}`).join('\n\n');
  let src = '';
  if (LIB) { const hits = LIB.search(goal + ' ' + material.slice(0, 800), 10); hits.forEach(h => USED.add(LIB.cite(h))); src = '\n\nAPPROVED SOURCE EXCERPTS:\n' + hits.map(h => `[${LIB.cite(h)}]\n${h.text}`).join('\n\n'); }
  const rule = LIB ? '\n\n' + (OUTSIDE ? OUTSIDE_RULES + ' For each item, set "source" to the approved citation, or start it with "UNVERIFIED:" when the item relies on outside information.' : SOURCE_RULES) : '';
  if (DOCKIT[otype]) {
    const K = DOCKIT[otype];
    R('Item writer', 'live'); log('Trainer', 'kit', `${K.who} drafting the ${K.name}`);
    let md = await claude(K.sys + ' ICAO competencies: ' + COMPETENCIES + '.' + rule, `REQUEST: ${goal}\n\nMATERIAL:\n${material}${src}`, {max: 8000, mock: K.mock});
    R('Item writer', 'done'); R('Reviewer', 'live'); log('Trainer', 'kit', 'Senior training captain reviewing it');
    md = await claude('You are a senior training captain and standards instructor. Review this ' + K.name + ' for accuracy against the material, practicality in a real training session, fair and observable assessment, and completeness. ' + REVIEW + rule, `${K.name.toUpperCase()}:\n${md}\n\nMATERIAL:\n${material}${src}`, {max: 8000, mock: md});
    R('Reviewer', 'done'); R('QA', 'done');
    return {md, title: (md.match(/^#\s+(.+)/m) || [, K.name])[1]};
  }
  if (otype === 'scenario') {
    R('Item writer', 'live'); log('Trainer', 'kit', 'Scenario writer drafting the LOFT script');
    let md = await claude('You write airline LOFT / scenario-based training scripts. Markdown with sections: Overview and objectives; Aircraft and crew setup; Weather, NOTAMs and conditions; Event sequence (table: Phase | Trigger | Expected crew actions | Competencies observed | Instructor notes); Possible deviations and how to handle them; Debrief points mapped to ICAO competencies (' + COMPETENCIES + ').' + rule, `REQUEST: ${goal}\n\nMATERIAL:\n${material}${src}`, {max: 8000, mock: `# Demo LOFT scenario\n\n## Overview and objectives\n- Demo objective\n\n## Event sequence\n| Phase | Trigger | Expected crew actions | Competencies observed | Instructor notes |\n|---|---|---|---|---|\n| Climb | Demo event | Demo actions [VERIFY] | PSD, WLM | Watch for X |\n\n## Debrief points\n- PSD: demo`});
    R('Item writer', 'done'); R('Reviewer', 'live'); log('Trainer', 'kit', 'Training captain reviewing realism and accuracy');
    md = await claude('You are a senior training captain. Review this scenario for realism, procedural accuracy against the material, sensible timing and fair assessment. ' + REVIEW + rule, `SCENARIO:\n${md}\n\nMATERIAL:\n${material}${src}`, {max: 8000, mock: md});
    R('Reviewer', 'done'); R('QA', 'done');
    return {md, title: (md.match(/^#\s+(.+)/m) || [, 'Scenario'])[1]};
  }
  const T = TRAIN[otype];
  R('Item writer', 'live'); log('Trainer', 'kit', `Item writer drafting ${n} ${otype === 'cbta' ? 'objectives' : otype === 'cards' ? 'cards' : 'questions'}`);
  let j = jsonOf(await claude('You are an expert airline training developer.' + rule, `REQUEST: ${goal}\n\n${T.writer(n)}\n\nMATERIAL:\n${material}${src}`, {max: 12000, mock: JSON.stringify(OUTSIDE ? {...DEMO_KIT[otype], items: DEMO_KIT[otype].items.map((it, k) => k ? {...it, source: 'UNVERIFIED: general knowledge'} : it)} : DEMO_KIT[otype])}));
  R('Item writer', 'done'); R('Reviewer', 'live'); log('Trainer', 'kit', 'Reviewer checking every item against the sources');
  j = jsonOf(await claude('You are a meticulous training standards reviewer.' + rule, `${T.reviewer}\n\nITEMS:\n${JSON.stringify(j)}\n\nMATERIAL:\n${material}${src}`, {max: 12000, mock: JSON.stringify(j)}));
  R('Reviewer', 'done'); R('QA', 'live');
  const bad = T.check(j); j.items = (j.items || []).filter(it => T.check({items: [it]}) === 0);
  log('Trainer', 'kit', `QA: ${j.items.length} items valid${bad ? `, ${bad} malformed removed` : ''}`, bad ? 'err' : 'ok'); R('QA', 'done');
  return j;
}
const DEMO_KIT = {
  drill: {title: 'Demo procedure trainer', items: [{name: 'Demo procedure A', trigger: 'Demo trigger', steps: [{action: 'Demo step one', response: 'Demo callout', memory: true}, {action: 'Demo step two', response: '', memory: true}, {action: 'Demo step three', response: '', memory: false}], source: 'Demo, p.1'}, {name: 'Demo procedure B', trigger: 'Another trigger', steps: [{action: 'Step one', response: '', memory: false}, {action: 'Step two', response: 'Checked', memory: false}], source: 'Demo, p.2'}]},
  quiz: {title: 'Demo quiz', items: [{q: 'Demo question one?', options: ['Right answer', 'Wrong A', 'Wrong B', 'Wrong C'], answer: 0, explanation: 'Demo explanation.', source: 'Demo source, p.1', competency: 'APK'}, {q: 'Demo question two?', options: ['Wrong A', 'Wrong B', 'Right answer', 'Wrong C'], answer: 2, explanation: 'Demo explanation.', source: 'Demo source, p.2', competency: 'PRO'}]},
  cards: {title: 'Demo flashcards', items: [{front: 'Demo memory item 1', back: 'Exact wording one', source: 'Demo, p.1'}, {front: 'Demo limitation', back: 'Exact value', source: 'Demo, p.2'}]},
  cbta: {title: 'Demo objectives', items: [{objective: 'Demo: identify the system components', competencies: ['APK'], behaviours: ['Names components'], assessment: 'Oral check', source: 'Demo, p.1'}, {objective: 'Demo: apply the checklist', competencies: ['PRO', 'WLM'], behaviours: ['Completes checklist'], assessment: 'Sim observation', source: 'Demo, p.3'}]}
};
const csv = rows => rows.map(r => r.map(c => { const v = String(c ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n');
const jsonForScript = o => JSON.stringify(o).replace(/</g, '\\u003c');
const KIT_CSS = `<style>:root{color-scheme:light dark}body{margin:0;font:17px/1.5 system-ui,sans-serif;background:#0a1024;color:#eef2ff}main{max-width:640px;margin:0 auto;padding:20px 16px 40px}h1{font-size:22px;margin:0 0 4px}.m{color:#9aa6c8;font-size:14px}.card{background:#111a38;border:1px solid #26305a;border-radius:14px;padding:18px;margin-top:16px}button{font:inherit;min-height:48px;border-radius:10px;border:1px solid #26305a;background:#0e1630;color:#eef2ff;padding:0 16px;cursor:pointer}.opt{display:block;width:100%;text-align:left;margin-top:8px;padding:12px}.ok{border-color:#38bdf8;background:#0c2a3d}.no{border-color:#f87171;background:#3a1420}.go{background:linear-gradient(100deg,#ffe6a8 0%,#f5b94e 50%,#e8892a 100%);border:0;color:#0b1633;font-weight:600;width:100%;margin-top:14px}.row{display:flex;gap:8px;margin-top:12px}.row button{flex:1}.src{font-size:13px;color:#9aa6c8;margin-top:8px}</style>`;
function quizHtml(j){
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(j.title || 'Quiz')}</title>${KIT_CSS}</head><body><main><h1>${esc(j.title || 'Quiz')}</h1><div class="m" id="p"></div><div class="card" id="c"></div></main><script>
const Q=${jsonForScript(j.items)};let i=0,score=0,answered=false,order=Q.map((_,k)=>k).sort(()=>Math.random()-.5);
const e=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function show(){if(i>=Q.length){document.getElementById('p').textContent='';document.getElementById('c').innerHTML='<h2>Score: '+score+' / '+Q.length+'</h2><p class="m">'+Math.round(score/Q.length*100)+'%</p><button class="go" onclick="i=0;score=0;show()">Try again</button>';return}
const q=Q[order[i]];answered=false;document.getElementById('p').textContent='Question '+(i+1)+' of '+Q.length+' · score '+score;
document.getElementById('c').innerHTML='<b>'+e(q.q)+'</b>'+q.options.map((o,k)=>'<button class="opt" data-k="'+k+'">'+String.fromCharCode(65+k)+'. '+e(o)+'</button>').join('')+'<div id="x"></div>';
document.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{if(answered)return;answered=true;const k=+b.dataset.k;if(k===+q.answer)score++;document.querySelectorAll('.opt').forEach(x=>{if(+x.dataset.k===+q.answer)x.classList.add('ok');else if(x===b)x.classList.add('no')});
document.getElementById('x').innerHTML='<p>'+e(q.explanation||'')+'</p><div class="src">'+(/UNVERIFIED/i.test(q.source||'')?'<b style="color:#fca5a5">\u26A0 Unverified, not from an approved source</b><br>':'')+e(q.source||'')+(q.competency?' · '+e(q.competency):'')+'</div><button class="go" onclick="i++;show()">Next</button>'})}
show();<\/script></body></html>`;
}
function cardsHtml(j){
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(j.title || 'Flashcards')}</title>${KIT_CSS}<style>#f{min-height:220px;display:flex;flex-direction:column;justify-content:center;text-align:center;cursor:pointer;font-size:20px}</style></head><body><main><h1>${esc(j.title || 'Flashcards')}</h1><div class="m" id="p"></div><div class="card" id="f" role="button" tabindex="0" aria-label="Flip card"></div><div class="row"><button id="again">Again</button><button id="got">Got it</button></div><div class="row"><button id="shuf">Shuffle</button></div></main><script>
let C=${jsonForScript(j.items)},i=0,back=false,known=0;const e=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function show(){if(!C.length){f.innerHTML='All done. '+known+' known.';return}const c=C[i%C.length];p.textContent=C.length+' left · '+known+' known · tap card to flip';f.innerHTML=back?'<div>'+e(c.back)+'</div><div class="src">'+(/UNVERIFIED/i.test(c.source||'')?'<b style="color:#fca5a5">\u26A0 Unverified</b> ':'')+e(c.source||'')+'</div>':'<div>'+e(c.front)+'</div>'}
const f=document.getElementById('f'),p=document.getElementById('p');f.onclick=()=>{back=!back;show()};f.onkeydown=ev=>{if(ev.key===' '||ev.key==='Enter'){back=!back;show()}};
got.onclick=()=>{C.splice(i%C.length,1);known++;back=false;show()};again.onclick=()=>{i++;back=false;show()};shuf.onclick=()=>{C.sort(()=>Math.random()-.5);i=0;back=false;show()};show();<\/script></body></html>`;
}
const DOCKIT = {
  lesson: {name: 'lesson plan', who: 'Lesson planner', sys: 'You write airline instructor lesson plans. Markdown: # title; ## Session details (duration, audience, prerequisites, location/device); ## Learning objectives (measurable, each mapped to ICAO competency codes); ## Materials and references; ## Lesson plan (table: | Time | Activity | Method | Instructor notes | Resources |, with realistic timings); ## Knowledge checks (questions with model answers); ## Threats, errors and common mistakes; ## Assessment and debrief; ## References (cited).',
    mock: '# Demo lesson plan\n\n## Session details\n- 90 minutes, new-hire first officers\n\n## Lesson plan\n| Time | Activity | Method | Instructor notes | Resources |\n|---|---|---|---|---|\n| 0:00 | Brief | Discussion | Set objectives [VERIFY] | Deck |'},
  grading: {name: 'CBTA grading sheet', who: 'Assessment designer', sys: 'You write CBTA grading sheets for airline simulator and training sessions. Markdown: # title; ## Session (trainee, instructor, date, device, session type: blank lines to fill); ## Grading scale (1-5 with clear definitions); ## Competency assessment (table: | Competency | Observable behaviours for THIS session | Grade 1-5 | Evidence / comments |, one row per ICAO competency, behaviours specific to the session content); ## Event-based assessment (table of key events with expected crew actions and the competencies they evidence); ## Overall result (satisfactory / additional training required, with criteria); ## Debrief notes; ## Signatures.',
    mock: '# Demo CBTA grading sheet\n\n## Competency assessment\n| Competency | Observable behaviours for this session | Grade 1-5 | Evidence / comments |\n|---|---|---|---|\n| PRO | Completes the checklist correctly [VERIFY] | | |\n| WLM | Prioritises tasks | | |'},
  debrief: {name: 'simulator debrief form', who: 'Debrief designer', sys: 'You write facilitative debrief forms for airline simulator sessions. Markdown: # title; ## Session summary (blank fields); ## Event review (table: | Event | What happened | Crew actions | Outcome | Competencies observed |, prefilled with the session\'s planned events, blank columns to complete); ## Facilitative questions (open questions per phase, crew-led); ## Strengths observed; ## Areas for development (with specific, actionable next steps); ## TEM and CRM notes; ## Trainee self-assessment; ## Agreed actions and follow-up.',
    mock: '# Demo debrief form\n\n## Event review\n| Event | What happened | Crew actions | Outcome | Competencies observed |\n|---|---|---|---|---|\n| Demo event | | | | PSD |'}
};
function printHtml(title, mdText){
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:15px/1.5 Calibri,Arial,sans-serif;color:#111;max-width:900px;margin:24px auto;padding:0 16px}h1{font-size:24px;color:#1F3A5F}h2{font-size:18px;color:#1F3A5F;border-bottom:1px solid #ccd;padding-bottom:4px;margin-top:22px}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #999;padding:6px;vertical-align:top;text-align:left;min-width:60px;height:22px}th{background:#eef2f7}.pill{font-size:12px;padding:0 4px;border:1px solid #c80;border-radius:4px;color:#850}@media print{body{margin:0}h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body>${md(mdText)}</body></html>`;
}
function drillHtml(j){
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(j.title || 'Procedure trainer')}</title>${KIT_CSS}<style>.st{padding:10px 12px;border:1px solid #26305a;border-radius:10px;margin-top:8px}.st b{display:block}.st i{color:#9aa6c8;font-style:normal}.mi{color:#f0b45a;font-size:12px}.tabs{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}.tabs button.on{background:linear-gradient(90deg,#38bdf8,#8b5cf6);border:0}.hid{filter:blur(6px)}select{font:inherit;min-height:44px;width:100%;border-radius:10px;background:#0e1630;color:#eef2ff;border:1px solid #26305a;margin-top:12px;padding:0 10px}</style></head><body><main><h1>${esc(j.title || 'Procedure trainer')}</h1><div class="m" id="p"></div>
<select id="sel" aria-label="Procedure"></select><label class="m" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="mem" style="width:20px;height:20px"> Memory items only</label>
<div class="tabs"><button data-m="learn" class="on">Learn</button><button data-m="recall">Recall</button><button data-m="order">Put in order</button></div><div class="card" id="c"></div></main><script>
const P=${jsonForScript(j.items)};let mode='learn',k=0,shown=0,score=0,picked=[];const e=s=>String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const sel=document.getElementById('sel'),c=document.getElementById('c'),mem=document.getElementById('mem');
sel.innerHTML=P.map((x,i)=>'<option value="'+i+'">'+e(x.name)+'</option>').join('');
const steps=()=>P[k].steps.filter(s=>!mem.checked||s.memory);
function stepHtml(s,i,hide){return '<div class="st'+(hide?' hid':'')+'"><b>'+(i+1)+'. '+e(s.action)+'</b>'+(s.response?'<i>'+e(s.response)+'</i>':'')+(s.memory?' <span class="mi">memory item</span>':'')+'</div>'}
function show(){const S=steps(),x=P[k];document.getElementById('p').textContent=(x.trigger?'When: '+x.trigger+' · ':'')+(x.source||'');
if(!S.length){c.innerHTML='No memory items in this procedure.';return}
if(mode==='learn')c.innerHTML=S.map((s,i)=>stepHtml(s,i)).join('');
if(mode==='recall'){c.innerHTML=S.map((s,i)=>stepHtml(s,i,i>=shown)).join('')+(shown<S.length?'<div class="row"><button id="miss">Missed it</button><button id="got">Got it</button></div>':'<p>Done: '+score+' of '+S.length+' recalled.</p><button class="go" id="again">Again</button>');
 const g=document.getElementById('got'),m=document.getElementById('miss'),a=document.getElementById('again');if(g)g.onclick=()=>{score++;shown++;show()};if(m)m.onclick=()=>{shown++;show()};if(a)a.onclick=()=>{shown=0;score=0;show()}}
if(mode==='order'){const left=S.map((s,i)=>i).filter(i=>!picked.includes(i));const sh=left.slice().sort((a,b)=>((a*7919+k*31)%97)-((b*7919+k*31)%97));
 c.innerHTML=picked.map((i,n)=>'<div class="st" style="border-color:'+(i===n?'#38bdf8':'#f87171')+'"><b>'+(n+1)+'. '+e(S[i].action)+'</b></div>').join('')+(left.length?'<p class="m">Tap the next step:</p>'+sh.map(i=>'<button class="opt" data-i="'+i+'">'+e(S[i].action)+'</button>').join(''):'<p>'+picked.filter((i,n)=>i===n).length+' of '+S.length+' in the right place.</p><button class="go" id="again">Again</button>');
 c.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{picked.push(+b.dataset.i);show()});const a=document.getElementById('again');if(a)a.onclick=()=>{picked=[];show()}}}
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;shown=0;score=0;picked=[];document.querySelectorAll('[data-m]').forEach(x=>x.classList.toggle('on',x===b));show()});
sel.onchange=()=>{k=+sel.value;shown=0;score=0;picked=[];show()};mem.onchange=()=>{shown=0;score=0;picked=[];show()};show();<\/script></body></html>`;
}
const xmlEsc = t => String(t ?? '').replace(/[<>&'"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;'}[c]));
const cdata = t => '<![CDATA[' + String(t ?? '').replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>';
function moodleXml(j){
  return '<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n' + j.items.map((it, i) => `<question type="multichoice"><name><text>${xmlEsc((j.title || 'Q') + ' ' + (i + 1))}</text></name><questiontext format="html"><text>${cdata(it.q)}</text></questiontext><generalfeedback format="html"><text>${cdata((it.explanation || '') + (it.source ? ' Source: ' + it.source : ''))}</text></generalfeedback><defaultgrade>1</defaultgrade><single>true</single><shuffleanswers>1</shuffleanswers><answernumbering>abc</answernumbering>${it.options.map((o, k) => `<answer fraction="${k === +it.answer ? 100 : 0}" format="html"><text>${cdata(o)}</text></answer>`).join('')}${it.competency ? `<tags><tag><text>${xmlEsc(it.competency)}</text></tag></tags>` : ''}</question>`).join('\n') + '\n</quiz>';
}
function gift(j){
  const g = t => String(t ?? '').replace(/([~=#{}:\\])/g, '\\$1').replace(/\n/g, ' ');
  return j.items.map((it, i) => `::${g((j.title || 'Q') + ' ' + (i + 1))}:: ${g(it.q)} {\n${it.options.map((o, k) => `  ${k === +it.answer ? '=' : '~'}${g(o)}`).join('\n')}\n  ####${g((it.explanation || '') + (it.source ? ' Source: ' + it.source : ''))}\n}`).join('\n\n');
}
async function qtiZip(j){ await lib('zip');
  const zip = new JSZip(), ids = j.items.map((_, i) => 'item' + (i + 1));
  j.items.forEach((it, i) => zip.file(ids[i] + '.xml', `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="${ids[i]}" title="${xmlEsc((j.title || 'Question') + ' ' + (i + 1))}" adaptive="false" timeDependent="false">
<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier"><correctResponse><value>C${+it.answer}</value></correctResponse></responseDeclaration>
<outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
<itemBody><choiceInteraction responseIdentifier="RESPONSE" shuffle="true" maxChoices="1"><prompt>${xmlEsc(it.q)}</prompt>${it.options.map((o, k) => `<simpleChoice identifier="C${k}">${xmlEsc(o)}</simpleChoice>`).join('')}</choiceInteraction></itemBody>
<responseProcessing template="http://www.imsglobal.org/question/qti_v2p1/rptemplates/match_correct"/>
</assessmentItem>`));
  zip.file('imsmanifest.xml', `<?xml version="1.0" encoding="UTF-8"?>
<manifest xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" identifier="concordium-${Date.now()}"><organizations/><resources>${ids.map(id => `<resource identifier="${id}" type="imsqti_item_xmlv2p1" href="${id}.xml"><file href="${id}.xml"/></resource>`).join('')}</resources></manifest>`);
  return zip.generateAsync({type: 'blob'});
}
function cbtaMd(j){
  return `# ${j.title || 'Learning objectives and CBTA map'}\n\nICAO competencies: ${COMPETENCIES}\n\n| # | Objective | Competencies | Observable behaviours | Assessment | Source |\n|---|---|---|---|---|---|\n` +
    j.items.map((it, i) => `| ${i + 1} | ${it.objective} | ${(it.competencies || []).join(', ')} | ${(it.behaviours || []).join('; ')} | ${it.assessment || ''} | ${it.source || ''} |`).join('\n');
}

/* ---------- small markdown renderer ---------- */
function md(src){
  const L = String(src).split('\n'), out = []; let i = 0;
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[(VERIFY[^\]]*)\]/g, '<span class="pill" style="color:#f0b45a">$1</span>').replace(/\[(UNVERIFIED[^\]]*)\]/gi, '<span class="pill" style="color:#fca5a5;border-color:#7f1d1d">\u26A0 $1</span>');
  while (i < L.length) {
    const l = L[i];
    if (/^\s*\|/.test(l)) { const rows = []; while (i < L.length && /^\s*\|/.test(L[i])) rows.push(L[i++]); const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out.push('<table>' + rows.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map((r, k) => '<tr>' + cells(r).map(c => k ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join('') + '</tr>').join('') + '</table>'); continue; }
    let m;
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) out.push(`<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`);
    else if (/^\s*[-*]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*]\s+/.test(L[i])) it.push(`<li>${inl(L[i++].replace(/^\s*[-*]\s+/, ''))}</li>`); out.push('<ul>' + it.join('') + '</ul>'); continue; }
    else if (/^\s*\d+\.\s+/.test(l)) { const it = []; while (i < L.length && /^\s*\d+\.\s+/.test(L[i])) it.push(`<li>${inl(L[i++].replace(/^\s*\d+\.\s+/, ''))}</li>`); out.push('<ol>' + it.join('') + '</ol>'); continue; }
    else if (l.trim()) out.push(`<p>${inl(l)}</p>`);
    i++;
  }
  return out.join('');
}


/* ---------- improve an existing app ---------- */
// set aside what the AI shouldn't read or edit: embedded pictures/fonts/sounds, bare base64 blobs, big inline SVG artwork and pasted-in minified libraries
function stripData(html){
  const data = [], kinds = {pictures: 0, artwork: 0, libraries: 0}, keep = (m, k) => { data.push(m); kinds[k]++; return `{{DATA:${data.length - 1}}}`; };
  let src = html.replace(/data:[a-z0-9.+\/-]+;base64,[A-Za-z0-9+\/=\s]{200,}/gi, m => keep(m, 'pictures'));
  src = src.replace(/data:image\/svg\+xml(?:;charset=[\w-]+)?,[^"'`)\s]{2000,}/gi, m => keep(m, 'pictures'));
  src = src.replace(/[A-Za-z0-9+\/]{1500,}={0,2}/g, m => keep(m, 'pictures'));
  src = src.replace(/<svg\b[\s\S]*?<\/svg>/gi, m => m.length > 4000 ? keep(m, 'artwork') : m);
  src = src.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (all, a, body, z) => {
    if (body.length < 20000) return all; const lines = body.split('\n'), avg = body.length / lines.length;
    return /\/\*[!*][\s\S]{0,400}?(licen[sc]e|copyright|\(c\))/i.test(body.slice(0, 2000)) || avg > 1500 ? a + keep(body, 'libraries') + z : all; });
  return {src, data, kinds};
}
const EDIT_RULES = 'Return ONLY JSON: {"edits": [{"find": "exact text copied from the CURRENT file, unique, 1-15 lines with enough context", "replace": "new text"}], "notes": "one-line summary"}. Edits apply in order. Keep the app\'s existing look, structure and features unless the change needs otherwise. NEVER break saved user data: keep localStorage/IndexedDB keys and formats (add migrations if you must change them). Placeholders like {{DATA:3}} stand for embedded images: keep them exactly. If nothing is needed return {"edits": [], "notes": "..."}.';
function applyEdits(src, edits){
  const failed = []; let out = src;
  for (const e of edits || []) {
    if (!e || typeof e.find !== 'string' || !e.find) { failed.push(e); continue; }
    let i = out.indexOf(e.find);
    if (i < 0 && e.find.trim() !== e.find) { const f = e.find.trim(); i = out.indexOf(f); if (i >= 0) e.find = f; }
    if (i < 0) { failed.push(e); continue; }
    out = out.slice(0, i) + (e.replace ?? '') + out.slice(i + e.find.length);
  }
  return {src: out, failed};
}
async function editPass(who, instruction, src, demoEdits){
  const R = c => { const el = document.getElementById('im-' + slug(who)); if (el) el.className = 'role ' + c; };
  R('live'); log('Studio', 'improve', `${who} working`);
  const ask = async (instr, cur, lean) => APPCTX && APPCTX.cur === cur ? jsonOf(await claude(APP_SYS,
    `TASK: improve this app with precise, surgical edits. ${EDIT_RULES}${lean ? ' Your previous reply could not be used. Reply with ONLY the JSON object, keep each find string short and unique, and make at most 6 edits.' : ''}\n\n${appChanges()}${instr}`,
    {model: IMP(), max: lean ? 32000 : 24000, timeout: 600000, effort: lean ? 'low' : 'medium', cache: appPrefix(), cacheHour: true, mock: JSON.stringify({edits: demoEdits || [{find: '</body>', replace: `<!-- ${who}: improved by Echelon (demo) -->\n</body>`}], notes: `${who} (demo) made a small change.`})})) : jsonOf(await claude(`You are a senior front-end developer improving an existing single-file web app with precise, surgical edits. ${EDIT_RULES}${lean ? ' Your previous reply could not be used. Reply with ONLY the JSON object, nothing before or after it. Keep every "find" short (just enough to be unique) and make the smallest edits that do the job.' : ''}`,
    instr, {model: IMP(), max: lean ? 32000 : 24000, timeout: 600000, effort: lean ? 'low' : 'medium', cache: `CURRENT FILE:\n${cur}\n\n=====\n`, mock: JSON.stringify({edits: demoEdits || [{find: '</body>', replace: `<!-- ${who}: improved by Echelon (demo) -->\n</body>`}], notes: 'demo edit'})}));
  let j;
  try { j = await ask(instruction, src); }
  catch (e) {
    if (/HTTP 40[13]|credits|key/i.test(e.message)) throw e;
    log('Studio', 'improve', `${who}'s reply couldn't be used (${esc(e.message.slice(0, 120))}); trying again more simply`, 'err');
    try { j = await ask(instruction, src, true); }
    catch (e2) { log('Studio', 'improve', `${who} skipped this step: ${esc(e2.message.slice(0, 160))}`, 'err'); R('done'); return {src, notes: '', failed: 0, skipped: true, error: e2.message}; }
  }
  let r = applyEdits(src, j.edits); appRecord(src, (j.edits || []).filter(e => !r.failed.includes(e)), r.src);
  if (r.failed.length) {
    log('Studio', 'improve', `${r.failed.length} edit(s) didn't match the code, retrying them`, 'err');
    try {
      const j2 = await ask(`Some edits failed because their "find" text was not found exactly in the file. Re-issue ONLY these changes against the CURRENT FILE:\n${JSON.stringify(r.failed).slice(0, 6000)}\n\nOriginal request: ${instruction}`, r.src);
      const r2 = applyEdits(r.src, j2.edits); appRecord(r.src, (j2.edits || []).filter(e => !r2.failed.includes(e)), r2.src); r = {src: r2.src, failed: r2.failed};
    } catch (e) { log('Studio', 'improve', `retry of the unmatched edits didn't work: ${esc(e.message.slice(0, 120))}`, 'err'); }
  }
  log('Studio', 'improve', `${who}: ${esc(j.notes || 'done')}${r.failed.length ? ` (${r.failed.length} edit(s) could not be applied)` : ''}`, r.failed.length ? 'err' : 'ok');
  R('done'); return {src: r.src, notes: j.notes || '', failed: r.failed.length};
}
const AUDIT = 'You are an expert reviewer of single-file web apps that are used on Android phones in Chrome. Review this app thoroughly: bugs and broken logic, the runtime errors listed, layout on a 360px-wide screen, touch targets, accessibility, performance, data safety (saved data, backups), visual polish, and valuable missing features that fit its purpose. Be specific to this code. Return ONLY JSON: {"summary": "2-3 sentences: what the app does and its overall state", "items": [{"title": "short imperative", "why": "one sentence", "area": "bug|mobile|ux|accessibility|performance|data|design|feature", "priority": "high|medium|low", "effort": "small|medium|large"}]} with 6-15 items, most valuable first.';
function improveBoard(withAuditors){
  const roles = (withAuditors ? ['Claude auditor', 'ChatGPT auditor', ...(hasGem() ? ['Gemini auditor'] : []), 'Chair'] : []).concat(['Developer', 'Code reviewer', 'QA tester']);
  return `<div class="agent" style="grid-column:1/-1"><h3 class="Studio">Studio · improve</h3>${roles.map(r => `<div class="role" id="im-${slug(r)}"><span class="dot"></span>${r}</div>`).join('')}</div>`;
}
function improveEstimate(chars, n){
  const T = chars / 3.5, steps = Math.ceil(n / 3);
  // the code is written to the one-hour cache once (2x), then every step reads it at 10%
  const step = tokCost(IMP(), 0.1 * T + 4000, 5000) * 1.3;
  return tokCost(IMP(), 2 * T, 0) + steps * step + 1.5 * step;  // + code review + a QA fix pass
}
async function improveApp(file, focus, gates, sugOnly = false){
  const raw = await file.text();
  if (!/<html|<body|<script|<div/i.test(raw)) throw new Error('That file does not look like an HTML app');
  const {src: orig, data, kinds} = stripData(raw); appStart(file.name, orig);
  const aside = Object.entries(kinds).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ');
  const kb = n => Math.round(n / 1000) + ' KB';
  const LIM = sugOnly ? 700000 : 500000;  // suggestions only returns a list, not the whole app, so it can read a bigger app
  if (orig.length > LIM) {
    const parts = [...orig.matchAll(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => ({k: m[1], n: m[2].length})).sort((x, y) => y.n - x.n).slice(0, 3);
    throw new Error(`This app has ${kb(orig.length)} of its own code${aside ? ` after setting aside ${aside} (${kb(raw.length - orig.length)})` : ''}, and the limit for ${sugOnly ? 'Suggestions only' : 'one go'} is about ${LIM / 1000} KB${sugOnly ? '' : ' (Suggestions only reads up to 700 KB)'}. Biggest parts: ${parts.map(x => `${x.k} ${kb(x.n)}`).join(', ') || 'page markup'}. Send the file to Claude in chat to split it or trim it.`);
  }
  log('Studio', 'improve', `loaded ${esc(file.name)}: ${kb(orig.length)} of code${aside ? `; set aside so they're kept exactly: ${aside} (${kb(raw.length - orig.length)})` : ''}`);
  const st = (r, c) => { const el = $('im-' + slug(r)); if (el) el.className = 'role ' + c; };
  st('qa-tester', ''); log('Studio', 'improve', 'QA tester running the original');
  const base = await qaRun(raw);
  log('Studio', 'improve', base.length ? `original has ${base.length} issue(s): ${esc(base.slice(0, 3).join('; '))}` : 'original runs with no errors', base.length ? 'err' : 'ok');
  const ctx = `${focus ? 'OWNER\'S FOCUS: ' + focus + '\n\n' : ''}RUNTIME ISSUES FOUND: ${base.join('; ') || 'none'}\n\nAPP CODE:\n${orig}`;
  st('Claude auditor', 'live'); st('ChatGPT auditor', 'live'); log('Studio', 'improve', 'Claude and ChatGPT reviewing the app independently');
  const demoA = by => JSON.stringify({summary: 'Demo: a small app.', items: [{title: `Fix a demo bug (${by})`, why: 'Demo reason.', area: 'bug', priority: 'high', effort: 'small'}, {title: 'Bigger touch targets', why: 'Easier on a phone.', area: 'mobile', priority: 'medium', effort: 'small'}, {title: 'Add data backup', why: 'Protects saved data.', area: 'data', priority: 'low', effort: 'medium'}]});
  const a3p = hasGem() ? (st('Gemini auditor', 'live'), gemini(AUDIT, ctx, {model: S.m_gem_review, max: 6000, mock: demoA('Gemini')}).then(t => { st('Gemini auditor', 'done'); return jsonOf(t); }).catch(e => { log('Studio', 'improve', 'Gemini review failed: ' + esc(e.message), 'err'); return {items: []}; })) : Promise.resolve({items: []});
  const [a1, a2] = await Promise.all([
    (ECO() && (S.k_openai || hasGem()) ? (log('Studio', 'improve', 'Economy: skipping the Claude review; ChatGPT' + (hasGem() ? ' and Gemini' : '') + ' review instead'), st('Claude auditor', 'done'), Promise.resolve(JSON.stringify({items: []}))) : claude(APP_SYS, `TASK: ${AUDIT}\n\n${focus ? 'OWNER\'S FOCUS: ' + focus + '\n\n' : ''}RUNTIME ISSUES FOUND: ${base.join('; ') || 'none'}`, {model: IMP(), max: 8000, effort: 'medium', timeout: 420000, cache: appPrefix(), cacheHour: true, mock: demoA('Claude')})).then(t => { st('Claude auditor', 'done'); return jsonOf(t); }).catch(e => { log('Studio', 'improve', 'Claude review failed: ' + esc(e.message), 'err'); return {items: []}; }),
    gptText(AUDIT, ctx, demoA('ChatGPT')).then(t => { st('ChatGPT auditor', 'done'); return jsonOf(t); }).catch(e => { log('Studio', 'improve', 'ChatGPT review failed: ' + esc(e.message), 'err'); return {items: []}; })
  ]);
  const a3 = await a3p;
  st('Chair', 'live'); log('Studio', 'improve', `Chair merging ${a1.items.length + a2.items.length + a3.items.length} suggestions`);
  let merged = DEMO ? {summary: a1.summary, items: [...a1.items.map(x => ({...x, by: 'Claude'})), {...a2.items[0], by: 'ChatGPT'}, ...(a3.items[0] ? [{...a3.items[0], by: 'Gemini'}] : []), ...a1.items.slice(1).map(() => null)].filter(Boolean)} : null;
  if (!merged) merged = jsonOf(await claude('Merge the reviewers\' suggestion lists for the same app: remove duplicates, keep the clearest wording, mark who found each ("Claude", "ChatGPT", "Gemini", or e.g. "Claude + Gemini" - items found by more than one reviewer are more likely real), and sort high priority first. Return ONLY JSON: {"summary": str, "items": [{"title", "why", "area", "priority", "effort", "by"}]}', `CLAUDE'S REVIEW:\n${JSON.stringify(a1)}\n\nCHATGPT'S REVIEW:\n${JSON.stringify(a2)}${a3.items.length ? '\n\nGEMINI\'S REVIEW:\n' + JSON.stringify(a3) : ''}`, {max: 6000}));
  st('Chair', 'done');
  let items = merged.items || [];
  if (!items.length) throw new Error('The reviewers found nothing to change');
  if (gates) items = await approveItems('Pick the improvements to make', items, it => `[${it.priority}] ${it.title} - ${it.why}${it.by ? ' · ' + it.by : ''}`,
    n => { const c = sugOnly ? tokCost(IMP(), orig.length / 3.5 + 3000, 2500 + n * 900) * 1.2 : improveEstimate(orig.length, n); return `Estimated cost for ${n} change${n === 1 ? '' : 's'}: about ${money(c)}${DEMO ? ' (demo: free)' : ''}${c > 3 ? ' · <b style="color:var(--warn)">untick some to lower it, or run them in two rounds</b>' : ''}`; });
  else items = items.filter(it => it.priority !== 'low');
  if (sugOnly) {
    st('Developer', 'live'); log('Studio', 'improve', `Developer writing how to make ${items.length} fix(es)`);
    const demoH = JSON.stringify({items: items.map(it => ({title: it.title, where: 'demo: the main script, function render()', how: '1. Demo step one.\n2. Demo step two.', check: 'Open the app and confirm it works.'}))});
    const h = jsonOf(await claude(APP_SYS, 'TASK: You are a senior front-end developer. For each requested fix to this single-file web app, explain exactly where and how to make it so another developer (Claude in a chat) can apply it straight away. Be specific to THIS code: name the functions, element ids, CSS selectors or nearby code to look for, and give short code snippets where they help. Keep saved-data keys and existing features safe. Return ONLY JSON: {"items": [{"title": str, "where": "where in the file", "how": "numbered steps, with short snippets", "check": "how to confirm it worked"}]}\n\n' +
      `Fixes to explain:\n${items.map((it, k) => `${k + 1}. ${it.title}: ${it.why}`).join('\n')}${focus ? '\n\nOwner\'s focus: ' + focus : ''}`,
      {model: IMP(), max: Math.min(30000, 3000 + items.length * 1200), effort: 'medium', timeout: 420000, cache: appPrefix(), cacheHour: true, mock: demoH}));
    st('Developer', 'done');
    const how = h.items || [], name = file.name;
    const paste = `Please make these fixes to my app ${name} (attached). Keep the existing look, features and saved-data keys unless a fix says otherwise, and send me back the complete updated file.\n\n` +
      items.map((it, k) => { const x = how.find(y => y.title === it.title) || how[k] || {};
        return `## ${k + 1}. ${it.title}\nPriority: ${it.priority || '-'} · Area: ${it.area || '-'}${it.by ? ' · Found by ' + it.by : ''}\nWhy: ${it.why}\nWhere: ${x.where || '-'}\nHow:\n${x.how || '-'}\nCheck: ${x.check || '-'}`; }).join('\n\n');
    const report = `# ${name}: suggested fixes\n\n${merged.summary || ''}\n\nTo use: copy everything below the line (or tap "Copy for Claude"), paste it into Claude in your project chat, and attach ${name}.\n\n---\n\n${paste}`;
    log('Studio', 'improve', `${items.length} fix(es) written up; nothing in your app was changed`, 'ok');
    return {sugOnly: true, report, paste, summary: merged.summary, name: name.replace(/\.html?$/i, '')};
  }
  let src = orig; const notes = []; let failed = 0;
  const BATCH = 3, skipped = [];
  const ask = list => `Implement these improvements:\n${list.map((it, k) => `${k + 1}. ${it.title}: ${it.why}`).join('\n')}${focus ? '\n\nOwner\'s focus: ' + focus : ''}`;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    log('Studio', 'improve', `Developer making improvements ${i + 1}-${i + batch.length} of ${items.length}`);
    let r = await editPass('Developer', ask(batch), src);
    if (r.skipped && batch.length > 1) {
      log('Studio', 'improve', 'Trying those improvements one at a time instead', 'err');
      for (const it of batch) {
        const r1 = await editPass('Developer', ask([it]), src);
        if (r1.skipped) skipped.push(it); else { src = r1.src; notes.push(r1.notes); failed += r1.failed; }
      }
      continue;
    }
    if (r.skipped) skipped.push(...batch); else { src = r.src; notes.push(r.notes); failed += r.failed; }
  }
  if (skipped.length) log('Studio', 'improve', `${skipped.length} improvement(s) were skipped and are listed in the report; everything else went in`, 'err');
  const r2 = await editPass('Code reviewer', 'Review the current file for bugs, broken references, syntax errors or regressions (especially anything that could lose saved data) and fix only real problems.', src, []);
  src = r2.src;
  st('QA tester', 'live'); log('Studio', 'improve', 'QA tester running the improved app');
  let after = await qaRun(await inlineImages(src, {}, data));
  let fresh = after.filter(x => !base.includes(x));
  if (fresh.length) { log('Studio', 'improve', 'new issues: ' + esc(fresh.slice(0, 3).join('; ')) + ' - fixing', 'err'); src = (await editPass('Developer', 'Fix these errors found when running the app:\n' + fresh.join('\n'), src)).src; after = await qaRun(await inlineImages(src, {}, data)); fresh = after.filter(x => !base.includes(x)); }
  log('Studio', 'improve', `QA: ${after.length ? after.length + ' issue(s) remain' : 'runs with no errors'}${base.length ? ` (original had ${base.length})` : ''}`, fresh.length ? 'err' : 'ok'); st('QA tester', 'done');
  const report = `# ${file.name}: improvement report\n\n${merged.summary || ''}\n\n## Improvements made\n${items.filter(it => !skipped.includes(it)).map(it => `- **${it.title}** (${it.area}, ${it.priority} priority${it.by ? ', found by ' + it.by : ''}): ${it.why}`).join('\n')}\n\n${skipped.length ? `## Skipped (not changed)\nThese couldn't be made this run. Run Improve my app again with just these, or ask Claude:\n${skipped.map(it => `- **${it.title}**: ${it.why}`).join('\n')}\n\n` : ''}## Developer notes\n${notes.filter(Boolean).map(x => '- ' + x).join('\n')}\n\n## Testing\n- Original: ${base.length ? base.join('; ') : 'no errors'}\n- Improved: ${after.length ? after.join('; ') : 'no errors'}${failed ? `\n- ${failed} edit(s) could not be applied; ask for them again with "Build next version".` : ''}\n\nYour saved-data keys were left alone unless listed above. Keep the original file as a backup until you've tried the new one.`;
  // the same fix list, ready for Claude in chat: what still needs doing first, then what Echelon already did
  const line = (it, k) => `${k + 1}. ${it.title} (${it.priority || '-'} priority, ${it.area || '-'}): ${it.why}`;
  const paste = (skipped.length ? `Echelon couldn't make these fixes to my app ${file.name}. Please make them in the attached file, keep the existing look, features and saved-data keys, and send me back the complete updated file:\n\n${skipped.map(line).join('\n')}\n\n` : `Please review my app ${file.name} (attached). Echelon has already made these improvements; check they work and fix anything they broke, keeping saved-data keys, and send me back the complete file if you change it:\n\n`) +
    (skipped.length ? 'Already done by Echelon (for context):\n' : '') + items.filter(it => !skipped.includes(it)).map(line).join('\n');
  return {orig, src, data, report, paste, summary: merged.summary, name: file.name.replace(/\.html?$/i, '')};
}

/* ---------- restyle an existing app: its look and its pictures ---------- */
const H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
// open the app at phone size in a sealed frame and photograph its main screens
function snapApp(html, max = 3){
  return new Promise(resolve => {
    const probe = `<script src="${H2C}"><\/script><script>addEventListener('load',()=>setTimeout(async()=>{const shots=[];
const snap=async()=>{try{const h=Math.min(1500,Math.max(844,document.documentElement.scrollHeight));const c=await html2canvas(document.body,{width:390,height:h,windowWidth:390,windowHeight:844,scale:1,useCORS:true,logging:false,backgroundColor:null});shots.push(c.toDataURL('image/jpeg',0.72));}catch(e){}};
await snap();const tabs=[...document.querySelectorAll('nav button,[role=tab],.tabs button,.tab,.nav button,footer button,.bottom-nav button')].filter(b=>b.offsetParent);
for(const t of tabs.slice(1,${max})){try{t.click();await new Promise(r=>setTimeout(r,600));await snap();}catch(e){}}
parent.postMessage({snap:shots},'*');},1200));<\/script>`;
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.cssText = 'position:absolute;left:-9999px;width:390px;height:844px';
    let done = false; const fin = s => { if (done) return; done = true; removeEventListener('message', on); f.remove(); resolve(s); };
    const on = e => { if (e.source === f.contentWindow && e.data && Array.isArray(e.data.snap)) fin(e.data.snap.filter(s => typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]*$/.test(s))); };  // the app in the frame is untrusted: keep only picture data
    addEventListener('message', on); setTimeout(() => fin([]), 25000);
    const page = withShim(html); f.srcdoc = /<\/body>/i.test(page) ? page.replace(/<\/body>(?![\s\S]*<\/body>)/i, probe + '</body>') : page + probe;
    document.body.appendChild(f);
  });
}
// which set-aside items are pictures we can redraw
function picOf(d){
  const s = d.replace(/\s/g, ''); let m = s.match(/^data:image\/(png|jpe?g|webp);base64,/i);
  if (m) return {mime: 'image/' + m[1].toLowerCase().replace('jpg', 'jpeg'), url: s, prefix: true};
  const mime = /^iVBOR/.test(s) ? 'image/png' : /^\/9j\//.test(s) ? 'image/jpeg' : /^UklGR/.test(s) ? 'image/webp' : null;
  return mime ? {mime, url: `data:${mime};base64,${s}`, prefix: false} : null;
}
const imgLoad = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const urlBlob = async u => (await fetch(u)).blob();
// fit the new drawing to the old picture's exact size and format, so the app's layout and file size stay in line
async function fitLike(newUrl, old){
  const [a, b] = await Promise.all([imgLoad(newUrl), imgLoad(old.url)]); if (!a || !b) return null;
  const sc = Math.min(1, 1280 / Math.max(b.naturalWidth, b.naturalHeight)), W = Math.max(1, Math.round(b.naturalWidth * sc)), H = Math.max(1, Math.round(b.naturalHeight * sc));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const k = Math.max(W / a.naturalWidth, H / a.naturalHeight), w = a.naturalWidth * k, h = a.naturalHeight * k;
  g.drawImage(a, (W - w) / 2, (H - h) / 2, w, h);
  const url = c.toDataURL(old.mime, old.mime === 'image/png' ? undefined : 0.85);
  return old.prefix ? url : url.slice(url.indexOf(',') + 1);
}
function restyleBoard(){
  return `<div class="agent" style="grid-column:1/-1"><h3 class="Studio">Studio · restyle</h3>${['Photographer', 'Art director', 'Illustrator', 'Designer', 'QA tester'].map(r => `<div class="role" id="im-${slug(r)}"><span class="dot"></span>${r}</div>`).join('')}</div>`;
}
const shotRow = list => `<div style="display:flex;gap:6px;overflow-x:auto;margin-top:6px">${list.map(u => `<img src="${esc(u)}" alt="App screen" style="width:120px;border-radius:8px;border:1px solid var(--line)">`).join('')}</div>`;
async function restyleApp(file, focus, gates){
  const st = (r, c) => { const el = $('im-' + slug(r)); if (el) el.className = 'role ' + c; };
  const raw = await file.text();
  if (!/<html|<body|<script|<div/i.test(raw)) throw new Error('That file does not look like an HTML app');
  const {src: orig, data, kinds} = stripData(raw); appStart(file.name, orig);
  if (orig.length > 500000) throw new Error(`This app has ${Math.round(orig.length / 1000)} KB of its own code; the limit for one go is about 500 KB. Send the file to Claude in chat to split or trim it.`);
  const pics = []; data.forEach((d, i) => { const p = picOf(d); if (p && p.url.length > 1000 && !pics.some(x => x.url === p.url)) pics.push({...p, i, same: data.map((e, j) => e === d ? j : -1).filter(j => j >= 0)}); });
  log('Studio', 'improve', `loaded ${esc(file.name)}: ${Math.round(orig.length / 1000)} KB of code, ${pics.length} picture(s) that can be redrawn${kinds.artwork ? `, ${kinds.artwork} drawing(s) kept as they are` : ''}`);
  // 1. see the app
  st('Photographer', 'live'); log('Studio', 'improve', 'Photographer opening the app at phone size');
  const before = DEMO ? [] : await snapApp(raw);
  log('Studio', 'improve', before.length ? `${before.length} screen(s) captured${shotRow(before)}` : 'Screenshots not available here, so the design review works from the code and pictures', before.length ? 'ok' : 'err'); st('Photographer', 'done');
  // 2. art director: three looks that suit this app, plus design changes
  st('Art director', 'live'); log('Studio', 'improve', 'Art director studying the app\'s current look');
  const samples = await Promise.all(pics.slice(0, 4).map(p => shrink(p.url, 512)));
  const demo = JSON.stringify({summary: 'Demo: a friendly app with photos.', current: 'bright and playful', styles: [{name: 'Polished playful', look: 'Keeps the current bright colours, softer shadows, rounded cards', prompt: 'clean bright cartoon illustration, soft shading, rounded shapes, white background', css: 'button{border-radius:14px!important;box-shadow:0 4px 12px rgba(0,0,0,.12)!important}'},
    {name: 'Storybook watercolour', look: 'Warm paper tones and hand-painted pictures', prompt: 'gentle watercolour storybook illustration, warm paper texture', css: 'body{background:#f6ecd9!important;color:#4a3426!important;font-family:Georgia,serif!important}button{border-radius:18px!important;background:#c8794a!important;color:#fff!important;border:0!important}'},
    {name: 'Modern photo', look: 'Crisp photos, minimal white UI', prompt: 'bright natural photo, shallow depth of field, clean background', css: 'body{background:#fff!important;color:#111!important;font-family:Inter,system-ui,sans-serif!important}button{border-radius:6px!important;background:#111!important;color:#fff!important;border:0!important}'}],
    design: [{title: 'Consistent rounded cards', why: 'Screens use mixed corner styles.'}, {title: 'Larger, bolder headings', why: 'Easier to scan on a phone.'}, {title: 'One accent colour for buttons', why: 'Buttons currently use three colours.'}]});
  const ad = jsonOf(await claude('You are an art director for mobile web apps. From the screenshots, sample pictures and code, describe the app\'s current visual style, then suggest exactly 3 looks that suit THIS app and its audience: the first stays closest to its current style but polished, the other two are real alternatives. For each look give a picture-style prompt an image model can follow so every picture matches, and a CSS preview: one stylesheet (at most 2,500 characters) that, added at the end of the page, makes the app look like that look. Target the app\'s EXISTING selectors (body, its main containers, headings, buttons, cards, inputs, nav); colours, backgrounds, fonts (system fonts or Google Fonts via @import), borders, radius, shadows, spacing only; use !important where needed; never hide or move content, never use content: or display:none. Then list 4-10 specific visual design improvements (colours, type, spacing, cards, buttons, icons, empty states, motion) that fit the first look. Return ONLY JSON: {"summary": "1-2 sentences", "current": "the current style in a few words", "styles": [{"name": str, "look": "one sentence on the UI and pictures", "prompt": "picture style for the image model", "css": "the preview stylesheet"}], "design": [{"title": "short imperative", "why": "one sentence"}]}',
    `${focus ? "OWNER'S FOCUS: " + focus + '\n\n' : ''}The ${before.length} screenshot(s) come first, then ${samples.length} sample picture(s) from the app.\n\nAPP CODE (pictures replaced by {{DATA:n}}):\n${orig.slice(0, 120000)}`,
    {model: IMP(), max: 12000, effort: 'medium', images: [...before, ...samples], mock: demo}));
  st('Art director', 'done'); const styles = (ad.styles || []).slice(0, 3); if (!styles.length) throw new Error('The art director didn\'t suggest any looks');
  log('Studio', 'improve', `Current look: ${esc(ad.current || '')}. Suggested: ${styles.map(x => esc(x.name)).join(', ')}`, 'ok');
  let style = styles[0], design = ad.design || [], chosen = pics;
  const each = illusMode() === 'gemini' ? price().gemini_image_estimate : price().image_estimate;
  const who = illusMode() === 'gemini' ? 'Gemini' : 'ChatGPT', samplePics = {};   // look index -> redrawn first picture, reused if that look is chosen
  const redraw = async (p, sty) => { const ref = [{blob: await urlBlob(p.url), name: 'reference.' + p.mime.split('/')[1]}];
    const pr = `Redraw the reference picture for a mobile app in this style: ${sty.prompt}. Keep the same subject, pose, composition, colours of key items and meaning. Do not add text, logos or watermarks unless the reference has them.${focus ? ' Owner\'s note: ' + focus : ''}`;
    const im = who === 'Gemini' ? await geminiImages(pr, 1, ref) : await gptImages(pr, 1, ref); const fit = im[0] && await fitLike(im[0], p); if (!fit) throw new Error('no picture came back'); return fit; };
  if (gates) {
    // a live preview of the app's first screen in each look (the look's stylesheet on the real app, current pictures)
    const lookPage = css => { const tag = css ? `<style id="echelon-look">${String(css).replace(/<\/style/gi, '')}</style>` : ''; return /<\/body>/i.test(raw) ? raw.replace(/<\/body>(?![\s\S]*<\/body>)/i, tag + '</body>') : raw + tag; };
    const mini = (i, label) => `<div class="lkp"><div class="lkp-f" id="lk_f${i}"></div><div class="lkp-b"><span>${esc(label)}</span><button class="sm" type="button" data-lkbig="${i}">Bigger</button><button class="sm" type="button" data-lkfull="${i}">Full screen</button></div></div>`;
    const css = '<style>.lkp{flex:none;width:162px}.lkp-f{width:162px;height:300px;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:#fff;position:relative}.lkp-f iframe{width:390px;height:722px;border:0;transform:scale(.415);transform-origin:0 0;position:absolute;left:0;top:0}.lkp.big{width:100%}.lkp.big .lkp-f{width:100%;height:560px}.lkp.big .lkp-f iframe{transform:scale(.78)}.lkp-b{display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-top:4px;font-size:12px}.lkp-b span{flex:1 1 100%;font-weight:600}.lkp-b .sm{min-height:36px;padding:0 8px;font-size:12px}.lks{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}.lkpic{width:100%;margin-top:6px;border-radius:8px;display:block}</style>';
    const sampleBtn = pics.length ? `<div class="btns" style="margin:8px 0"><button class="sm" type="button" id="lk_sample">Draw a sample picture in each look (about ${money(styles.length * each)}${DEMO ? ', demo: free' : ''})</button></div><p class="hint" id="lk_sout" style="margin:0">The previews use your current pictures. A sample shows one of them redrawn in each look; the chosen look's sample is reused, not paid for twice.</p>` : '';
    const gp = gate(css + `<h3>Pick a look</h3><p class="hint">${esc(ad.summary || '')} Current style: ${esc(ad.current || '')}. Each preview is your app's first screen with that look applied; scroll inside it or open it full screen. The finished restyle goes further (the design changes below and any redrawn pictures).</p>` +
      `<div class="lks">${mini('now', 'Now')}${styles.map((x, i) => mini(i, x.name)).join('')}</div>` + sampleBtn +
      styles.map((x, i) => `<div class="gi"><label class="chk" style="margin:0"><input type="radio" name="rs_style" value="${i}"${i ? '' : ' checked'}> <span><b>${esc(x.name)}</b>${i ? '' : ' (closest to now)'}<br><span class="hint">${esc(x.look)}</span><span id="lk_pic${i}"></span></span></label></div>`).join('') +
      `<p class="hint" style="margin-top:12px">Design changes to make:</p>` + design.map((x, i) => `<div class="gi"><label><input type="checkbox" id="rd_c${i}" checked><span>${esc(x.title)} - ${esc(x.why)}</span></label></div>`).join(''),
      () => { const i = +(document.querySelector('input[name=rs_style]:checked')?.value || 0); return {style: styles[i], i, design: design.filter((_, k) => $('rd_c' + k).checked)}; });
    // fill the previews one after another so a big app doesn't load four copies at once
    const pages = {now: raw}; styles.forEach((x, i) => pages[i] = lookPage(x.css));
    (async () => { for (const k of ['now', ...styles.map((_, i) => i)]) { const box = $('lk_f' + k); if (!box) return; const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('title', 'Preview'); f.loading = 'lazy'; f.srcdoc = withShim(pages[k]); box.appendChild(f); await new Promise(r => { f.onload = r; setTimeout(r, 2500); }); } })();
    $('gate').querySelectorAll('[data-lkbig]').forEach(b => b.onclick = () => { const c = b.closest('.lkp'); c.classList.toggle('big'); b.textContent = c.classList.contains('big') ? 'Smaller' : 'Bigger'; if (c.classList.contains('big')) c.parentElement.prepend(c); });
    $('gate').querySelectorAll('[data-lkfull]').forEach(b => b.onclick = () => { const k = b.dataset.lkfull; freeURLs('look' + k); window.open(objURL('look' + k, new Blob([sealedPage(pages[k], k === 'now' ? 'Now' : styles[k].name)], {type: 'text/html'})), '_blank'); });
    if ($('lk_sample')) $('lk_sample').onclick = async () => {
      const b = $('lk_sample'); b.disabled = true; b.textContent = 'Drawing samples...'; const p0 = pics[0];
      await Promise.all(styles.map(async (x, i) => { try { samplePics[i] = await redraw(p0, x); const u = p0.prefix ? samplePics[i] : `data:${p0.mime};base64,${samplePics[i]}`; if ($('lk_pic' + i)) $('lk_pic' + i).innerHTML = `<img class="lkpic" src="${esc(u)}" alt="Sample picture in ${esc(x.name)}">`; }
        catch (e) { if ($('lk_pic' + i)) $('lk_pic' + i).innerHTML = `<br><span class="hint">Sample failed: ${esc(e.message.slice(0, 80))}</span>`; } }));
      b.textContent = 'Samples drawn'; $('lk_sout').innerHTML = `Original: <img src="${p0.url}" alt="Original picture" style="width:72px;height:72px;object-fit:cover;border-radius:8px;vertical-align:middle">`; };
    const r = await gp;
    style = r.style; design = r.design; style.i = r.i;
    if (pics.length) chosen = await gate(`<h3>Pictures to redraw as "${esc(style.name)}"</h3><p class="hint">Unticked pictures stay exactly as they are. Untick all to change the design only.</p>` +
      pics.map((p, i) => `<div class="gi"><label><input type="checkbox" id="rp_c${i}" checked><img src="${p.url}" alt="Picture ${i + 1}" style="width:64px;height:64px;object-fit:cover;border-radius:8px;margin-right:8px"><span>Picture ${i + 1}${p.same.length > 1 ? ` (used ${p.same.length} times)` : ''}</span></label></div>`).join(''),
      () => pics.filter((_, i) => $('rp_c' + i).checked), n => `About ${money(n * each + 0.6)} for ${n} picture${n === 1 ? '' : 's'} and the design pass${DEMO ? ' (demo: free)' : ''}`);
  }
  // 3. illustrator: redraw the chosen pictures, three at a time
  const out = [...data]; let drawn = 0; const failedPics = [];
  if (chosen.length) {
    st('Illustrator', 'live');
    log(who, 'images', `Illustrator redrawing ${chosen.length} picture(s) as "${esc(style.name)}"`);
    const prompt = `Redraw the reference picture for a mobile app in this style: ${style.prompt}. Keep the same subject, pose, composition, colours of key items and meaning. Do not add text, logos or watermarks unless the reference has them.${focus ? ' Owner\'s note: ' + focus : ''}`;
    for (let k = 0; k < chosen.length; k += 3) await Promise.all(chosen.slice(k, k + 3).map(async p => {
      try {
        let fit = p === pics[0] && style.i != null ? samplePics[style.i] : null;
        if (fit) log(who, 'images', 'picture 1: using the sample you already saw');
        else { const ref = [{blob: await urlBlob(p.url), name: 'reference.' + p.mime.split('/')[1]}];
          const im = who === 'Gemini' ? await geminiImages(prompt, 1, ref) : await gptImages(prompt, 1, ref);
          fit = im[0] && await fitLike(im[0], p); }
        if (!fit) throw new Error('no picture came back');
        p.same.forEach(j => out[j] = fit); drawn++;
        log(who, 'images', `picture ${pics.indexOf(p) + 1} redrawn (${drawn} of ${chosen.length})`);
      } catch (e) { if (e.cap) throw e; failedPics.push(pics.indexOf(p) + 1); log(who, 'images', `picture ${pics.indexOf(p) + 1} kept as it was: ${esc(e.message.slice(0, 120))}`, 'err'); }
    }));
    st('Illustrator', 'done');
  }
  // 4. designer: the look, in the styles only
  let src = orig; const notes = [];
  if (design.length || style.css) {
    const sketch = style.css ? `\n\nThe owner chose this look from a live preview made with this stylesheet. Build the look into the app's own styles so it matches that preview (cleanly, not as a pile of !important overrides at the end):\n${String(style.css).slice(0, 4000)}` : '';
    const rules = `Change ONLY the visual design: CSS, colours, fonts (Google Fonts allowed), spacing, borders, shadows, icons and layout polish. Do NOT change JavaScript logic, element ids, classes or attributes that scripts use, storage keys or how saved data is handled. Keep every {{DATA:n}} placeholder exactly where it is.`;
    for (let i = 0; i < Math.max(1, design.length); i += 5) {
      const b = design.slice(i, i + 5);
      const r = await editPass('Designer', `Restyle this app toward the look "${style.name}": ${style.look}\n${rules}${i === 0 ? sketch : ''}\n\n${b.length ? `Make these changes:\n${b.map((x, k) => `${k + 1}. ${x.title}: ${x.why}`).join('\n')}` : 'Apply the look only.'}${focus ? '\n\nOwner\'s focus: ' + focus : ''}`, src,
        [{find: '</head>', replace: '<style>/* restyled by Echelon (demo) */ body{letter-spacing:.01em}</style>\n</head>'}]);
      if (!r.skipped) { src = r.src; notes.push(r.notes); }
    }
  }
  // 5. QA: same errors as before at most, then photograph the result
  st('QA tester', 'live'); log('Studio', 'improve', 'QA tester running the restyled app');
  const base = await qaRun(raw); let html = await inlineImages(src, {}, out), after = await qaRun(html), fresh = after.filter(x => !base.includes(x));
  if (fresh.length) { log('Studio', 'improve', 'new issues: ' + esc(fresh.slice(0, 3).join('; ')) + ' - fixing', 'err');
    src = (await editPass('Designer', 'Fix these errors found when running the app, without undoing the design changes:\n' + fresh.join('\n'), src)).src; html = await inlineImages(src, {}, out); after = await qaRun(html); fresh = after.filter(x => !base.includes(x)); }
  log('Studio', 'improve', `QA: ${fresh.length ? fresh.length + ' new issue(s) remain' : 'runs with no new errors'}`, fresh.length ? 'err' : 'ok');
  const afterShots = DEMO ? [] : await snapApp(html); st('QA tester', 'done');
  if (afterShots.length) log('Studio', 'improve', `After:${shotRow(afterShots)}`, 'ok');
  // 6. you decide what to keep
  let keepDesign = true, keepPics = true;
  if (gates) {
    const r = await gate(`<h3>Keep the new look?</h3>${before.length ? `<p class="hint">Before</p>${shotRow(before)}` : ''}${afterShots.length ? `<p class="hint" style="margin-top:8px">After</p>${shotRow(afterShots)}` : ''}<p class="hint" style="margin-top:8px">Untick anything you don't want; the original is always included in the results.</p>` +
      `<div class="gi"><label><input type="checkbox" id="rk_d"${design.length ? ' checked' : ' disabled'}><span>New design (${design.length} change${design.length === 1 ? '' : 's'})</span></label></div><div class="gi"><label><input type="checkbox" id="rk_p"${drawn ? ' checked' : ' disabled'}><span>Redrawn pictures (${drawn})</span></label></div>`,
      () => ({d: $('rk_d').checked, p: $('rk_p').checked}));
    keepDesign = r.d; keepPics = r.p;
  }
  if (!keepDesign) src = orig; const finalData = keepPics ? out : data;
  const report = `# ${file.name}: restyle report\n\n${ad.summary || ''}\n\nCurrent style: ${ad.current || '-'}\n\n## Look chosen: ${style.name}\n${style.look}\n\nOther suggestions: ${styles.filter(x => x !== style).map(x => `${x.name} (${x.look})`).join('; ') || '-'}\n\n` +
    `## Design changes${keepDesign ? '' : ' (not kept)'}\n${design.map(x => `- **${x.title}**: ${x.why}`).join('\n') || '- none'}\n${notes.filter(Boolean).map(n => `- ${n}`).join('\n')}\n\n` +
    `## Pictures${keepPics ? '' : ' (not kept)'}\n${drawn} of ${chosen.length} chosen picture(s) redrawn in the "${style.name}" style, at their original sizes and formats.${failedPics.length ? ` Kept as they were: picture ${failedPics.join(', ')}.` : ''}\n\n## QA\n${fresh.length ? 'New issues: ' + fresh.join('; ') : 'No new errors.'} Saved data and app logic were not changed.`;
  return {orig: raw, src, data: finalData, report, summary: ad.summary || '', name: file.name.replace(/\.html?$/i, '')};
}

/* ---------- rebuild a website from its address (a site you own but can't edit) ---------- */
function rebuildBoard(){
  return `<div class="agent" style="grid-column:1/-1"><h3 class="Studio">Studio · rebuild</h3>${['Site reader', 'Illustrator', 'Product planner', 'Developer', 'Code reviewer', 'QA tester'].map(r => `<div class="role" id="r-studio-app-${slug(r)}"><span class="dot"></span>${r}</div>`).join('')}</div>`;
}
async function readSite(url, focus){
  const host = new URL(url).hostname, R = c => role('studio', 'app', 'Site reader', c);
  R('live'); log('Studio', 'app', `Site reader opening ${esc(url)} and its main pages`);
  const demo = JSON.stringify({site: {name: 'Demo Site', tagline: 'A demo business', purpose: 'Demo', audience: 'Customers'},
    style: {colors: ['#1F3A5F', '#F2A93B', '#FFFFFF'], fonts: 'clean sans-serif', mood: 'friendly', layout: 'hero, three service cards, contact footer'},
    nav: ['Home', 'Services', 'Contact'], pages: [{title: 'Home', url, sections: [{heading: 'Welcome', text: 'Demo welcome text.', items: [], images: [{id: 'hero', description: 'A sunny storefront', role: 'hero'}]}]},
      {title: 'Services', url: url + 'services', sections: [{heading: 'What we do', text: 'Demo services.', items: ['Service one', 'Service two'], images: []}]}],
    contact: {email: 'hello@example.com', phone: '555-0100', address: '1 Demo St'}, links: [], notes: 'Demo read.'});
  const raw = await claude(`You read an existing public website so it can be rebuilt as a new site by its owner. Use web_fetch on ${url} first, then fetch up to 6 of its most important internal pages linked from its navigation (same site only, no log-in pages). Capture the REAL content exactly as written: headings, paragraphs, lists, services, prices, hours, team, testimonials as shown, contact details, social and booking links. Describe every meaningful picture so it can be redrawn, and describe the visual style. Do not invent anything that isn't on the site. Return ONLY JSON: {"site": {"name", "tagline", "purpose", "audience"}, "style": {"colors": ["#hex"], "fonts", "mood", "layout"}, "nav": [page titles], "pages": [{"title", "url", "sections": [{"heading", "text", "items": [str], "images": [{"id": "short-id", "description", "role": "hero|logo|photo|icon"}]}]}], "contact": {}, "links": [{"label", "url"}], "notes": "anything that couldn't be read"}`,
    `SITE TO READ: ${url}${focus ? `\nOWNER'S NOTE: ${focus}` : ''}`, {web: true, domains: [host], max: 24000, fetchTokens: ECO() ? 20000 : 40000, timeout: 420000, mock: demo});
  let site; try { site = jsonOf(raw); } catch (e) { throw new Error('the site reader could not make sense of that site. Check the address opens in your browser, then try again'); }
  if (!site.pages?.length) throw new Error(`nothing could be read from ${host}. It may block automated readers or need a log-in`);
  R('done');
  const sections = site.pages.reduce((t, p) => t + (p.sections || []).length, 0);
  log('Studio', 'app', `Read ${site.pages.length} page(s), ${sections} section(s)${site.notes ? '. Note: ' + esc(String(site.notes).slice(0, 160)) : ''}`, 'ok');
  return site;
}
async function rebuildSite(url, focus, gates){
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url.trim();
  try { new URL(url); } catch (e) { throw new Error('that doesn\'t look like a web address'); }
  const site = await readSite(url, focus);
  const imgs = site.pages.flatMap(p => (p.sections || []).flatMap(s => (s.images || []).map(im => ({...im, page: p.title})))).filter(im => im.description && im.role !== 'icon');
  let pages = site.pages, draw = imgs.filter(im => im.role !== 'logo').slice(0, 4);
  const each = illusMode() === 'gemini' ? price().gemini_image_estimate : price().image_estimate;
  if (gates) {
    const r = await gate(`<h3>Rebuild "${esc(site.site?.name || new URL(url).hostname)}"</h3><p class="hint">${esc(site.site?.tagline || '')} Style read from the site: ${esc(site.style?.mood || '')}, ${esc((site.style?.colors || []).join(' '))}. Untick pages to leave out.</p>` +
      site.pages.map((p, i) => `<div class="gi"><label><input type="checkbox" id="rb_p${i}" checked><span><b>${esc(p.title)}</b> - ${(p.sections || []).map(s => esc(s.heading || '')).filter(Boolean).join(', ').slice(0, 160)}</span></label></div>`).join('') +
      (imgs.length ? `<p class="hint" style="margin-top:12px">Pictures to redraw in a matching style (photos can't be copied from the site; unticked ones get a placeholder you can swap for your own):</p>` +
        imgs.map((im, i) => `<div class="gi"><label><input type="checkbox" id="rb_i${i}"${draw.includes(im) ? ' checked' : ''}><span>${esc(im.role)} on ${esc(im.page)}: ${esc(im.description).slice(0, 140)}</span></label></div>`).join('') : ''),
      () => ({pages: site.pages.filter((_, i) => $('rb_p' + i).checked), draw: imgs.filter((_, i) => $('rb_i' + i)?.checked)}),
      () => { const n = document.querySelectorAll('[id^=rb_i]:checked').length; return `About ${money(1 + n * each)} for the build and ${n} picture${n === 1 ? '' : 's'}${DEMO ? ' (demo: free)' : ''}`; });
    pages = r.pages.length ? r.pages : site.pages; draw = r.draw.filter(im => imgs.includes(im));
  }
  // illustrator: redraw the chosen pictures from their descriptions, in one style that suits the site
  const results = {}; const styleLine = `${site.style?.mood || 'modern'} style, colours ${(site.style?.colors || []).join(', ') || 'to suit the brand'}`;
  if (draw.length) {
    role('studio', 'app', 'Illustrator', 'live'); const who = illusMode() === 'gemini' ? 'Gemini' : 'ChatGPT';
    log(who, 'images', `Illustrator drawing ${draw.length} picture(s) for the new site`);
    await Promise.all(draw.map(async (im, k) => {
      try { const out = who === 'Gemini' ? await geminiImages(`Website ${im.role} image: ${im.description}. ${styleLine}. No text or logos.`, 1) : await gptImages(`Website ${im.role} image: ${im.description}. ${styleLine}. No text or logos.`, 1);
        if (out[0]) results['img_' + slug(im.id || 'p' + k)] = {text: `Shows: ${im.description} (${im.role}, ${im.page} page). Critic: ok`, images: [await shrink(out[0], 1600)]}; }
      catch (e) { if (e.cap) throw e; log(who, 'images', `picture "${esc(im.description.slice(0, 60))}" skipped: ${esc(e.message.slice(0, 100))}`, 'err'); }
    }));
    role('studio', 'app', 'Illustrator', 'done');
  } else role('studio', 'app', 'Illustrator', 'done');
  const keep = {...site, pages};
  results.site = {text: `CONTENT READ FROM THE EXISTING SITE ${url} (use it word for word):\n${JSON.stringify(keep, null, 1).slice(0, 150000)}`, images: []};
  const goal = `Rebuild the website "${site.site?.name || new URL(url).hostname}" (${url}) as a new, modern, mobile-first single-file website for its owner. Keep ALL of its real content exactly as written in the MATERIAL (wording, services, prices, hours, contact details, links); never invent facts. Pages: ${pages.map(p => p.title).join(', ')}; make them sections or tabs with a clear menu. Visual direction: keep its brand colours (${(site.style?.colors || []).join(', ') || 'from the site'}) and ${site.style?.mood || 'its'} feel, but cleaner and current. Use the AVAILABLE ARTWORK where it fits; for any other picture the old site had, leave a tasteful labelled placeholder the owner can replace.${focus ? ' Owner\'s changes: ' + focus : ''}`;
  const built = await studioBuild(goal, results, null);
  return {built, results, site, title: (site.site?.name || new URL(url).hostname) + ' (rebuilt)'};
}

