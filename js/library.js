/* Echelon: Library: reading PDFs and text into passages, search, revision tracker, web sources and the outside check.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- library: ingest, index, search ---------- */
const STOP = new Set('the a an and or of to in on for is are be with by as at it this that from if not no into than then when which while will shall should must may can'.split(' '));
const toks = t => (t.toLowerCase().match(/[a-z0-9]+(?:[.\-/][a-z0-9]+)*/g) || []).filter(w => w.length > 1 && !STOP.has(w));
function chunk(text){
  const out = []; let buf = '';
  for (const p of text.split(/\n\s*\n|(?<=\.)\s{2,}/).map(s => s.trim()).filter(Boolean)) {
    if (buf && buf.length + p.length > 1400) { out.push(buf); buf = ''; }
    buf = (buf + '\n\n' + p).trim();
    while (buf.length > 2100) { out.push(buf.slice(0, 1400)); buf = buf.slice(1400); }
  }
  if (buf) out.push(buf); return out;
}
async function readPages(file, onNeed){
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const pdfjs = await import(PDFJS); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const doc = await pdfjs.getDocument({data: new Uint8Array(await file.arrayBuffer())}).promise;
    const pages = [], need = [], IMG = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject, pdfjs.OPS.paintImageXObjectRepeat].filter(Boolean));
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), c = await pg.getTextContent();
      const txt = c.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('');
      pages.push(txt);
      if (onNeed) { let img = false; try { const ops = await pg.getOperatorList(); img = ops.fnArray.some(f => IMG.has(f)); } catch (e) {}
        if (txt.trim().length < 80) need.push({i, why: 'scan'}); else if (img) need.push({i, why: 'diagram'}); }
      try { pg.cleanup(); } catch (e) {}
    }
    if (onNeed && need.length) {
      const go = await onNeed(need, doc.numPages);
      if (go) {
        // Phones and tablets with little memory render smaller pages, two at a time, and free each canvas straight away.
        const lowMem = (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad/i.test(navigator.userAgent), maxW = lowMem ? 1200 : 1500, nWork = lowMem ? 2 : 3;
        const render = async i => { const pg = await doc.getPage(i), v0 = pg.getViewport({scale: 1}), v = pg.getViewport({scale: Math.min(lowMem ? 1.6 : 2.2, maxW / v0.width)});
          const cv = document.createElement('canvas'); cv.width = v.width; cv.height = v.height;
          try { await pg.render({canvasContext: cv.getContext('2d'), viewport: v}).promise; return cv.toDataURL('image/jpeg', 0.8); }
          finally { cv.width = cv.height = 0; try { pg.cleanup(); } catch (e) {} } };
        let done = 0; const q = [...need];
        const worker = async () => { while (q.length) { const n = q.shift();
          try { const extra = await aiReadPage(await render(n.i), n.why, pages[n.i - 1]); pages[n.i - 1] += `\n\n[AI reading of page ${n.i}${n.why === 'scan' ? ', scanned page' : ', figures and tables'}]\n` + extra; }
          catch (e) { log('Library', '', `page ${n.i} could not be read: ${esc(e.message)}`, 'err'); }
          done++; $(READ_TARGET).hidden = false; $(READ_TARGET).innerHTML = `<p style="margin:0">Reading ${esc(file.name)} with ${AIREADER()}: ${done} of ${need.length} pages...</p>`; } };
        await Promise.all(Array.from({length: nWork}, worker));
        $(READ_TARGET).hidden = true;
        try { doc.destroy(); } catch (e) {}
        return {pages, ai: {pages: done, by: AIREADER()}};
      }
    }
    try { doc.destroy(); } catch (e) {}
    return {pages};
  }
  return {pages: (await file.text()).split(/\f/)};
}
let READ_TARGET = 'aiconfirm';
const AIREADER = () => (DEMO ? hasGem() : S.k_gemini) ? 'Gemini' : 'Claude';
const READ_PROMPT = why => why === 'scan'
  ? 'This is a scanned page from an aviation manual. Transcribe ALL text exactly as written, keeping headings, numbered steps, tables (as Markdown tables), notes, cautions and warnings. Then, under "FIGURES:", describe any diagram in detail: components, connections, flow direction, labels and values. Do not add anything that is not on the page.'
  : 'This page from an aviation manual contains figures, diagrams or tables. The page text is already extracted, so do NOT repeat it. Under "FIGURES:", describe each diagram, schematic, panel layout and table in precise detail: every component and label, how they connect, flow direction, switch positions, colours that carry meaning, and all values. Reproduce tables as Markdown. Only describe what is visible.';
