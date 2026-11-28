/* Echelon: Basics shared by everything: helpers ($, esc, toast), the Stop-button fetch wrapper, settings, tabs and the IndexedDB store.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.min.mjs';
/* The PowerPoint and zip libraries load only when a job needs them, so Echelon opens faster. */
const LIBSRC = {zip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', pptx: 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js'}, LIBP = {};
function lib(k){
  if ((k === 'zip' && window.JSZip) || (k === 'pptx' && window.PptxGenJS)) return Promise.resolve();
  return LIBP[k] ||= new Promise((res, rej) => { const el = document.createElement('script'); el.src = LIBSRC[k]; el.onload = () => res();
    el.onerror = () => { delete LIBP[k]; el.remove(); rej(new Error('a needed library could not load. Check the internet connection and try again')); }; document.head.appendChild(el); });
}
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.worker.min.mjs';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* Only web links are shown as clickable; javascript:, data: and the like become a harmless '#'. */
/* Stop button: every AI request made during a run listens to RUNCTL, so Stop cancels the ones in flight and blocks new ones. */
let RUNCTL = null;
{ const _fetch = window.fetch.bind(window);
  window.fetch = (u, o = {}) => {
    const c = RUNCTL; if (!c) return _fetch(u, o);
    if (c.signal.aborted) return Promise.reject(new Error('stopped by you'));
    const sig = o.signal ? (AbortSignal.any ? AbortSignal.any([o.signal, c.signal]) : o.signal) : c.signal;
    return _fetch(u, {...o, signal: sig}).catch(e => { if (c.signal.aborted) throw new Error('stopped by you'); throw e; });
  }; }
function stopRun(){ try { QUEUE_STOP = true; } catch (e) {} if (!RUNCTL || RUNCTL.signal.aborted) return; RUNCTL.abort(); $('dirst').textContent = 'Stopping'; $('stopbtn').disabled = true; try { $('g_no')?.click(); } catch (e) {} toast('Stopping. Anything already paid for is kept, and you can resume the run.'); }
const safeURL = u => { try { const x = new URL(String(u || ''), location.href); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch (e) { return '#'; } };
const toast = msg => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; d.title = 'Tap to close'; d.onclick = () => d.remove(); $('toastwrap').appendChild(d); let t = setTimeout(() => d.remove(), Math.max(4000, Math.min(12000, String(msg).length * 70))); d.onmouseenter = () => clearTimeout(t); d.onmouseleave = () => { t = setTimeout(() => d.remove(), 3000); }; };

/* ---------- settings ---------- */
const DEFAULTS = {
  k_anthropic:'', k_openai:'', k_perplexity:'', k_gemini:'', m_gem:'gemini-3.8-flash', m_tts:'gemini-3.8-flash-tts', tts_voice:'Kore',
  m_director:'claude-opus-5-5', m_worker:'claude-sonnet-5-5', m_builder:'claude-opus-5-5', m_gpt:'gpt-6.2-sol', m_img:'gpt-image-2.6-flare', m_edit:'gpt-image-2.6-sunburst', m_fast:'claude-haiku-5-5', m_improve:'claude-sonnet-5-5', m_pplx:'perplexity/sonar', pplx_effort:'low', m_gem_review:'gemini-4-argon', m_best:'claude-fable-5-2', illus:'chatgpt', m_gimg:'gemini-3-pro-image',
  cands:2, minscore:7, cap:5, prices:'',
  scope:'Canadian commercial airline flying the Boeing 737 MAX (aeroplanes only), operating under CARs Part VII, Subpart 705. Leave out helicopters, gyroplanes, gliders, balloons, ultra-lights and drones unless a task asks for them.',
  house:'Clean, modern technical illustration for airline pilot training. Flat vector-like shading with subtle depth, white or very light grey background, a restrained palette of navy, mid blue, cool greys and a single amber accent for the item that matters. Crisp edges, even studio lighting, uncluttered composition with generous margins, readable at slide size. Absolutely no text, letters, numbers, logos or watermarks in the image.'
};
const ls = { get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch(e){} } };
let S = { ...DEFAULTS, ...JSON.parse(ls.get('concordium.settings') || '{}') };
const FIELDS = Object.keys(DEFAULTS);
const BEST = () => !!document.getElementById('best')?.checked;
// Economy: Sonnet directs, Haiku runs the teams, lighter thinking, one Claude-paid app review fewer, lighter web lookups
const ECO = () => !BEST() && !!document.getElementById('eco')?.checked;
const WRK = () => ECO() ? S.m_fast : S.m_worker;
const DIR = () => BEST() ? S.m_best : ECO() ? S.m_worker : S.m_director, BLD = () => BEST() ? S.m_best : ECO() ? (S.m_improve || S.m_worker) : S.m_builder, IMP = () => BEST() ? S.m_best : (S.m_improve || S.m_worker);
{ const OLD = {m_gpt: ['gpt-5.6'], m_img: ['gpt-image-2', 'gpt-image-1', 'gpt-image-1.5'], m_edit: ['gpt-image-1.5', 'gpt-image-1', 'gpt-image-2']}; let ch = false;
  for (const [k, olds] of Object.entries(OLD)) if (olds.includes(S[k])) { S[k] = DEFAULTS[k]; ch = true; }
  if (ch) ls.set('concordium.settings', JSON.stringify(S)); }
