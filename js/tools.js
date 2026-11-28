/* Echelon: Summarize tab, connection test, full system check and demo images.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- summarize tab ---------- */
let SUMDOCS = [], SUMRUN = null;
async function readAny(f, onNeed){ await lib('zip');
  const n = f.name.toLowerCase();
  if (n.endsWith('.pdf') || f.type === 'application/pdf') { const r = await readPages(f, onNeed); return {pages: r.pages, unit: 'p.', ai: r.ai}; }
  if (n.endsWith('.docx') || n.endsWith('.pptx')) {
    const zip = await JSZip.loadAsync(f), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
    if (n.endsWith('.pptx')) {
      const slides = Object.keys(zip.files).filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
      const pages = [];
      for (const sl of slides) { const d = new DOMParser().parseFromString(await zip.file(sl).async('string'), 'application/xml');
        pages.push([...d.getElementsByTagNameNS(A, 'p')].map(p => [...p.getElementsByTagNameNS(A, 't')].map(t => t.textContent).join('')).filter(Boolean).join('\n')); }
      for (const [k, nt] of Object.keys(zip.files).filter(x => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(x)).entries()) {
        const d = new DOMParser().parseFromString(await zip.file(nt).async('string'), 'application/xml'); const txt = [...d.getElementsByTagNameNS(A, 't')].map(t => t.textContent).join(' ');
        const idx = +nt.match(/(\d+)\.xml$/)[1] - 1; if (txt.trim() && pages[idx] != null) pages[idx] += '\nSpeaker notes: ' + txt; }
      return {pages, unit: 'slide'};
    }
    const d = new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'), 'application/xml');
    const paras = [...d.getElementsByTagNameNS(W, 'p')].map(p => { const st = p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') || ''; const t = [...p.getElementsByTagNameNS(W, 't')].map(x => x.textContent).join(''); return /heading|title/i.test(st) && t ? '## ' + t : t; }).filter(Boolean);
    const pages = []; let buf = '';
    for (const p of paras) { if (buf.length + p.length > 3500 && buf) { pages.push(buf); buf = ''; } buf += p + '\n'; }
    if (buf) pages.push(buf);
    return {pages, unit: 'part'};
  }
  return {pages: (await f.text()).split(/\f/).flatMap(t => t.length > 5000 ? t.match(/[\s\S]{1,4000}(?:\n|$)/g) : [t]), unit: 'part'};
}
const sumReader = () => { const v = $('sumai').value, g = DEMO ? hasGem() : !!S.k_gemini, c = DEMO || !!S.k_anthropic; if (!c && g) return 'gemini'; if (!g) return 'claude'; return v === 'gemini' ? 'gemini' : v === 'claude' ? 'claude' : (SUMDOCS.reduce((t, d) => t + d.chars, 0) > 300000 ? 'gemini' : 'claude'); };
const sumModel = () => sumReader() === 'gemini' ? S.m_gem : S.m_worker;
const sumAsk = (sys, p, max, mock, cache = '') => sumReader() === 'gemini' ? gemini(sys, cache ? cache + '\n\n' + p : p, {max, mock}) : claude(sys, p, {max, mock, cache});
function sumEstimate(){
  const chars = SUMDOCS.reduce((t, d) => t + d.chars, 0), outT = {short: 900, standard: 2200, long: 5000}[$('sumlen').value];
  const passes = Math.max(1, Math.ceil(chars / (sumReader() === 'gemini' ? 1200000 : 360000)));
  return tokCost(sumModel(), chars / 3.8 + 2000 * passes, outT * (passes > 1 ? passes + 1 : 1));
}
function sumInfo(){
  if (!SUMDOCS.length) { $('suminfo').textContent = 'Pick one document, or two to compare them.'; $('sumgo').disabled = true; return; }
  const words = Math.round(SUMDOCS.reduce((t, d) => t + d.chars, 0) / 5.8);
  $('suminfo').innerHTML = SUMDOCS.map(d => `<b>${esc(d.name)}</b>: ${d.pages.length} ${d.unit === 'slide' ? 'slides' : d.unit === 'p.' ? 'pages' : 'parts'}${d.ai ? `, ${d.ai.pages} read by ${d.ai.by}` : ''}`).join('<br>') + `<br>About ${words.toLocaleString()} words · read by ${sumReader() === 'gemini' ? 'Gemini' : 'Claude'} · estimated ${money(sumEstimate())}${DEMO ? ' (demo: free)' : ''}`;
  $('sumgo').disabled = false;
  if (SUMDOCS.length === 2 && $('sumtype').value !== 'compare') $('sumtype').value = 'compare';
}
['sumtype', 'sumlen', 'sumai'].forEach(id => $(id).addEventListener('change', sumInfo));
$('sumfile').onchange = async e => {
  if (opBusy()) { e.target.value = ''; return; } const fs = [...e.target.files].slice(0, 2); SUMDOCS = []; $('sumgo').disabled = true; DEMO = $('demo').checked;
  for (const f of fs) {
    $('suminfo').textContent = `Reading ${f.name}...`;
    try {
      const onNeed = $('sumscan').checked && (DEMO || S.k_gemini || S.k_anthropic) ? async (need, total) => { const c = await confirmAI(f.name, need, total, 'sumconfirm'); if (c === 'scan') need.splice(0, need.length, ...need.filter(x => x.why === 'scan')); return !!c; } : null;
      READ_TARGET = 'sumconfirm'; const r = await readAny(f, onNeed).finally(() => { READ_TARGET = 'aiconfirm'; });
      SUMDOCS.push({name: f.name, file: f, pages: r.pages, unit: r.unit, ai: r.ai || null, chars: r.pages.reduce((t, p) => t + p.length, 0)});
    } catch (err) { toast(`Could not read ${f.name}: ${err.message}`); }
  }
  sumInfo();
};
const SUMTYPES = {
  brief: 'an executive brief: a one-paragraph bottom line, then the 5-8 most important points, then risks, decisions or actions the reader must know about',
  points: 'a key-points summary: grouped bullet points under short headings, covering every important point in the document',
  detailed: 'a section-by-section summary following the document\'s own structure, with a heading for each major section',
  procedures: 'an extract of every procedure, limitation, number, callout, memory item and caution or warning, quoted exactly as written, grouped by topic, with nothing paraphrased',
  study: 'study notes for learning this material: core concepts explained simply, key facts to memorise, common misconceptions, then 10 self-test questions with answers',
  compare: 'a comparison of the two documents: what changed, what was added and what was removed, with a table | Topic | Document A | Document B | Why it matters |, then the practical impact'
};
const LENS = {short: 'Keep it short: under 300 words.', standard: 'Standard length: about 500-900 words.', long: 'Long and thorough: cover everything of substance, up to about 2,500 words.'};
const docText = d => d.pages.map((t, i) => `[${d.unit} ${i + 1}]\n${t}`).join('\n\n');
$('sumgo').onclick = async () => {
  if (!SUMDOCS.length) return; if (opBusy()) return; DEMO = $('demo').checked;
  if (!DEMO && !(S.k_anthropic || S.k_gemini)) { toast('Add a Claude or Gemini key in Settings, or turn on Demo mode'); return; }
  const type = SUMDOCS.length === 2 ? 'compare' : ($('sumtype').value === 'compare' ? 'brief' : $('sumtype').value);
  const sys = `You summarize documents for ${$('sumaud').value.trim() || 'professionals'} with complete accuracy. Write ${SUMTYPES[type]}. ${LENS[$('sumlen').value]} Cite the source after each point exactly like (${SUMDOCS[0].unit} 12)${SUMDOCS.length === 2 ? ', prefixing A: or B: for the document' : ''}. Quote numbers, limits and procedure wording exactly. Never add facts that are not in the document; if something important is unclear or missing, say so. Use Markdown with clear headings.` + ($('sumfocus').value.trim() ? ` Give extra weight to: ${$('sumfocus').value.trim()}.` : '');
  $('sumgo').disabled = true; $('sumgo').textContent = 'Reading...'; resetCost(); RUNNING = true; CUR_RULES = rulesFor('sum');
  $('sumidle').hidden = true; $('sumres').hidden = false; $('sumtitle').textContent = SUMDOCS.map(d => d.name).join(' vs ');
  $('summd').innerHTML = '<p class="st">The reader is working through the document...</p>'; $('sumanswers').innerHTML = ''; $('sumdl').innerHTML = ''; $('sumcost').textContent = '';
  try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  try {
    const LIMIT = sumReader() === 'gemini' ? 1200000 : 360000, maxOut = {short: 1500, standard: 3500, long: 8000}[$('sumlen').value];
    let mdOut;
    const demoMd = `## Bottom line\nDemo summary of ${SUMDOCS.map(d => d.name).join(' and ')}.\n\n## Key points\n- First key point (${SUMDOCS[0].unit} 1)\n- Second key point with an exact number (${SUMDOCS[0].unit} 2)\n\n## Check\n- Nothing here was added from outside the document.`;
    if (type === 'compare') {
      const [a, b] = SUMDOCS, half = LIMIT / 2, ta = docText(a), tb = docText(b);
      if (ta.length + tb.length <= LIMIT * 0.95) mdOut = await sumAsk(sys, `DOCUMENT A: ${a.name}\n${ta}\n\n=====\n\nDOCUMENT B: ${b.name}\n${tb}`, maxOut, demoMd);
      else {
        // Too long for one read: compare matching stretches of both documents, then write the comparison from those notes. Nothing is skipped.
        const n = Math.ceil(Math.max(ta.length, tb.length) / (half * 0.85)); let cut = false;
        const part = (d, k) => { const f = Math.floor(d.pages.length * k / n), t = Math.max(f + 1, Math.floor(d.pages.length * (k + 1) / n)), txt = d.pages.slice(f, t).map((x, i) => `[${d.unit} ${f + i + 1}]\n${x}`).join('\n\n'); if (txt.length > half) cut = true; return {from: f + 1, to: Math.min(t, d.pages.length), text: txt.slice(0, half)}; };
        const notes = [];
        for (let k = 0; k < n; k++) {
          const pa = part(a, k), pb = part(b, k);
          $('summd').innerHTML = `<p class="st">Comparing part ${k + 1} of ${n}...</p>`;
          notes.push(await sumAsk('You compare matching parts of two revisions or versions of a document. List every real difference (added, removed, changed wording, numbers or limits) with citations like (A: ' + a.unit + ' 12) and (B: ' + b.unit + ' 14). Content that seems to have moved to a neighbouring part is not a removal: say it may have moved.', `DOCUMENT A: ${a.name}, ${a.unit} ${pa.from}-${pa.to}\n${pa.text}\n\n=====\n\nDOCUMENT B: ${b.name}, ${b.unit} ${pb.from}-${pb.to}\n${pb.text}`, 6000, `- Demo difference in part ${k + 1}`));
        }
        $('summd').innerHTML = '<p class="st">Writing the comparison...</p>';
        mdOut = await sumAsk(sys + ' You are working from notes comparing each part of the two documents; keep their citations, and drop "may have moved" items that another part shows were only moved.', `DOCUMENTS: A: ${a.name} (${a.pages.length}), B: ${b.name} (${b.pages.length})\n\nNOTES BY PART:\n${notes.map((x, k) => `--- Part ${k + 1} ---\n${x}`).join('\n\n')}`, maxOut, demoMd);
        mdOut += `\n\n_Compared in ${n} parts because the documents are long.${cut ? ' Some very long pages were too big to read whole, so check the end of the longest pages yourself.' : ''}_`;
      }
    } else {
      const d = SUMDOCS[0], full = docText(d);
      if (full.length <= LIMIT) mdOut = await sumAsk(sys, `DOCUMENT: ${d.name}\n\n${full}`, maxOut, demoMd);
      else {
        const parts = []; let buf = '', from = 1;
        d.pages.forEach((t, i) => { const piece = `[${d.unit} ${i + 1}]\n${t}\n\n`; if (buf.length + piece.length > LIMIT * 0.85 && buf) { parts.push({from, to: i, text: buf}); buf = ''; from = i + 1; } buf += piece; });
        if (buf) parts.push({from, to: d.pages.length, text: buf});
        const notes = [];
        for (const [k, pt] of parts.entries()) {
          $('summd').innerHTML = `<p class="st">Reading part ${k + 1} of ${parts.length} (${d.unit} ${pt.from}-${pt.to})...</p>`;
          notes.push(await sumAsk(`You take thorough notes on part of a long document for a later summary. Capture every important point, number, limit and procedure with its exact citation like (${d.unit} 12). Quote exact wording for numbers and procedures.`, `DOCUMENT: ${d.name}, ${d.unit} ${pt.from}-${pt.to}\n\n${pt.text}`, 6000, `Notes for part ${k + 1} (${d.unit} ${pt.from})`));
        }
        $('summd').innerHTML = '<p class="st">Writing the final summary...</p>';
        mdOut = await sumAsk(sys + ' You are working from detailed notes on each part of the document; keep their citations.', `DOCUMENT: ${d.name} (${d.pages.length} ${d.unit === 'p.' ? 'pages' : 'parts'})\n\nNOTES BY PART:\n${notes.map((n, k) => `--- Part ${k + 1} ---\n${n}`).join('\n\n')}`, maxOut, demoMd);
      }
    }
    const title = (type === 'compare' ? 'Comparison: ' : 'Summary: ') + SUMDOCS.map(d => d.name).join(' vs ');
    $('summd').innerHTML = md(mdOut);
    const files = [{label: 'summary (printable)', name: fileName(title, 'html'), blob: new Blob([printHtml(title, `# ${title}\n\n${mdOut}`)], {type: 'text/html'})}, {label: 'summary (Markdown)', name: fileName(title, 'md'), blob: new Blob([`# ${title}\n\n${mdOut}`], {type: 'text/markdown'})}];
    SUMRUN = {id: uid(), at: Date.now(), mode: 'sum', title, goal: title, otype: 'summary', results: {}, files, md: mdOut, cost: {...RUNCOST}, demo: DEMO, qa: []};
    await dbPut('runs', SUMRUN); showSum(SUMRUN, true);
    if (!DEMO) { (SPEND[monthKey()] ||= {anthropic: 0, openai: 0, perplexity: 0, gemini: 0, runs: 0}).runs++; ls.set('concordium.spend', JSON.stringify(SPEND)); }
    renderSumHistory();
  } catch (e) { $('summd').innerHTML = `<p class="bad">Summary failed: ${esc(e.message)}</p>`; }
  RUNNING = false; $('sumgo').disabled = false; $('sumgo').textContent = 'Summarize'; try { await wake?.release(); } catch (e) {} wake = null;
};
function showSum(run, live){
  SUMRUN = run; $('sumidle').hidden = true; $('sumres').hidden = false;
  $('sumtitle').textContent = run.title; $('summd').innerHTML = md(run.md);
  $('sumcost').textContent = `${run.demo ? 'Demo estimate' : 'Cost'}: ${money(run.cost?.total || 0)} · ${new Date(run.at).toLocaleString()}`;
  const box = $('sumdl'); box.innerHTML = ''; freeURLs('sum');
  for (const f of run.files) { const a = document.createElement('a'); a.href = objURL('sum', f.blob); a.download = f.name; a.textContent = 'Download ' + f.label;
    a.style.cssText = 'display:inline-flex;align-items:center;min-height:46px;padding:0 16px;border-radius:12px;background:linear-gradient(100deg,#ffe6a8 0%,#f5b94e 50%,#e8892a 100%);color:#0b1633;font-weight:600;text-decoration:none;font-weight:600'; box.appendChild(a); }
  $('sumanswers').innerHTML = (run.qa || []).map(x => `<div class="gi" style="margin-top:10px"><b>${esc(x.q)}</b><div class="md">${md(x.a)}</div></div>`).join('');
  const have = live && SUMDOCS.length; $('sumqa').hidden = false;
  $('sumq').placeholder = have ? 'e.g. What are the crosswind limits for autoland?' : 'Re-select the document above to ask more questions about it';
  $('sumsave').disabled = !have; $('sumask').disabled = !have;
  const fill = () => { $('sumfold').innerHTML = FOLDERS[$('sumlib').value].map(f => `<option>${esc(f)}</option>`).join(''); }; fill(); $('sumlib').onchange = fill;
}
$('sumask').onclick = async () => {
  const q = $('sumq').value.trim(); if (!q || !SUMDOCS.length || !SUMRUN) return; if (opBusy()) return; DEMO = $('demo').checked;
  $('sumask').disabled = true; $('sumask').textContent = 'Looking...'; resetCost(); CUR_RULES = rulesFor('sum');
  try {
    const all = SUMDOCS.map((d, k) => ({d, k})), LIMIT = sumReader() === 'gemini' ? 1000000 : 300000;
    let ctx = all.map(({d}) => `DOCUMENT: ${d.name}\n${docText(d)}`).join('\n\n=====\n\n');
    if (ctx.length > LIMIT) { const L = new Library(SUMDOCS.map(d => ({source: d.name, rev: '', passages: d.pages.flatMap((t, i) => chunk(t).map(text => ({page: i + 1, text})))}))); ctx = L.search(q, 14).map(h => `[${h.source}, ${SUMDOCS[0].unit} ${h.page}]\n${h.text}`).join('\n\n'); }
    const a = await sumAsk(`Answer the question using ONLY the document below. Lead with the direct answer, quote numbers and procedure wording exactly, and cite like (${SUMDOCS[0].unit} 12). If the document does not answer it, say so plainly.`, `QUESTION: ${q}`, 2500, `**Demo answer** to "${q}" (${SUMDOCS[0].unit} 1)`, ctx);
    SUMRUN.qa = [...(SUMRUN.qa || []), {q, a}]; SUMRUN.cost.total = (SUMRUN.cost.total || 0) + RUNCOST.total; await dbPut('runs', SUMRUN);
    $('sumq').value = ''; showSum(SUMRUN, true);
  } catch (e) { toast('Question failed: ' + e.message); }
  $('sumask').disabled = false; $('sumask').textContent = 'Ask';
};
$('sumsave').onclick = async () => {
  if (!SUMDOCS.length) return; const lib = $('sumlib').value, folder = $('sumfold').value || 'General';
  for (const d of SUMDOCS) {
    const m = (d.pages[0] || '').slice(0, 600).match(/SOURCE:\s*([^|\n]+?)\s*(?:\|\s*REV(?:ISION)?:\s*([^\n|]+?))?\s*(?:\n|$)/i);
    const nd = {id: uid(), lib, folder, name: d.name, source: m ? m[1].trim() : d.name.replace(/\.[^.]+$/, ''), rev: m && m[2] ? m[2].trim() : '', passages: d.pages.flatMap((t, i) => chunk(t).map(text => ({page: i + 1, text}))), added: Date.now(), ai: d.ai};
    await dbPut('docs', nd); await detectRevision(nd);
  }
  toast(`Saved to the ${lib === 'work' ? 'Work' : 'Create'} library, folder ${folder}. Set its name and revision in the Library tab.`); renderLibrary();
};
async function renderSumHistory(){
  const runs = (await runMeta()).filter(r => r.mode === 'sum').sort((a, b) => b.at - a.at);
  $('sumhist').innerHTML = runs.length ? runs.slice(0, 15).map(r => `<div class="item"><div>${esc(r.title.replace(/^Summary: /, ''))}<small>${new Date(r.at).toLocaleString()}${r.cost && !r.demo ? ' · ' + money(r.cost.total) : ''}</small></div><div class="btns" style="margin:0"><button class="sm" data-sumopen="${esc(r.id)}">Open</button><button class="sm" data-delrun="${esc(r.id)}">Delete</button></div></div>`).join('') : '<p class="hint">Nothing yet.</p>';
}
document.addEventListener('click', async e => {
  if (e.target.dataset.sumopen) { const r = (await dbAll('runs')).find(x => x.id === e.target.dataset.sumopen); if (r) { showSum(r, false); $('sumres').scrollIntoView({behavior: 'smooth', block: 'start'}); } }
  if (e.target.dataset.delrun && $('tab-sum') && !$('tab-sum').hidden) setTimeout(renderSumHistory, 100);
});

/* ---------- connection test ---------- */
$('test').onclick = async () => {
  if (opBusy()) return; saveSettings(); const out = $('testout'); out.innerHTML = 'Testing...';
  const res = [];
  const check = async (name, fn) => { try { await fn(); res.push(`<div class="ok">${name}: connected</div>`); } catch (e) { res.push(`<div class="bad">${name}: ${esc(e.network ? 'blocked by the browser or offline' : e.message)}</div>`); } out.innerHTML = res.join(''); };
  DEMO = false;
  if (S.k_anthropic) await check('Claude', () => claude('Reply with OK.', 'ping', {max: 5}));
  if (S.k_openai) await check('OpenAI', () => post('https://api.openai.com/v1/responses', {Authorization: 'Bearer ' + S.k_openai}, {model: S.m_gpt, input: 'Reply with OK.', max_output_tokens: 16}));
  if (S.k_gemini) await check('Gemini', () => post(GEM + encodeURIComponent(S.m_gem) + ':generateContent?key=' + encodeURIComponent(S.k_gemini), {}, {contents: [{role: 'user', parts: [{text: 'Reply with OK.'}]}], generationConfig: {maxOutputTokens: 16}}));
  if (S.k_perplexity) await check('Perplexity', async () => { try { await post('https://api.perplexity.ai/v1/agent', {Authorization: 'Bearer ' + S.k_perplexity}, {effort: 'fast', input: 'Reply with OK.', max_output_tokens: 16}); } catch (e) { if (e.network) e.message += ' - Claude web search will handle research instead'; throw e; } });
  const model = async (name, url, headers) => { try { const r = await fetch(url, {headers}); res.push(r.ok ? `<div class="ok">${name}: model found</div>` : `<div class="bad">${name}: model name not recognised (HTTP ${r.status}). Fix it in Settings, Models.</div>`); } catch (e) { res.push(`<div class="bad">${name}: could not check</div>`); } out.innerHTML = res.join(''); };
  const ah = {'x-api-key': S.k_anthropic, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'}, oh = {Authorization: 'Bearer ' + S.k_openai};
  if (S.k_anthropic) for (const k of ['m_director', 'm_worker', 'm_builder', 'm_best', 'm_fast', 'm_improve']) await model('Claude ' + S[k], 'https://api.anthropic.com/v1/models/' + encodeURIComponent(S[k]), ah);
  if (S.k_openai) for (const k of ['m_gpt', 'm_img', 'm_edit']) await model('OpenAI ' + S[k], 'https://api.openai.com/v1/models/' + encodeURIComponent(S[k]), oh);
  if (S.k_gemini) for (const k of ['m_gem', 'm_gem_review', 'm_gimg', 'm_tts']) await model('Gemini ' + S[k], GEM + encodeURIComponent(S[k]) + '?key=' + encodeURIComponent(S.k_gemini), {});
  if (S.k_openai) res.push('<div class="hint">If images fail later with "organization must be verified", complete Verify Organization in your OpenAI settings.</div>');
  out.innerHTML = res.join('');
  if (!res.length) out.textContent = 'Add at least one key first.';
};

/* ---------- full system check: one tiny real job per feature ---------- */
$('syscheck').onclick = async () => {
  saveSettings(); const out = $('testout'), btn = $('syscheck');
  if (!S.k_anthropic && !S.k_openai && !S.k_gemini && !S.k_perplexity) { out.textContent = 'Add at least one key first.'; return; }
  if (opBusy()) return; btn.disabled = true; DEMO = false; resetCost(); CUR_RULES = '';
  const rows = [], report = [`Echelon v${APP.version} system check, ${new Date().toLocaleString()}`];
  const draw = () => { out.innerHTML = `<div class="syscheck">${rows.map(r => `<div class="${r.st}"><b>${r.st === 'ok' ? '✓' : r.st === 'bad' ? '✗' : r.st === 'skip' ? '–' : '…'} ${esc(r.name)}</b>${r.ms ? ` <small>${(r.ms / 1000).toFixed(1)} s</small>` : ''}<br><span>${r.html || esc(r.msg || '')}</span></div>`).join('')}</div>`; };
  const test = async (name, need, fn) => {
    const row = {name, st: 'run', msg: 'running...'}; rows.push(row); draw();
    if (!need) { row.st = 'skip'; row.msg = 'skipped: no key for this service'; draw(); report.push(`- ${name}: skipped`); return; }
    const t0 = performance.now();
    try { const r = await fn(); row.st = 'ok'; row.msg = typeof r === 'string' ? r : r?.msg || 'works'; if (r?.html) row.html = r.html; }
    catch (e) { row.st = 'bad'; row.msg = e.network ? 'blocked by the browser or network: ' + e.message : e.message; }
    row.ms = performance.now() - t0; draw(); report.push(`- ${name}: ${row.st === 'ok' ? 'OK' : 'FAILED'} - ${row.msg}`);
  };
  const A = !!S.k_anthropic, O = !!S.k_openai, G = !!S.k_gemini, P = !!S.k_perplexity;
  const filler = 'Reference text for a caching test. '.repeat(500);
  await test('Claude writing (teams model)', A, async () => (await claude('Reply with exactly: OK', 'ping', {max: 10})).trim().slice(0, 40) || 'empty reply');
  await test('Claude prompt caching', A, async () => {
    const one = async () => { await claude('Reply with exactly: OK', 'ping', {max: 5, cache: filler}); };
    await one(); const before = RUNCOST.anthropic; await one(); const d = RUNCOST.anthropic - before;
    return d < tokCost(S.m_worker, 4000, 5) * 0.5 ? 'cache is being used (repeat calls are cheaper)' : 'works, but no cache saving was seen (fine, just costs a little more)';
  });
  await test('Claude Director model', A, async () => { await claude('Reply with exactly: OK', 'ping', {model: S.m_director, max: 5}); return S.m_director + ' answered'; });
  await test('Claude quick-jobs model', A, async () => { await claude('Reply with exactly: OK', 'ping', {model: S.m_fast, max: 5}); return S.m_fast + ' answered'; });
  await test('Claude web search', A, async () => { const t = await claude('Answer in one short line with the source.', 'Who is the current Minister of Transport of Canada?', {web: true, max: 300}); return t.split('\n')[0].slice(0, 160); });
  await test('Web source lookup (CARs)', A, async () => {
    LASTFETCH = '';
    const ex = await webLookup({source: 'CARs', url: 'https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/'}, 'definition of "aerodrome" in the interpretation section', 2);
    if (!ex.length) throw new Error(`no sections came back after two tries (${LASTFETCH || 'search'}). Claude said: ${LASTRAW.replace(/\s+/g, ' ').slice(0, 200)}`);
    return {html: `found ${esc(ex[0].sec)}: “${esc(ex[0].text.slice(0, 120))}…” <small>(${esc(LASTFETCH || 'search')})</small>`};
  });
  await test('OpenAI text and image critic', O, async () => (await gptText('Reply with exactly: OK', 'ping')).trim().slice(0, 40));
  await test('OpenAI image', O, async () => { const im = await gptImages('A simple flat icon of a blue jet aircraft on a white background', 1, []); if (!im.length) throw new Error('no image returned'); return {html: `<img src="${im[0]}" alt="" style="width:120px;border-radius:8px;margin-top:4px">`}; });
  await test('Gemini second opinion (' + S.m_gem_review + ')', G, async () => (await gemini('Reply with exactly: OK', 'ping', {model: S.m_gem_review, max: 50})).trim().slice(0, 40));
  await test('Gemini reader (' + S.m_gem + ')', G, async () => (await gemini('Reply with exactly: OK', 'ping', {max: 50})).trim().slice(0, 40));
  await test('Gemini image', G, async () => { const im = await geminiImages('A simple flat icon of a blue jet aircraft on a white background, labelled "TEST"', 1, []); if (!im.length) throw new Error('no image returned'); return {html: `<img src="${im[0]}" alt="" style="width:120px;border-radius:8px;margin-top:4px">`}; });
  await test('Gemini narration', G, async () => { const w = await geminiSpeak('Echelon system check.', 'calm'); return {html: `<audio controls src="${w}" style="height:32px;margin-top:4px"></audio>`}; });
  await test('Research', P || A, async () => {
    pplxBlocked = false;
    const t = await research('Answer in one short line with a source.', 'What is the web address of the Canadian Aviation Regulations on the Justice Laws website?');
    if (P && pplxBlocked) throw new Error('Perplexity isn\'t working (see the log or message above), but research still works through Claude web search: ' + t.split('\n')[0].slice(0, 100));
    return `${P ? 'Perplexity (' + (S.pplx_effort || 'low') + ')' : 'Claude web search (no Perplexity key)'}: ${t.split('\n')[0].slice(0, 140)}`;
  });
  const ok = rows.filter(r => r.st === 'ok').length, bad = rows.filter(r => r.st === 'bad').length;
  report.push(`Result: ${ok} OK, ${bad} failed. Cost ${money(RUNCOST.total)}.`);
  out.insertAdjacentHTML('beforeend', `<p style="margin:10px 0 0"><b>${bad ? `${ok} working, ${bad} need attention` : 'Everything works ✓'}</b> · cost ${money(RUNCOST.total)}</p><div class="btns"><button id="sc_copy">Copy report</button></div>`);
  $('sc_copy').onclick = () => { navigator.clipboard?.writeText(report.join('\n')).then(() => toast('Report copied. Paste it to Claude to fix anything that failed.'), () => toast('Couldn\'t copy')); };
  btn.disabled = false;
};

/* ---------- demo images ---------- */
function demoImage(prompt, i){
  const c = document.createElement('canvas'); c.width = 768; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#eef3f8'; g.fillRect(0, 0, 768, 512);
  const hue = [205, 225, 190][i % 3];
  g.fillStyle = `hsl(${hue} 45% 30%)`; g.fillRect(90, 120, 220, 150);
  g.fillStyle = `hsl(${hue} 50% 55%)`; g.fillRect(460, 120, 220, 150);
  g.fillStyle = '#f0b45a'; g.beginPath(); g.arc(384, 195, 34, 0, 7); g.fill();
  g.strokeStyle = '#1f3a5f'; g.lineWidth = 8; g.beginPath(); g.moveTo(310, 195); g.lineTo(350, 195); g.moveTo(418, 195); g.lineTo(460, 195); g.moveTo(200, 270); g.lineTo(200, 390); g.lineTo(570, 390); g.lineTo(570, 270); g.stroke();
  g.fillStyle = '#5b6b7d'; g.font = '20px sans-serif'; g.fillText('Demo image, draft ' + (i + 1), 24, 490);
  return c.toDataURL('image/png');
}