async function aiReadPage(img, why, text){
  const p = READ_PROMPT(why) + (why === 'scan' ? '' : `\n\nEXTRACTED PAGE TEXT (for context only):\n${text.slice(0, 3000)}`);
  const mock = why === 'scan' ? '[demo transcription of a scanned page]' : 'FIGURES:\n- [demo description of the diagram on this page]';
  return AIREADER() === 'Gemini' ? gemini('You read aviation manual pages precisely.', p, {images: [img], max: 4000, mock}) : claude('You read aviation manual pages precisely.', p, {images: [img], max: 4000, mock});
}
function confirmAI(name, need, total, target = 'aiconfirm'){
  return new Promise(res => {
    const sc = need.filter(n => n.why === 'scan').length, dg = need.length - sc, per = AIREADER() === 'Gemini' ? tokCost(S.m_gem, 2200, 900) : tokCost(S.m_worker, 2200, 900);
    const c = $(target); c.hidden = false;
    c.innerHTML = `<h3>${esc(name)}</h3><p class="hint">${total} pages: ${sc} look scanned and ${dg} have diagrams or tables. Reading them with ${AIREADER()} costs about ${money(per * need.length)}${DEMO ? ' (demo: free)' : ''}.</p><div class="btns"><button class="go" id="ai_all" style="margin-top:0;width:auto;flex:1">Read all ${need.length}</button>${sc && dg ? `<button id="ai_scan">Scanned pages only (${sc})</button>` : ''}<button id="ai_no">Skip, text only</button></div>`;
    $('ai_all').onclick = () => res('all'); if ($('ai_scan')) $('ai_scan').onclick = () => res('scan'); $('ai_no').onclick = () => { c.hidden = true; res(false); };
    for (const id of ['ai_all', 'ai_scan']) { const b = $(id); if (b) b.addEventListener('click', () => { if (target !== 'aiconfirm') c.hidden = true; }); }
  });
}