function fillSettings(){ FIELDS.forEach(k => { if ($(k)) $(k).value = S[k]; }); }
function saveSettings(){ FIELDS.forEach(k => { if ($(k)) S[k] = $(k).type === 'number' ? Number($(k).value) : $(k).value.trim(); }); ls.set('concordium.settings', JSON.stringify(S)); toast('Settings saved'); renderStatus(); try { scheduleSync(); } catch (e) {} }
fillSettings();
$('save').onclick = saveSettings; $('save2').onclick = saveSettings;
async function renderIdle(){
  const box = $('idle'); if (!box) return;
  const demo = $('demo') && $('demo').checked, on = k => demo || !!S[k];
  const team = [['Claude', 'k_anthropic', 'Director · writing · reviews · builds'], ['ChatGPT', 'k_openai', 'Illustrations · image critic'], ['Gemini', 'k_gemini', 'Second opinion · page reading · narration'], ['Perplexity', 'k_perplexity', 'Web research (Create)']];
  const runs = (await runMeta()).filter(r => (r.mode || 'create') === MODE).sort((a, b) => b.at - a.at).slice(0, 3);
  const cur = SPEND[monthKey()] || {}, tot = (cur.anthropic || 0) + (cur.openai || 0) + (cur.perplexity || 0) + (cur.gemini || 0);
  const docs = (await dbAll('docs')).filter(d => libOf(d) === MODE && !d.superseded).length;
  box.innerHTML = `<h2 style="margin:0">Your team</h2><p class="hint">${MODE === 'work' ? 'Everything is built from your Work library, with every fact cited.' : 'Open for ideas, apps and anything creative.'}</p>
    <div class="tm">${team.map(([n, k, d]) => `<div class="agent ag"><h3 class="${n}">${n}</h3><p>${d}</p><div class="k ${on(k) ? 'ok' : 'st'}">${on(k) ? (demo ? 'Demo' : 'Connected') : 'No key yet'}</div></div>`).join('')}</div>
    <div class="stats"><div><div class="st">This month</div><div class="big">${money(tot)}</div><div class="st">${cur.runs || 0} run(s)</div></div><div><div class="st">${MODE === 'work' ? 'Work library' : 'Create library'}</div><div class="big">${docs}</div><div class="st">document(s) in use</div></div></div>
    ${runs.length ? `<h3 style="margin-top:16px">Recent</h3><div class="list" style="margin-top:8px">${runs.map(r => `<div class="item"><div>${esc(r.title)}<small>${new Date(r.at).toLocaleDateString()}${r.project ? ' · ' + esc(r.project) : ''}</small></div><button class="sm" data-open="${esc(r.id)}">Open</button></div>`).join('')}</div>` : '<p class="hint" style="margin-top:14px">Your finished work will show up here.</p>'}`;
}
function renderStatus(){
  renderIdle();
  const demo = $('demo') && $('demo').checked;
  $('aistatus').innerHTML = (demo ? '<span class="demo"><i></i>Demo mode</span>' : '') + [['Claude', S.k_anthropic], ['ChatGPT', S.k_openai], ['Gemini', S.k_gemini], ['Perplexity', S.k_perplexity]].map(([n, k]) => `<span class="${k ? 'on' : ''}" title="${n}${k ? ' connected' : ': no key yet'}"><i></i>${n}</span>`).join('');
}
$('reset').onclick = () => { const keep = {k_anthropic:S.k_anthropic,k_openai:S.k_openai,k_perplexity:S.k_perplexity,k_gemini:S.k_gemini}; S = {...DEFAULTS, ...keep}; fillSettings(); saveSettings(); };