/* ---------- revision tracker ---------- */
const pageTexts = d => { const m = new Map(); for (const p of d.passages) m.set(p.page, (m.get(p.page) || '') + '\n' + p.text); return m; };
const tset = t => new Set(toks(t));
const jac = (a, b) => { if (!a.size && !b.size) return 1; let k = 0; for (const x of a) if (b.has(x)) k++; return k / (a.size + b.size - k || 1); };
function diffDocs(oldD, newD){
  const O = [...pageTexts(oldD)].map(([p, t]) => ({p, s: tset(t)})), N = [...pageTexts(newD)].map(([p, t]) => ({p, s: tset(t)}));
  const matched = new Set(), changed = [], added = [], pairs = {};
  N.forEach((n, idx) => {
    let best = -1, bp = null; const lo = Math.max(0, idx - 25), hi = Math.min(O.length, idx + 26);
    for (let j = lo; j < hi; j++) { const v = jac(n.s, O[j].s); if (v > best) { best = v; bp = O[j].p; } }
    if (best >= 0.995) matched.add(bp); else if (best >= 0.35) { matched.add(bp); changed.push(n.p); pairs[n.p] = bp; } else added.push(n.p);
  });
  const removed = O.filter(o => !matched.has(o.p)).map(o => o.p);
  return {from: oldD.rev || '(no rev)', to: newD.rev || '(no rev)', changed, added, removed, pairs, total: N.length, at: Date.now(), seen: false};
}
async function detectRevision(newD){
  if (!newD || !newD.source) return;
  const all = await dbAll('docs');
  const olds = all.filter(d => d.id !== newD.id && libOf(d) === libOf(newD) && !d.superseded && d.source.trim().toLowerCase() === newD.source.trim().toLowerCase() && (d.rev || '') !== (newD.rev || ''));
  if (!olds.length) return;
  const old = olds.sort((a, b) => (a.added || 0) - (b.added || 0)).pop();
  old.superseded = true; old.supersededBy = newD.id; await dbPut('docs', old);
  newD.replaces = old.id; newD.revReport = diffDocs(old, newD); await dbPut('docs', newD);
  const r = newD.revReport; toast(`${newD.source} Rev ${r.to} replaces Rev ${r.from}: ${r.changed.length} changed, ${r.added.length} new, ${r.removed.length} removed page(s)`);
}
const citedRev = (run, d) => (run.sources || []).some(c => c.startsWith(d.source + (d.rev ? ' Rev ' + d.rev + ',' : ',')));
async function showRevReport(id){
  const all = await dbAll('docs'), d = all.find(x => x.id === id), old = all.find(x => x.id === d?.replaces); if (!d?.revReport) return;
  const r = d.revReport, runs = old ? (await dbAll('runs')).filter(x => citedRev(x, old)) : [];
  if (!r.seen) { r.seen = true; await dbPut('docs', d); }
  const pg = a => a.length ? a.slice(0, 60).join(', ') + (a.length > 60 ? ` and ${a.length - 60} more` : '') : 'none';
  const c = $('revpanel'); c.hidden = false;
  c.innerHTML = `<h3>${esc(d.source)}: Rev ${esc(r.from)} → Rev ${esc(r.to)}</h3>
    <p class="hint">Changed pages: ${pg(r.changed)}<br>New pages: ${pg(r.added)}<br>Removed pages (old numbering): ${pg(r.removed)}<br>${r.total - r.changed.length - r.added.length} pages unchanged</p>
    <h3 style="margin-top:10px">Outputs built from Rev ${esc(r.from)}</h3>
    ${runs.length ? '<div class="list">' + runs.map(x => `<div class="item"><div>${esc(x.title)}<small>${esc(x.project || '')} · ${new Date(x.at).toLocaleDateString()}</small></div><button class="sm" data-open="${esc(x.id)}">Open</button></div>`).join('') + '</div><p class="hint">These may now be out of date. Rebuild or update them.</p>' : '<p class="hint">No saved outputs cite the old revision.</p>'}
    <div class="btns"><button class="go" id="rv_brief" style="margin-top:0;width:auto;flex:1">Draft "What's new in Rev ${esc(r.to)}" briefing</button><button id="rv_close">Close</button></div>`;
  $('rv_close').onclick = () => { c.hidden = true; };
  $('rv_brief').onclick = () => whatsNew(d, old);
  c.scrollIntoView({behavior: 'smooth', block: 'nearest'});
}
async function whatsNew(d, old){
  if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { toast('Add your Claude key in Settings'); return; }
  const r = d.revReport, NP = pageTexts(d), OP = old ? pageTexts(old) : new Map();
  let body = ''; for (const p of r.changed) { const chunk = `\n\n=== NEW page ${p} ===\n${(NP.get(p) || '').slice(0, 2500)}\n--- OLD page ${r.pairs[p]} ---\n${(OP.get(r.pairs[p]) || '').slice(0, 2500)}`; if (body.length + chunk.length > 90000) break; body += chunk; }
  for (const p of r.added.slice(0, 15)) body += `\n\n=== NEW page ${p} (added) ===\n${(NP.get(p) || '').slice(0, 2500)}`;
  $('rv_brief').disabled = true; $('rv_brief').textContent = 'Claude is comparing the revisions...'; resetCost(); CUR_RULES = rulesFor('work');
  try {
    const md = await claude('You write revision briefings for airline pilots and instructors, comparing two revisions of an approved manual. Report only real content changes, ignore page renumbering and formatting. Quote changed procedures, limitations and numbers exactly, citing [' + d.source + ' Rev ' + r.to + ', p.N]. Markdown sections: ## Summary; ## Changes (table: | Page | What changed | Old | New | Training impact |); ## Training materials to update; ## Check before teaching (with [VERIFY] where unsure).',
      `MANUAL: ${d.source}, Rev ${r.from} → Rev ${r.to}. Removed pages (old numbering): ${r.removed.join(', ') || 'none'}.${body}`, {max: 8000, mock: `## Summary\nDemo briefing for ${d.source} Rev ${r.to}.\n\n## Changes\n| Page | What changed | Old | New | Training impact |\n|---|---|---|---|---|\n| ${r.changed[0] || 1} | Demo change | old text | new text | Update deck [VERIFY] |`});
    const title = `What's new in ${d.source} Rev ${r.to}`;
    const run = {id: uid(), at: Date.now(), mode: 'work', project: 'Revision updates', title, goal: title, otype: 'text', results: {}, files: [{label: 'briefing', name: fileName(title, 'md'), blob: new Blob([`# ${title}\n\n${md}`], {type: 'text/markdown'})}], md, cost: {...RUNCOST}, demo: DEMO, sources: [`${d.source} Rev ${r.to}`]};
    await dbPut('runs', run); $('revpanel').hidden = true;
    document.querySelector('nav button[data-tab=work]').click(); showResults(run); renderHistory(); $('results').scrollIntoView({behavior: 'smooth'});
    toast(`Briefing ready${DEMO ? '' : ' · ' + money(RUNCOST.total)}. Saved under Work projects, "Revision updates"`);
  } catch (e) { toast('Briefing failed: ' + e.message); $('rv_brief').disabled = false; }
}
/* ---------- web sources: big documents that stay on their website (e.g. CARs) ---------- */
const isWeb = d => d.kind === 'web';
const webHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
let LASTRAW = '', LASTHOW = '';
const WEBFILTER = () => ls.get('concordium.webfilter') !== '0';
async function webLookup(d, query, k = 10){
  const day = new Date().toLocaleDateString('en-CA');
  for (const attempt of [1, 2]) {
  const hint = attempt === 2 ? ` Your first attempt found nothing. Big documents on this site are split into many separate pages, so don't rely on the table of contents: first use web_search with distinctive words from the question to find the specific page that contains the section, then open that page and copy the section.` : '';
  const raw = await claude(`You look things up in one official online document for an airline training department. The document is "${d.source}" at ${d.url}. Use ONLY pages on ${webHost(d.url)} that belong to this document (start from ${d.url}); never use any other website. Open the relevant parts and copy their wording EXACTLY, including numbers and sub-paragraphs. Return ONLY JSON: {"excerpts": [{"section": "the document's own section or rule number, e.g. 602.14(2)", "title": "section heading", "url": "page URL", "text": "the exact wording of the WHOLE section or subsection, with all its paragraphs and sub-paragraphs; never stop mid-sentence or mid-list"}]}. Up to ${k} excerpts, most relevant first. If nothing relevant is found, return {"excerpts": []}. Never paraphrase inside "text" and never invent section numbers. Only copy text from pages you actually opened with web_fetch: a search-result snippet is NOT enough, so if all you can see is a snippet, open that page (PDFs included) and copy the full section.${hint}`,
    `FIND THE PARTS OF ${d.source} RELEVANT TO:\n${query.slice(0, 1500)}`, {web: true, domains: [webHost(d.url)], max: 16000, model: attempt === 1 ? S.m_fast : WRK(), fetchTokens: ECO() ? 40000 : 80000,
    mock: JSON.stringify({excerpts: [{section: '602.14(2)', title: 'Minimum altitudes and distances (demo)', url: d.url, text: `Demo excerpt from ${d.source}. Except when conducting a take-off, approach or landing, no person shall operate an aircraft below the demo minimum.`}, {section: '705.27', title: 'Demo section', url: d.url, text: 'Second demo excerpt with an exact number: 500 feet.'}]})});
  LASTRAW = raw; LASTHOW = attempt === 1 ? 'quick look' : 'deeper search';
  let out; try { out = jsonOf(raw); } catch (e) { out = {excerpts: []}; }
  const found = (out.excerpts || []).filter(x => x && x.text);
  // search previews are only a line or two; if that's all we got, look again properly
  const previewsOnly = found.length && found.every(x => String(x.text).trim().length < 350);
  if ((!found.length || previewsOnly) && attempt === 1 && !DEMO) { log('Library', '', `${found.length ? 'Only short previews' : 'Nothing'} found in ${esc(d.source)} on the first try; opening its pages for the full text...`); continue; }
  return found.slice(0, k).map((x, i) => ({page: i + 1, sec: String(x.section || x.title || 'section ' + (i + 1)).trim(), text: `${x.title ? x.title + '\n' : ''}${String(x.text).slice(0, 16000)}\n(Online: ${x.url || d.url}, retrieved ${day})`, url: x.url || d.url}));
  }
  return [];
}
async function withWebSources(docs, query, demo){
  const web = docs.filter(isWeb); if (!web.length) return docs;
  const outDocs = docs.filter(d => !isWeb(d));
  for (const d of web) {
    log('Library', '', `Looking up ${esc(d.source)} online (${esc(webHost(d.url))} only)...`);
    try { const passages = await webLookup(d, query); if (passages.length) outDocs.push({...d, passages}); log('Library', '', `${passages.length} section(s) found in ${esc(d.source)}`, passages.length ? 'ok' : 'err'); }
    catch (e) { log('Library', '', `${esc(d.source)} lookup failed: ${esc(e.message)}`, 'err'); }
  }
  return outDocs;
}
$('webadd').onclick = async () => {
  let url = $('weburl').value.trim(); const name = $('webname').value.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (!webHost(url) || !/\./.test(webHost(url))) { toast('Paste the web address of the document'); return; }
  if (!name) { toast('Give it a short name, like CARs'); return; }
  await dbPut('docs', {id: uid(), kind: 'web', lib: LIBVIEW, folder: $('upfolder').value || 'General', name: url, url, source: name, rev: '', passages: [], added: Date.now()});
  $('weburl').value = ''; $('webname').value = ''; toast(`${name} added. Runs that use this folder will look it up online.`); renderLibrary();
};
async function webPanel(id){
  const d = (await dbAll('docs')).find(x => x.id === id); if (!d) return;
  const c = $('revpanel'); c.hidden = false;
  c.innerHTML = `<h3>\uD83D\uDD0E Search ${esc(d.source)}</h3><p class="hint">Claude looks only at <b>${esc(webHost(d.url))}</b>, quotes the exact sections and links each one.</p>
    <label class="f" for="w_q">Question</label><textarea id="w_q" rows="2" placeholder="e.g. What are the flight crew rest requirements?"></textarea>
    <label class="chk"><input type="checkbox" id="w_filter"${WEBFILTER() ? ' checked' : ''}> <span>Smart filtering: Claude keeps only the relevant parts of long pages (cheaper). Untick to compare.</span></label>
    <div class="btns"><button class="go" id="w_go" style="margin-top:0;width:auto;flex:1">Search</button><button id="w_close">Close</button></div><div id="w_out" class="md"></div>`;
  $('w_filter').onchange = () => ls.set('concordium.webfilter', $('w_filter').checked ? '1' : '0');
  $('w_close').onclick = () => { c.hidden = true; };
  $('w_go').onclick = async () => {
    const q = $('w_q').value.trim(); if (!q) { toast('Type a question'); return; }
    if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { toast('Add your Claude key in Settings'); return; }
    const b = $('w_go'); b.disabled = true; b.textContent = 'Searching ' + d.source + '...'; resetCost(); CUR_RULES = rulesFor('web');
    try {
      const ex = await webLookup(d, q, 8);
      if (!ex.length) { $('w_out').innerHTML = '<p class="hint">Nothing relevant found on that site. Try different words, or check the address.</p>'; return; }
      const ans = await claude('Answer the question using ONLY the excerpts given. Quote rules and numbers exactly and cite each point as [' + d.source + ', section]. If the excerpts don\'t fully answer it, say what is missing. Short Markdown answer.',
        `QUESTION: ${q}\n\nEXCERPTS:\n` + ex.map(x => `[${d.source}, ${x.sec}]\n${x.text}`).join('\n\n'), {max: 2500, mock: `Demo answer from ${d.source} [${d.source}, ${ex[0].sec}].`});
      const pdfTip = ex.some(x => /\.pdf(\?|#|$)/i.test(x.url || '')) ? '<p class="hint" style="margin-top:10px"><b>Tip:</b> this source is a large PDF. For complete, exact text every time (and free searches), download the PDF and add it to your Library as a document instead of a web source.</p>' : '';
      $('w_out').innerHTML = md(ans) + pdfTip + '<h3 style="margin-top:12px">Sections used</h3><ul>' + ex.map(x => `<li><a href="${esc(safeURL(x.url))}" target="_blank" rel="noopener">${esc(d.source)} ${esc(x.sec)}</a></li>`).join('') + `</ul><p class="hint">${DEMO ? 'Demo: free' : 'Method: ' + esc(LASTFETCH || 'search') + '. Cost: ' + money(RUNCOST.total)} · found by ${LASTHOW || 'quick look'} · retrieved ${new Date().toLocaleDateString()}</p>`;
    } catch (e) { toast('Search failed: ' + e.message); }
    finally { b.disabled = false; b.textContent = 'Search'; }
  };
  c.scrollIntoView({behavior: 'smooth', block: 'nearest'});
}

/* ---------- outside check: compare a library document with the web ---------- */
const OUTFOCUS = [['rev', 'Newer revisions of this document'], ['reg', 'Regulator notices: Transport Canada, FAA, EASA, airworthiness directives'], ['mfr', 'Manufacturer updates: Boeing bulletins, service letters, fleet team digests'], ['other', 'What other sources say: training, safety and industry articles']];
function outsideEstimate(){
  const W = WRK(), research = S.k_perplexity && !pplxBlocked ? pplxCost() : tokCost(W, 15000, 2000) + 5 * price().web_search;
  return tokCost(S.m_fast, 14000, 900) + research + tokCost(W, 30000, 3500);
}
async function outsidePanel(id){
  const d = (await dbAll('docs')).find(x => x.id === id); if (!d) return;
  const c = $('revpanel'); c.hidden = false;
  c.innerHTML = `<h3>\uD83C\uDF10 Outside check: ${esc(d.source)}${d.rev ? ' Rev ' + esc(d.rev) : ''}</h3>
    <p class="hint">Searches the web for anything newer than this document, or anything that disagrees with it. Claude first writes a short list of topics and identifiers. <b>Only that list goes to the web search, not the document text.</b> Everything found is labelled <span class="lock">UNVERIFIED</span>. It is never added to your library and never used in Work runs.</p>
    ${OUTFOCUS.map(([k, l], i) => `<label class="chk"><input type="checkbox" data-ofocus="${k}"${i < 3 ? ' checked' : ''}> ${l}</label>`).join('')}
    <label class="f" for="o_q">Anything specific? (optional)</label><input type="text" id="o_q" placeholder="e.g. Has the engine fire memory item changed?">
    <p class="hint" id="o_est">Estimated cost: ${money(outsideEstimate())}${$('demo').checked ? ' (demo: free)' : ''} · research by ${S.k_perplexity && !pplxBlocked ? 'Perplexity' : 'Claude web search'}</p>
    <div class="btns"><button class="go" id="o_go" style="margin-top:0;width:auto;flex:1">Run outside check</button><button id="o_close">Close</button></div>`;
  $('o_close').onclick = () => { c.hidden = true; };
  $('o_go').onclick = () => outsideCheck(d, [...c.querySelectorAll('[data-ofocus]')].filter(x => x.checked).map(x => OUTFOCUS.find(f => f[0] === x.dataset.ofocus)[1]), $('o_q').value.trim());
  c.scrollIntoView({behavior: 'smooth', block: 'nearest'});
}
const OUTWARN = '**UNVERIFIED: outside sources, not approved material. Verify through official channels before acting.**\n\n';
async function outsideCheck(d, focus, q){
  if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { toast('Add your Claude key in Settings'); return; }
  if (!focus.length && !q) { toast('Pick at least one thing to check'); return; }
  const btn = $('o_go'), say = t => { btn.textContent = t; };
  btn.disabled = true; resetCost(); CUR_RULES = rulesFor('web');
  const label = `${d.source}${d.rev ? ' Rev ' + d.rev : ''}`;
  const text = [...pageTexts(d)].map(([p, t]) => `[p.${p}] ${t}`).join('\n\n');
  try {
    say('Claude is listing the topics...');
    const brief = jsonOf(await claude('You prepare web-search briefs for an airline training department. Read the document and return ONLY JSON: {"title": "...", "revision": "...", "date": "date or effective date if shown, else empty", "aircraft": "...", "publisher": "...", "topics": ["8-15 short topic phrases"], "identifiers": ["document numbers, bulletin or AD numbers, procedure names mentioned"], "searches": ["6-10 precise web search queries"]}. Never copy sentences, procedures, limits or numbers from the document: topics and identifiers only, because this brief leaves the company.',
      `DOCUMENT: ${label}\n\n${text.slice(0, 40000)}`, {model: S.m_fast, max: 1500, mock: JSON.stringify({title: d.source, revision: d.rev || '', date: '', aircraft: 'Boeing 737 MAX', publisher: 'Demo', topics: ['hydraulic system', 'engine fire procedure'], identifiers: [], searches: ['737 MAX hydraulic system revision 2026', 'Transport Canada 737 MAX airworthiness directive hydraulic']})}));
    say('Searching outside sources...');
    const found = await research('You research outside sources for an airline training department checking whether its document is still current. Prefer official sources: Transport Canada, FAA, EASA, the manufacturer, and reputable industry and safety bodies. For each finding give: what it is, its date, the publisher, the URL, and which topic it relates to. Say clearly when you find nothing newer. Do not guess, and never invent document numbers or dates.',
      `DOCUMENT BEING CHECKED: ${brief.title || d.source}${brief.revision ? ', revision ' + brief.revision : ''}${brief.date ? ', dated ' + brief.date : ''}. Aircraft: ${brief.aircraft || 'unknown'}. Publisher: ${brief.publisher || 'unknown'}.\nTOPICS: ${(brief.topics || []).join('; ')}\nIDENTIFIERS: ${(brief.identifiers || []).join('; ') || 'none'}\nSUGGESTED SEARCHES: ${(brief.searches || []).join(' | ')}\n\nLOOK FOR:\n- ${focus.join('\n- ')}${q ? '\n- Specific question: ' + q : ''}\n\nToday is ${new Date().toISOString().slice(0, 10)}.`);
    say('Claude is comparing with your document...');
    const mdOut = await claude('You compare outside web findings with an approved airline document. The document is the approved source; the findings are UNVERIFIED. Tag every outside fact [UNVERIFIED: publisher, date]. Cite the document as [' + label + ', p.N] and quote its numbers exactly. Never present outside information as approved and never tell anyone to change a procedure: say what to verify and with whom. Markdown sections: ## Bottom line (2-3 sentences); ## Possibly newer or different (table: | Finding [UNVERIFIED] | Source and date | What your document says | Suggested action |), or "Nothing found." if none; ## Consistent with your document (bullets); ## Checked, nothing found (bullets); ## Sources (each with URL).',
      `DOCUMENT: ${label}\n${text.slice(0, 60000)}\n\n=====\nOUTSIDE FINDINGS:\n${found}`, {max: 6000, mock: `## Bottom line\nDemo outside check of ${label}. One possible newer item was found.\n\n## Possibly newer or different\n| Finding [UNVERIFIED] | Source and date | What your document says | Suggested action |\n|---|---|---|---|\n| Demo bulletin on the hydraulic system [UNVERIFIED: Example, 2026-10-01] | Example source, Oct 2026 | [${label}, p.1] | Ask Tech Pubs whether this affects the current revision |\n\n## Consistent with your document\n- Demo topic matches\n\n## Checked, nothing found\n- No newer revision found\n\n## Sources\n- Example source - https://example.com`});
    const title = `Outside check: ${label}`;
    const run = {id: uid(), at: Date.now(), mode: 'work', project: 'Outside checks', title, goal: title + (q ? ' · ' + q : ''), otype: 'text', results: {}, md: mdOut, outside: true, cost: {...RUNCOST}, demo: DEMO, sources: [label, 'UNVERIFIED web sources'],
      files: [{label: 'report (printable)', name: fileName(title, 'html'), blob: new Blob([printHtml(title, OUTWARN + mdOut)], {type: 'text/html'})}, {label: 'report (Markdown)', name: fileName(title, 'md'), blob: new Blob([`# ${title}\n\n${OUTWARN}${mdOut}`], {type: 'text/markdown'})}]};
    await dbPut('runs', run); d.outside = {at: run.at, run: run.id}; await dbPut('docs', d);
    $('revpanel').hidden = true; renderLibrary();
    document.querySelector('nav button[data-tab=work]').click(); showResults(run); renderHistory(); $('results').scrollIntoView({behavior: 'smooth'});
    toast(`Outside check ready${DEMO ? '' : ' · ' + money(RUNCOST.total)}. Saved under Work projects, "Outside checks"`);
  } catch (e) { toast('Outside check failed: ' + e.message); btn.disabled = false; say('Run outside check'); }
}
const libOf = d => d.lib || 'work', folderOf = d => d.folder || 'General';
let LIBVIEW = 'work';
let FOLDERS = JSON.parse(ls.get('concordium.folders') || '{"work":["General"],"create":["General"]}');
let PICK = JSON.parse(ls.get('concordium.pick') || '{"work":null,"create":null}');
const saveFolders = () => ls.set('concordium.folders', JSON.stringify(FOLDERS));
const savePick = () => ls.set('concordium.pick', JSON.stringify(PICK));
const pickedFolders = m => new Set(PICK[m] ?? FOLDERS[m]);
document.querySelectorAll('[data-libview]').forEach(b => b.onclick = () => { LIBVIEW = b.dataset.libview; document.querySelectorAll('[data-libview]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderLibrary(); });
$('addfolder').onclick = () => {
  const n = $('newfolder').value.trim().slice(0, 40); if (!n) return;
  if (FOLDERS[LIBVIEW].includes(n)) { toast('That folder already exists'); return; }
  FOLDERS[LIBVIEW].push(n); if (PICK[LIBVIEW]) PICK[LIBVIEW].push(n); saveFolders(); savePick(); $('newfolder').value = ''; renderLibrary(); $('upfolder').value = n;
};
$('docin').onchange = async e => {
  const lib = LIBVIEW, folder = $('upfolder').value || 'General';
  if (e.target.files.length && RUNNING) { toast('Wait for the current run to finish before adding documents'); e.target.value = ''; return; }
  for (const f of e.target.files) {
    toast('Reading ' + f.name + '...');
    try {
      DEMO = $('demo').checked;
      const onNeed = $('airead').checked && (DEMO || S.k_gemini || S.k_anthropic) ? async (need, total) => { const c = await confirmAI(f.name, need, total); if (c === 'scan') need.splice(0, need.length, ...need.filter(n => n.why === 'scan')); return !!c; } : null;
      const {pages, ai} = await readPages(f, onNeed);
      const m = (pages[0] || '').slice(0, 600).match(/SOURCE:\s*([^|\n]+?)\s*(?:\|\s*REV(?:ISION)?:\s*([^\n|]+?))?\s*(?:\n|$)/i);
      const passages = pages.flatMap((t, i) => chunk(t).map(text => ({page: i + 1, text})));
      const nd = {id: uid(), lib, folder, name: f.name, source: m ? m[1].trim() : f.name.replace(/\.[^.]+$/, ''), rev: m && m[2] ? m[2].trim() : '', passages, added: Date.now(), ai: ai || null};
      await dbPut('docs', nd); await detectRevision(nd);
      if (ai) toast(`${f.name}: ${ai.pages} page(s) read by ${ai.by}`);
    } catch (err) { toast('Could not read ' + f.name + ': ' + err.message); }
  }
  e.target.value = ''; renderLibrary();
};
$('refin').onchange = async e => {
  for (const f of e.target.files) await dbPut('refs', {id: uid(), lib: LIBVIEW, folder: $('upfolder').value || 'General', name: f.name, blob: f, type: f.type});
  e.target.value = ''; renderLibrary();
};
async function renderLibrary(){
  const allDocs = await dbAll('docs'), allRefs = await dbAll('refs');
  for (const m of ['work', 'create']) for (const x of [...allDocs, ...allRefs].filter(x => libOf(x) === m)) if (!FOLDERS[m].includes(folderOf(x))) FOLDERS[m].push(folderOf(x));
  saveFolders();
  const L = LIBVIEW, F = FOLDERS[L], lq = ($('libq')?.value || '').trim().toLowerCase(), hit = x => !lq || [x.name, x.source, x.rev, x.folder, x.url].join(' ').toLowerCase().includes(lq);
  const docs = allDocs.filter(d => libOf(d) === L && hit(d)), refs = allRefs.filter(r => libOf(r) === L && hit(r));
  $('libnote').innerHTML = L === 'work' ? '<span class="lock">Sealed:</span> only Work runs can read these. They are never used by Create, web research or the Create council.' : 'For creative and personal projects. Work runs never read these, and these never see your Work documents.';
  $('docstitle').textContent = L === 'work' ? 'Approved documents' : 'Documents';
  const cnt = f => docs.filter(d => folderOf(d) === f).length + refs.filter(r => folderOf(r) === f).length;
  $('folders').innerHTML = F.map(f => `<div class="item"><div><input type="text" value="${esc(f)}" data-folder="${esc(f)}" aria-label="Folder name" style="padding:8px"><small>${cnt(f)} item(s)</small></div>${f === 'General' ? '<span class="st">Default</span>' : `<button class="sm" data-delfolder="${esc(f)}">Delete</button>`}</div>`).join('');
  const up = $('upfolder').value; $('upfolder').innerHTML = F.map(f => `<option>${esc(f)}</option>`).join(''); if (F.includes(up)) $('upfolder').value = up;
  const fsel = (kind, x) => `<select data-${kind}="${esc(x.id)}" data-k="folder" aria-label="Folder" style="padding:6px;margin-top:6px;font-size:14px">${F.map(f => `<option${f === folderOf(x) ? ' selected' : ''}>${esc(f)}</option>`).join('')}</select>`;
  $('docs').innerHTML = docs.length ? F.filter(f => docs.some(d => folderOf(d) === f)).map(f => `<div class="ghead">${esc(f)}</div>` + docs.filter(d => folderOf(d) === f).map(d => `<div class="item"><div>
      <input type="text" value="${esc(d.source)}" data-doc="${esc(d.id)}" data-k="source" aria-label="Document name" style="padding:8px">
      <input type="text" value="${esc(d.rev)}" data-doc="${esc(d.id)}" data-k="rev" aria-label="Revision" placeholder="Revision" style="padding:8px;margin-top:6px">
      ${fsel('doc', d)}<small>${isWeb(d) ? `\uD83C\uDF10 Web source · <a href="${esc(safeURL(d.url))}" target="_blank" rel="noopener">${esc(webHost(d.url))}</a> · looked up live when a run needs it` : `${esc(d.name)} · ${d.passages.length} passages`}${d.ai ? ` · ${d.ai.pages} page(s) read by ${d.ai.by}` : ''}</small>
      ${d.superseded ? `<small class="lock">Superseded by a newer revision, not used in runs</small>` : ''}${d.revReport ? `<button class="sm" data-revrep="${esc(d.id)}" style="margin-top:6px">${d.revReport.seen ? '' : '\u26A0 '}Revision report: ${d.revReport.changed.length + d.revReport.added.length} page(s) changed</button>` : ''}
      ${isWeb(d) ? `<button class="sm" data-websearch="${esc(d.id)}" style="margin-top:6px">\uD83D\uDD0E Search it</button>` : `<button class="sm" data-outside="${esc(d.id)}" style="margin-top:6px">\uD83C\uDF10 Outside check${d.outside ? ` · last ${new Date(d.outside.at).toLocaleDateString()}` : ''}</button>`}</div>
      <button class="sm" data-deldoc="${esc(d.id)}">Remove</button></div>`).join('')).join('') : `<p class="hint">${lq ? 'Nothing matches that search.' : 'No documents yet.'}</p>`;
  freeURLs('refs');
  $('refs').innerHTML = refs.length ? F.filter(f => refs.some(r => folderOf(r) === f)).map(f => `<div class="ghead">${esc(f)}</div><div class="refs">` + refs.filter(r => folderOf(r) === f).map(r => `<figure><img alt="${esc(r.name)}" src="${objURL('refs', r.blob)}"><figcaption>${esc(r.name)}</figcaption>${fsel('ref', r)}<button data-delref="${esc(r.id)}" aria-label="Remove ${esc(r.name)}">×</button></figure>`).join('') + '</div>').join('') : '<p class="hint">No photos yet.</p>';
  renderPicker(allDocs, allRefs); renderBank();
}
function renderPicker(allDocs, allRefs){
  const m = MODE, F = FOLDERS[m], sel = pickedFolders(m), use = m === 'work' || $('approved').checked;
  $('pickwrap').hidden = !use;
  $('folderpick').innerHTML = F.map(f => { const n = allDocs.filter(d => libOf(d) === m && folderOf(d) === f).length, p = allRefs.filter(r => libOf(r) === m && folderOf(r) === f).length;
    return `<label class="chip"><input type="checkbox" data-pick="${esc(f)}"${sel.has(f) ? ' checked' : ''}> ${esc(f)} <span class="st">${n}${p ? ' · ' + p + ' photo' + (p > 1 ? 's' : '') : ''}</span></label>`; }).join('');
  const chosen = allDocs.filter(d => libOf(d) === m && sel.has(folderOf(d)) && !d.superseded);
  const unseen = allDocs.filter(d => libOf(d) === m && d.revReport && !d.revReport.seen);
  $('libstatus').innerHTML = (unseen.length ? `<span class="lock">\u26A0 ${unseen.map(d => `${esc(d.source)} Rev ${esc(d.revReport.to)}: ${d.revReport.changed.length + d.revReport.added.length} page(s) changed`).join('; ')}. See its revision report in the Library tab.</span><br>` : '') + (!use ? 'Not using a library.' : chosen.length ? `${m === 'work' ? '<span class="lock">Work library</span>' : 'Create library'}: ${chosen.length} document(s) from ${[...sel].filter(f => chosen.some(d => folderOf(d) === f)).length} folder(s)` : `No documents in the chosen ${m === 'work' ? 'Work' : 'Create'} folders yet. Add them in the Library tab.`);
}
$('approved').onchange = () => renderLibrary();
$('outside').onchange = () => { $('outhint').hidden = !$('outside').checked; $('modepill').textContent = MODE === 'work' ? ($('outside').checked ? 'Library + flagged outside' : 'Library only') : 'Open'; };
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.pick !== undefined) {
    const sel = pickedFolders(MODE); t.checked ? sel.add(t.dataset.pick) : sel.delete(t.dataset.pick);
    PICK[MODE] = FOLDERS[MODE].filter(f => sel.has(f)); savePick(); renderLibrary(); return;
  }
  if (t.dataset.folder !== undefined) {
    const old = t.dataset.folder, nu = t.value.trim().slice(0, 40), F = FOLDERS[LIBVIEW];
    if (!nu || nu === old) { t.value = old; return; }
    if (F.includes(nu)) { toast('That folder already exists'); t.value = old; return; }
    F[F.indexOf(old)] = nu; if (PICK[LIBVIEW]) PICK[LIBVIEW] = PICK[LIBVIEW].map(f => f === old ? nu : f);
    for (const store of ['docs', 'refs']) for (const x of (await dbAll(store)).filter(x => libOf(x) === LIBVIEW && folderOf(x) === old)) { x.folder = nu; await dbPut(store, x); }
    if (old === 'General') F.unshift('General');
    saveFolders(); savePick(); renderLibrary(); return;
  }
  const store = t.dataset.doc ? 'docs' : t.dataset.ref ? 'refs' : null; if (!store) return;
  const id = t.dataset.doc || t.dataset.ref, x = (await dbAll(store)).find(y => y.id === id);
  if (!x) { toast('That item was removed or changed on another device'); renderLibrary(); return; }
  x[t.dataset.k] = t.value.trim(); if (!x.lib) x.lib = LIBVIEW; await dbPut(store, x);
  if (store === 'docs' && ['source', 'rev'].includes(t.dataset.k) && !x.superseded) await detectRevision(x);
  renderLibrary();
});
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.dataset.deldoc) { await dbDel('docs', t.dataset.deldoc); renderLibrary(); }
  if (t.dataset.revrep) { await showRevReport(t.dataset.revrep); renderLibrary(); }
  if (t.dataset.outside) outsidePanel(t.dataset.outside);
  if (t.dataset.websearch) webPanel(t.dataset.websearch);
  if (t.dataset.delref) { await dbDel('refs', t.dataset.delref); renderLibrary(); }
  if (t.dataset.delfolder) {
    const f = t.dataset.delfolder;
    for (const store of ['docs', 'refs']) for (const x of (await dbAll(store)).filter(x => libOf(x) === LIBVIEW && folderOf(x) === f)) { x.folder = 'General'; await dbPut(store, x); }
    FOLDERS[LIBVIEW] = FOLDERS[LIBVIEW].filter(x => x !== f); if (PICK[LIBVIEW]) PICK[LIBVIEW] = PICK[LIBVIEW].filter(x => x !== f);
    saveFolders(); savePick(); toast(`Folder deleted. Its items moved to General.`); renderLibrary();
  }
});