/* ---------- tabs ---------- */
let MODE = 'work';
const NAVB = [...document.querySelectorAll('nav button')];
NAVB.forEach((b, i) => { const sec = ['work', 'create'].includes(b.dataset.tab) ? 'run' : b.dataset.tab; b.id = 'navtab-' + b.dataset.tab; b.setAttribute('aria-controls', 'tab-' + sec); b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
  b.onkeydown = e => { const k = {ArrowRight: 1, ArrowLeft: -1, Home: -99, End: 99}[e.key]; if (!k) return; e.preventDefault(); const j = k === -99 ? 0 : k === 99 ? NAVB.length - 1 : (i + k + NAVB.length) % NAVB.length; NAVB[j].focus(); NAVB[j].click(); }; });
NAVB.forEach(b => b.onclick = () => {
  NAVB.forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; });
  try { $('tab-' + (['work', 'create'].includes(b.dataset.tab) ? 'run' : b.dataset.tab)).setAttribute('aria-labelledby', b.id); } catch (e) {}
  const t = b.dataset.tab, sec = (t === 'work' || t === 'create') ? 'run' : t;
  ['run','sum','library','settings'].forEach(x => $('tab-' + x).hidden = x !== sec);
  if (sec === 'sum') renderSumHistory();
  if (sec === 'run') setMode(t);
});

/* ---------- IndexedDB ---------- */
function blockedHere(){
  if (document.getElementById('blocked')) return;
  const inViewer = /sharepoint\.com|onedrive|teams\.microsoft|office\.com/i.test(document.referrer + location.href) || window.top !== window;
  const d = document.createElement('div'); d.id = 'blocked';
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:20px;background:rgba(5,11,31,.92);backdrop-filter:blur(6px)';
  d.innerHTML = `<div style="max-width:560px;background:#0e1c44;border:1px solid #f5b94e;border-radius:18px;padding:22px 24px;color:#eef2fb;font:16px/1.55 Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)">
  <h2 style="margin:0 0 8px;color:#f5b94e;font:600 22px 'Space Grotesk',sans-serif">Echelon can't save anything here</h2>
  <p style="margin:0 0 12px">${inViewer ? 'This page is open inside a viewer (SharePoint, OneDrive or Teams)' : 'This browser window'} blocks the storage Echelon uses for your library, settings and history, so it can't run.</p>
  <ol style="margin:0 0 12px;padding-left:22px"><li>Open <b>github.com/klassen580/Echelon</b>, tap <b>Code</b> → <b>Download ZIP</b>.</li><li>Unzip it, open the folder and double-click <b>index.html</b>. Keep the whole folder together: the app needs its <b>css</b> and <b>js</b> folders. The address should start with <b>file:///</b>.</li></ol>
  <p style="margin:0;color:#aeb9d6;font-size:14px">Private or InPrivate windows and some company settings can also block storage. If it still appears, try a normal window or another browser.</p></div>`;
  (document.body || document.documentElement).appendChild(d);
}
const db = new Promise((res, rej) => {
  let r; try { r = indexedDB.open('concordium', 4); } catch (e) { addEventListener('DOMContentLoaded', blockedHere); if (document.body) blockedHere(); return; }
  r.onupgradeneeded = () => { ['docs','refs','runs','active','images','spaces'].forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, {keyPath:'id'}); }); };
  r.onsuccess = () => res(r.result); r.onerror = () => { blockedHere(); }; });