class Library {
  constructor(docs){
    this.docs = docs; this.p = docs.flatMap(d => d.passages.map(p => ({...p, source: d.source, rev: d.rev})));
    this.tf = this.p.map(p => { const m = new Map(); toks(p.text).forEach(w => m.set(w, (m.get(w) || 0) + 1)); return m; });
    this.len = this.tf.map(m => [...m.values()].reduce((a, b) => a + b, 0)); this.avg = this.len.reduce((a, b) => a + b, 0) / (this.len.length || 1);
    const df = new Map(); this.tf.forEach(m => m.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
    this.idf = new Map([...df].map(([w, d]) => [w, Math.log(1 + (this.p.length - d + 0.5) / (d + 0.5))]));
  }
  get size(){ return this.p.length; }
  cite(p){ return p.sec ? `${p.source}, ${p.sec}` : `${p.source}${p.rev ? ' Rev ' + p.rev : ''}, p.${p.page}`; }
  search(q, k = 6){
    const qs = toks(q);
    return this.tf.map((m, i) => { let s = 0; for (const w of qs) { const f = m.get(w); if (f) s += this.idf.get(w) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * this.len[i] / this.avg)); } return [s, i]; })
      .filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, k).map(x => this.p[x[1]]);
  }
  summary(){ return this.docs.map(d => `- [${folderOf(d)}] ${d.source}${d.rev ? ' (Rev ' + d.rev + ')' : ''}: ${d.passages.length} passages`).join('\n'); }
}