/* Full screen: the app runs inside a sandboxed frame with no access to Echelon's own storage (keys, library). */
let FULLURL = '';
function sealedPage(html, title = 'App preview'){
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe sandbox="allow-scripts allow-forms allow-modals" srcdoc="${withShim(html).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></body></html>`;
}
function setFull(html){
  try { if (FULLURL) URL.revokeObjectURL(FULLURL); } catch (e) {}
  const wrap = sealedPage(html);
  FULLURL = URL.createObjectURL(new Blob([wrap], {type: 'text/html'})); $('appfull').href = FULLURL;
}
/* Object URLs for downloads are revoked when the list that showed them is redrawn. */
const OURLS = {};
function objURL(group, blob){ const u = URL.createObjectURL(blob); (OURLS[group] = OURLS[group] || []).push(u); return u; }
/* Download links: HTML files are handed over as plain bytes so "open in new tab" can't run them on Echelon's own origin (where the keys are). */
function dlURL(group, blob){ return objURL(group, /html/i.test(blob.type || '') ? new Blob([blob], {type: 'application/octet-stream'}) : blob); }
function freeURLs(group){ for (const u of OURLS[group] || []) try { URL.revokeObjectURL(u); } catch (e) {} OURLS[group] = []; }
/* Storage problems are reported instead of leaving a run waiting forever. */
let DBWARNED = 0;
function dbFail(e, what){
  const quota = e && /quota/i.test((e.name || '') + (e.message || ''));
  if (Date.now() - DBWARNED > 8000) { DBWARNED = Date.now(); try { toast(quota ? 'Storage is full, so ' + what + ' was not saved. Delete old runs or pictures, and see Settings → Backup and restore.' : 'Could not ' + what + ': ' + ((e && e.message) || 'storage error')); } catch (x) {} }
  return new Error((quota ? 'Storage is full: ' : 'Storage error: ') + ((e && e.message) || what));
}
/* Light list data for runs: lists read this instead of loading every run's files and pictures each time. */
let RUNMETA = null;
function recSize(v, depth = 0){ if (v == null || depth > 8) return 0; if (v instanceof Blob) return v.size; if (typeof v === 'string') return v.length; if (typeof v !== 'object') return 8;
  let n = 0; for (const x of Array.isArray(v) ? v : Object.values(v)) n += recSize(x, depth + 1); return n; }
const metaOf = r => ({id: r.id, at: r.at, mode: r.mode, title: r.title || '', project: r.project || '', otype: r.otype, outside: r.outside, cost: r.cost, demo: r.demo, space: r.space, localOnly: r.localOnly, size: recSize(r)});
async function runMeta(){ if (!RUNMETA) { const m = new Map(); for (const r of await dbAll('runs')) m.set(r.id, metaOf(r)); RUNMETA = m; } return [...RUNMETA.values()]; }
async function dbAll(store){ const d = await db; return new Promise((r, j) => { let q; try { q = d.transaction(store).objectStore(store).getAll(); } catch (e) { return j(dbFail(e, 'read ' + store)); } q.onsuccess = () => r(q.result || []); q.onerror = () => j(dbFail(q.error, 'read ' + store)); }); }
async function dbPut(store, v){ const d = await db; return new Promise((r, j) => { let t; try { t = d.transaction(store,'readwrite'); t.objectStore(store).put(v); } catch (e) { return j(dbFail(e, 'save to ' + store)); } t.onerror = t.onabort = () => j(dbFail(t.error, 'save to ' + store)); t.oncomplete = () => { if (store === 'runs' && RUNMETA && v && v.id) RUNMETA.set(v.id, metaOf(v)); if (store !== 'active') try { scheduleSync(); } catch (e) {} r(); }; }); }
async function dbDel(store, id){ const d = await db; return new Promise((r, j) => { let t; try { t = d.transaction(store,'readwrite'); t.objectStore(store).delete(id); } catch (e) { return j(dbFail(e, 'delete from ' + store)); } t.onerror = t.onabort = () => j(dbFail(t.error, 'delete from ' + store)); t.oncomplete = () => { if (store === 'runs' && RUNMETA) RUNMETA.delete(id); if (store !== 'active') try { scheduleSync(); } catch (e) {} r(); }; }); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

