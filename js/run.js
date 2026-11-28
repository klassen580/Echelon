/* Echelon: Runs: results, downloads and history, the main run, resume, Google Drive sync, and backup and restore.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- results, downloads, history ---------- */
function fileName(title, ext){ return (title || 'echelon').replace(/[^\w\- ]+/g, '').trim().slice(0, 60).replace(/\s+/g, '_') + '.' + ext; }
function downloadButtons(files){
  $('dl').innerHTML = ''; freeURLs('dl');
  for (const f of files) {
    const a = document.createElement('a'); a.href = objURL('dl', f.blob); a.download = f.name; a.textContent = 'Download ' + f.label;
    a.style.cssText = 'display:inline-flex;align-items:center;min-height:48px;padding:0 16px;border-radius:10px;background:linear-gradient(100deg,#ffe6a8 0%,#f5b94e 50%,#e8892a 100%);color:#0b1633;font-weight:600;text-decoration:none;font-weight:500';
    $('dl').appendChild(a);
    if (navigator.canShare && navigator.canShare({files: [new File([f.blob], f.name, {type: f.blob.type})]})) {
      const b = document.createElement('button'); b.textContent = 'Share ' + f.label;
      b.onclick = () => navigator.share({files: [new File([f.blob], f.name, {type: f.blob.type})], title: f.name}).catch(() => {});
      $('dl').appendChild(b);
    }
  }
}
async function renderHistory(){
  const all = (await runMeta()).sort((a, b) => b.at - a.at), q = ($('histq')?.value || '').trim().toLowerCase();
  const runs = all.filter(r => (r.mode || 'create') === MODE && (!q || (r.title + ' ' + r.project + ' ' + (OUTPUTS.work.concat(OUTPUTS.create).find(o => o[0] === r.otype) || [, r.otype])[1]).toLowerCase().includes(q)));
  const projects = [...new Set(all.filter(r => r.mode === 'work' && r.project).map(r => r.project))];
  $('projlist').innerHTML = projects.map(p => `<option value="${esc(p)}">`).join('');
  const row = r => `<div class="item"><div>${esc(r.title)}<small>${(OUTPUTS.work.concat(OUTPUTS.create).find(o => o[0] === r.otype) || [, esc(r.otype)])[1]}${r.outside ? ' · <span class="lock">outside info flagged</span>' : ''}${r.cost && !r.demo ? ' · ' + money(r.cost.total) : ''} · ${new Date(r.at).toLocaleString()}${r.size > 5e5 ? ' · ' + mbText(r.size) : ''}</small></div><div class="btns" style="margin:0"><button class="sm" data-open="${esc(r.id)}">Open</button><button class="sm" data-delrun="${esc(r.id)}">Delete</button></div></div>`;
  if (!runs.length) { $('history').innerHTML = q ? '<p class="hint">Nothing matches that search.</p>' : '<p class="hint">Nothing yet.</p>'; return; }
  if (MODE === 'work') { const groups = {}; runs.forEach(r => (groups[r.project || 'No project'] ||= []).push(r));
    $('history').innerHTML = Object.entries(groups).map(([p, rs]) => `<div class="ghead">${esc(p)} · ${rs.length}</div>` + rs.map(row).join('')).join(''); }
  else $('history').innerHTML = runs.map(row).join('');
}
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.dataset.delrun) { await dbDel('runs', t.dataset.delrun); renderHistory(); if (t.dataset.storeref) storageCheck(true); }
  if (t.dataset.open) { const r = (await dbAll('runs')).find(x => x.id === t.dataset.open); if (!r) { toast('That project was deleted or changed on another device'); renderHistory(); return; } showResults(r); $('results').scrollIntoView({behavior:'smooth'}); }
});
let CURRENT = null;
function showResults(run){
  CURRENT = run; $('results').hidden = false;
  downloadButtons(run.files);
  const imgSteps = Object.entries(run.results).filter(([, r]) => r.images.length);
  $('gallerywrap').hidden = !imgSteps.length || run.otype !== 'pptx';
  $('appwrap').hidden = !['app','improve','restyle','rebuild','quiz','cards','drill'].includes(run.otype) || (run.otype === 'improve' && !run.app);
  $('regbox').hidden = !['pptx', 'text', 'lesson', 'scenario', 'course', 'objectives', 'grading', 'debrief', 'drill', 'quiz', 'cards'].includes(run.otype); $('regout').innerHTML = '';
  $('regbtn').onclick = () => regCheck(run);
  $('copyclaude').hidden = !run.copyText; $('copyclaude').onclick = () => navigator.clipboard?.writeText(run.copyText).then(() => toast('Copied. Paste it into Claude and attach your app file.'), () => toast('Couldn\'t copy: open the fix list file instead')); $('revisebox').hidden = !['app','improve','restyle','rebuild'].includes(run.otype) || !run.app;
  if (run.app) showApp(run);
  else if (run.preview) { $('preview').srcdoc = withShim(run.preview); $('appver').textContent = 'Preview'; setFull(run.preview); }
  $('costnote').textContent = run.cost ? `${run.demo ? 'Demo estimate' : 'Cost of this run'}: ${money(run.cost.total)} (Claude ${money(run.cost.anthropic || 0)} · OpenAI ${money(run.cost.openai || 0)} · Perplexity ${money(run.cost.perplexity || 0)} · Gemini ${money(run.cost.gemini || 0)})` : '';
  $('flagnote').hidden = !run.outside;
  $('flagnote').textContent = run.outside ? `\u26A0 Outside information was allowed. ${run.flags ? run.flags + ' item(s) are' : 'Anything not from your library is'} flagged UNVERIFIED${run.otype === 'pptx' ? ' (amber bullets, plus an "Unverified content" slide)' : ''}. Check them against approved sources before use.` : '';
  $('mdview').hidden = !run.md; $('mdview').innerHTML = run.md ? md(run.md) : '';
  $('gallery').innerHTML = imgSteps.map(([id, r]) => `<div class="shot"><img id="big-${esc(id)}" alt="Image ${esc(id)}" src="${esc(r.images[r.pick ?? 0])}"><p>${esc(id)}: ${esc(r.text.split('Shows: ')[1]?.split('. Critic')[0] || '')}</p><div class="drafts">${r.images.map((u, i) => `<img src="${esc(u)}" alt="Draft ${i + 1}" data-pickstep="${esc(id)}" data-pick="${i}" class="${i === (r.pick ?? 0) ? 'on' : ''}">`).join('')}</div><div class="tools"><button data-revise="${esc(id)}">Revise</button><button data-label="${esc(id)}">Labels</button><button data-bank="${esc(id)}">Save to bank</button></div></div>`).join('');
  renderSlides(run);
}
document.addEventListener('click', e => {
  const t = e.target; if (!t.dataset.pickstep || !CURRENT) return;
  const r = CURRENT.results[t.dataset.pickstep]; r.pick = +t.dataset.pick;
  $('big-' + t.dataset.pickstep).src = r.images[r.pick];
  t.parentElement.querySelectorAll('img').forEach(x => x.classList.toggle('on', x === t));
});
$('rebuild').onclick = async () => {
  if (!CURRENT || !CURRENT.spec) return;
  $('rebuild').disabled = true;
  await rebuildCurrent('Deck rebuilt with your picks');
  $('rebuild').disabled = false;
};

/* ---------- the run ---------- */
let wake = null;
{ let tq; $('histq').oninput = () => { clearTimeout(tq); tq = setTimeout(renderHistory, 150); }; let tl; $('libq').oninput = () => { clearTimeout(tl); tl = setTimeout(renderLibrary, 200); }; }
$('runbtn').onclick = () => startRun(null);
$('stopbtn').onclick = stopRun;
async function startRun(R, child = false){
  if (!child && $('runbtn').disabled) return;
  if (!child && RUNNING) { toast('Wait for the current summary to finish first'); return; }
  const F = R || {goal: $('goal').value.trim(), mode: MODE, otype: $('otype').value, n: Math.min(60, Math.max(3, +$('nslides').value || 10)),
    project: MODE === 'work' ? ($('project').value.trim() || 'No project') : '', outside: MODE === 'work' && $('outside').checked,
    useLib: !DECKIN($('otype').value) && (MODE === 'work' || $('approved').checked), folders: [...pickedFolders(MODE)], gates: $('gates').checked, demo: $('demo').checked, narrate: !$('narrrow').hidden && $('narrate').checked, sugOnly: $('otype').value === 'improve' && $('sugonly').checked, space: ($('wsel').value && $('wsel').value !== '__new') ? $('wsel').value : '', bg: (!$('bgrow').hidden && $('themebg').files[0]) || null};
  const {goal, mode, otype, n, project, gates} = F;
  if (!R) {
    if (otype === 'rebuild' && !$('rburl').value.trim()) { toast('Paste the address of the website to rebuild'); return; }
    if (!goal && !(mode === 'create' && (otype === 'improve' || otype === 'restyle' || otype === 'rebuild')) && !DECKIN(otype)) { toast('Type a task or question first'); return; }
    if (DECKIN(otype) && !$('updeck').files[0]) { toast('Choose your PowerPoint file first'); return; }
    if (otype === 'tomaster' && !MASTER) { toast('Add your master deck first: Settings → Master deck'); return; }
    if (mode === 'create' && (otype === 'improve' || otype === 'restyle') && !$('upfile').files[0] && !$('upurl').value.trim()) { toast('Choose your app\'s .html file or paste its web address first'); return; }
  }
  DEMO = F.demo;
  if (!DEMO && !S.k_anthropic && otype !== 'tomaster') { toast('Add your Claude key in Settings (keys are saved per browser, so a new phone or browser needs them again), or turn on Demo mode'); return; }
  if (!DEMO && !S.k_openai && !S.k_gemini && (otype === 'pptx' || otype === 'course')) toast('No OpenAI or Gemini key, so this run can\'t make images. Text parts will still be built.');
  $('dirst').textContent = 'Starting'; $('results').hidden = true;
  OUTSIDE = !!F.outside;
  const useLib = F.useLib, only = mode === 'work' ? !OUTSIDE : (useLib && otype !== 'app'), sel = new Set(F.folders);
  const docs = useLib ? (await dbAll('docs')).filter(d => libOf(d) === mode && sel.has(folderOf(d)) && !d.superseded) : [];
  REFS = useLib ? (await dbAll('refs')).filter(r => libOf(r) === mode && sel.has(folderOf(r))) : []; USED = new Set();
  let docsReady = docs, webCost = null; const webUsed = docs.some(isWeb);
  if (webUsed) { if (!child) RUNCTL = new AbortController(); resetCost(R?.cost); $('runbtn').disabled = true; $('results').hidden = true; $('board').hidden = false; if (!child) { $('log').innerHTML = ''; $('steps').innerHTML = ''; } try { docsReady = await withWebSources(docs, [goal, F.focus].filter(Boolean).join('\n') || 'overview', DEMO); } finally { $('runbtn').disabled = false; } webCost = {...RUNCOST}; }
  LIB = docsReady.length ? new Library(docsReady) : null;
  F.localOnly = docs.some(d => folderOf(d) === LOCAL_ONLY) || REFS.some(r => folderOf(r) === LOCAL_ONLY);
  if (mode === 'work' && !LIB && !DECKIN(otype)) { if (child) throw new Error('no Work documents in the chosen folders'); toast('Work builds only from your Work library. Tick folders that contain documents, or add some in the Library tab.'); return; }
  if (useLib && !LIB) { if (child) throw new Error('no documents in the chosen folders'); toast('No documents in the chosen Create folders. Add some or untick "Use my library".'); return; }
  CUR_RULES = rulesFor(mode); await loadBank(mode);
  const WS = F.space ? SPACES.find(x => x.id === F.space) || null : null; if (WS) CUR_RULES += spaceRules(WS);
  $('runbtn').disabled = true; $('results').hidden = true; $('board').hidden = false; if (!child && !webUsed) $('log').innerHTML = ''; $('steps').innerHTML = '';
  try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  drawBoard(only, otype); $('board').scrollIntoView({behavior:'smooth'});
  const t0 = Date.now(), files = []; let title = goal, results = {}, spec = null, appState = null, mdOut = '', preview = '', copyText = '';
  const A = {...F, id: child ? 'child' : 'current', at: R?.at || Date.now(), plan: R?.plan || null, results: R?.results || {}, spec: R?.spec || null};
  const save = () => { A.cost = {...RUNCOST}; A.updated = Date.now(); return dbPut('active', A).catch(() => {}); };
  resetCost(webCost || R?.cost); RUNNING = true; $('resumecard').hidden = true;
  if (!child) { if (!RUNCTL || RUNCTL.signal.aborted) RUNCTL = new AbortController(); $('stopbtn').hidden = false; $('stopbtn').disabled = false; }
  try {
    log('Director', '', `${mode === 'work' ? 'Work' : 'Create'} task received${project ? ' for ' + esc(project) : ''}${DEMO ? ' (demo mode)' : ''}${ECO() ? ' (economy: Sonnet directs, Haiku teams)' : BEST() ? ' (best quality: Fable directs)' : ''}`);
    if (WS) log('Director', '', `Workspace "${esc(WS.name)}": ${WS.memory.length} thing(s) remembered${SPECIALISTS.some(([k]) => WS.agents?.[k]) ? ', specialist notes on' : ''}${F.fromList ? ' · from its task list' : ''}`);
    if (OUTSIDE) log('Director', '', 'Outside information allowed: every outside fact will be flagged UNVERIFIED', 'err');
    if (CUR_RULES) log('Director', '', `${RULES.filter(x => x.scope === 'all' || x.scope === mode).length} standing rule(s) applied`);
    if (LIB) log('Library', '', `${mode === 'work' ? 'Work' : 'Create'} library: ${docs.length} document(s) from ${[...new Set(docs.map(folderOf))].map(esc).join(', ')} · ${LIB.size} passages${REFS.length ? ' · ' + REFS.length + ' photo(s)' : ''}`);

    if (otype === 'council') {
      $('dirst').textContent = 'Council in session'; $('steps').innerHTML = '';
      const {verdict, answers} = await council(goal, mode, !!LIB);
      title = 'Council: ' + goal.slice(0, 60);
      mdOut = verdict;
      const full = `# ${title}\n\nQuestion: ${goal}\n\n${verdict}\n\n---\n\n# Individual answers\n\n` + answers.map(([nm, a]) => `## ${nm}\n\n${a}`).join('\n\n') + (LIB ? `\n\n## Approved passages used\n${[...USED].sort().map(c => '- ' + c).join('\n')}` : '');
      files.push({label: 'council report', name: fileName(title, 'md'), blob: new Blob([full], {type: 'text/markdown'})});
    } else if (otype === 'course') {
      const C = R?.design ? R : {...F, id: 'course', at: Date.now(), design: null, done: [], cost: {}};
      if (!C.design) {
        $('dirst').textContent = 'Designing the course'; $('agents').innerHTML = `<div class="agent"><h3 class="Director">Director: Claude</h3><div class="role live" id="cr-d"><span class="dot"></span>Course designer</div></div>`;
        const hits = LIB ? LIB.search(goal, 10) : [];
        const design = jsonOf(await claude('You design airline pilot training courses as a sequence of modules. Each module must be teachable in one session and build on the previous one. Use the library outline below to keep modules within what the approved sources cover.',
          `COURSE REQUEST: ${goal}\nAbout ${n} modules.\n\nLIBRARY:\n${LIB ? LIB.summary() : '(none)'}\n\nSAMPLE OF THE MATERIAL:\n${hits.map(h => `[${LIB.cite(h)}] ${h.text.slice(0, 600)}`).join('\n\n')}\n\nReturn ONLY JSON: {"title": str, "audience": str, "summary": str, "style": "terminology and style rules every module must follow", "modules": [{"title": str, "focus": str, "objectives": [str], "outputs": ["pptx", "quiz", "cards", "drill"]}]} - choose the outputs each module really needs (always a deck; quiz for knowledge checks; cards or drill where there are memory items or procedures).`,
          {model: DIR(), max: 6000, mock: JSON.stringify({title: 'Demo course', audience: 'Demo pilots', summary: 'A demo course.', style: 'Use the same terms throughout.', modules: [{title: 'Module 1: Overview', focus: 'System overview', objectives: ['Describe the system'], outputs: ['pptx', 'quiz']}, {title: 'Module 2: Procedures', focus: 'Normal procedures', objectives: ['Apply the procedure'], outputs: ['pptx', 'drill']}]})}));
        $('cr-d').className = 'role done';
        const per = {pptx: 1.0 + (F.narrate ? 0.15 : 0), quiz: 0.25, cards: 0.15, drill: 0.25}, estC = design.modules.reduce((t, m) => t + (m.outputs || []).reduce((u, o) => u + (per[o] || 0.3), 0), 0) + tokCost(S.m_worker, 20000, 6000);
        C.design = gates ? await approveCourse(design, estText(estC)) : design;
        log('Director', '', gates ? 'course approved' : estText(estC));
        await dbPut('active', C);
      } else log('Director', '', `Resuming course: ${C.done.length} item(s) already built`, 'ok');
      const D = C.design, items = D.modules.flatMap((m, mi) => (m.outputs || []).map(o => ({mi, o, key: mi + ':' + o})));
      const sum = {total: 0, anthropic: 0, openai: 0, perplexity: 0, gemini: 0, ...(C.cost || {})};
      const made = [];
      for (const it of items) {
        if (C.done.includes(it.key)) continue;
        const m = D.modules[it.mi], lbl = (OUTPUTS.work.find(o => o[0] === it.o) || [, it.o])[1];
        log('Director', '', `<b>Module ${it.mi + 1} of ${D.modules.length}: ${esc(m.title)} · ${esc(lbl)}</b> (${C.done.length + 1} of ${items.length})`, 'ok');
        const childGoal = `COURSE: ${D.title} for ${D.audience}. This is module ${it.mi + 1} of ${D.modules.length}: ${m.title}. MODULE FOCUS: ${m.focus}. OBJECTIVES: ${(m.objectives || []).join('; ')}. COURSE STYLE: ${D.style || 'consistent terminology and style across all modules'}. Make the ${lbl.toLowerCase()} for this module only.${it.o === 'pptx' ? ' Include 2 illustrations.' : ''}`;
        const {cost: _c, plan: _p, results: _r, spec: _s, design: _d, done: _dn, id: _id, at: _at, error: _e, audio: _a, scripts: _sc, ...base} = F;
        CAPBASE = sum.total || 0;
        const run = await startRun({...base, otype: it.o, goal: childGoal, ctitle: `${D.title} · Module ${it.mi + 1}: ${m.title.replace(/^module\s*\d+\s*[:.\-–]\s*/i, '')} · ${lbl}`, n: {pptx: 10, quiz: 10, cards: 15, drill: 4}[it.o] || 8, project: D.title, gates: false, narrate: F.narrate && it.o === 'pptx'}, true);
        if (!run) throw new Error(`module ${it.mi + 1} (${lbl}) could not start`);
        for (const k of Object.keys(sum)) sum[k] += run.cost?.[k] || 0;
        C.done.push(it.key); C.cost = sum; await dbPut('active', C); made.push(`- Module ${it.mi + 1}, ${lbl}: ${run.title}`);
      }
      CAPBASE = 0; resetCost(sum); RUNNING = true;
      $('dirst').textContent = 'Writing the instructor guide';
      const guide = await claude('You write instructor guides for airline training courses. Markdown: # course title; ## Overview (audience, aims, total duration); ## Course map (table: | Module | Focus | Objectives | Materials | Suggested time |); ## Running each module (how to use the deck, quiz, flashcards and trainers in class and for self-study); ## Assessment approach (mapped to ICAO competencies); ## Revision control (which document revisions the materials were built from, and to re-check them when the manuals change).',
        `COURSE DESIGN:\n${JSON.stringify(D)}\n\nMATERIALS BUILT:\n${made.join('\n') || '(see project)'}\n\nLIBRARY:\n${LIB ? LIB.summary() : ''}`, {max: 6000, mock: `# ${D.title}\n\n## Overview\nDemo instructor guide.\n\n## Course map\n| Module | Focus | Objectives | Materials | Suggested time |\n|---|---|---|---|---|\n` + D.modules.map(m => `| ${m.title} | ${m.focus} | ${(m.objectives || []).join('; ')} | ${(m.outputs || []).join(', ')} | 90 min |`).join('\n')});
      title = D.title + ': instructor guide'; mdOut = guide;
      files.push({label: 'instructor guide (printable)', name: fileName(title, 'html'), blob: new Blob([printHtml(title, guide)], {type: 'text/html'})});
      files.push({label: 'instructor guide (Markdown)', name: fileName(title, 'md'), blob: new Blob([guide], {type: 'text/markdown'})});
      await dbDel('active', 'course');
      F.project = D.title;
    } else if (otype === 'ask') {
      $('dirst').textContent = 'Looking it up'; $('agents').innerHTML = `<div class="agent"><h3 class="Claude">Claude</h3><div class="role live" id="ask-r"><span class="dot"></span>Librarian</div></div>`;
      const hits = LIB.search(goal, 8); hits.forEach(h => USED.add(LIB.cite(h)));
      log('Library', '', `${hits.length} passages found`);
      mdOut = await claude('You answer questions for an airline training instructor from APPROVED SOURCE EXCERPTS. Lead with the direct answer, then the key details, citing each point exactly as the excerpt is labelled. Quote procedures, limitations and numbers word for word. If the excerpts do not fully answer it, say exactly what is missing. ' + (OUTSIDE ? OUTSIDE_RULES : SOURCE_RULES),
        `QUESTION: ${goal}\n\nAPPROVED SOURCE EXCERPTS:\n${hits.map(h => `[${LIB.cite(h)}]\n${h.text}`).join('\n\n')}`, {max: 3000, mock: `**Demo answer** to: ${goal}\n\n- Key point from the library [${hits[0] ? LIB.cite(hits[0]) : 'source, p.1'}]\n- Anything not covered would be listed here.`});
      $('ask-r').className = 'role done';
      title = 'Q: ' + goal.slice(0, 70);
      mdOut += `\n\n---\nPassages used: ${[...USED].join('; ')}`;
      files.push({label: 'answer', name: fileName(title, 'md'), blob: new Blob([`# ${title}\n\n${mdOut}`], {type: 'text/markdown'})});
    } else if (otype === 'tomaster') {
      const f = $('updeck').files[0]; $('dirst').textContent = 'Applying your master deck'; $('steps').innerHTML = '';
      $('agents').innerHTML = `<div class="agent"><h3 class="Office">Office · master deck</h3><div class="role live" id="r-office-powerpoint-converter"><span class="dot"></span>Converter</div></div>`;
      log('Office', 'powerpoint', `Rebuilding ${esc(f.name)} on ${esc(MASTER.file)}`);
      const r = await applyMaster(f, MASTER.blob, {prefix: goal.trim() || MASTER.prefix, background: await bgInfo(F.bg)});
      role('office', 'powerpoint', 'Converter', 'done');
      log('Office', 'powerpoint', `${r.slides} slides converted${r.removed.length ? '; removed ' + esc(r.removed.join(', ')) : ''}`, 'ok');
      if (r.dense.length) log('Office', 'powerpoint', `Crowded slides worth splitting: ${r.dense.map(x => x.n).join(', ')}`, 'err');
      r.notes.forEach(x => log('Office', 'powerpoint', esc(x), 'err'));
      title = f.name.replace(/\.pptx$/i, ''); mdOut = masterReport(r, f.name, MASTER.file);
      files.push({label: 'deck', name: fileName(title + ' (master)', 'pptx'), blob: r.blob}, {label: 'conversion report', name: fileName(title + ' master report', 'md'), blob: new Blob([mdOut], {type: 'text/markdown'})});
    } else if (otype === 'redesign') {
      $('dirst').textContent = 'Redesigning your deck'; $('steps').innerHTML = '';
      const rr = (k, t, list) => list.map(x => `<div class="role" id="r-${k}-${t}-${slug(x)}"><span class="dot"></span>${x}</div>`).join('');
      $('agents').innerHTML = `<div class="agent"><h3 class="Office">Office · redesign</h3>${rr('office', 'powerpoint', ['Reader', 'Designer', 'Fact checker', 'Builder'])}</div>` + ($('rd_art').checked ? `<div class="agent"><h3 class="ChatGPT">${illusMode() === 'gemini' ? 'Gemini' : 'ChatGPT'}</h3>${rr('chatgpt', 'images', ['Illustrator'])}</div>` : '');
      const r = await redesignDeck($('updeck').files[0], goal, {keep: $('rd_keep').checked, art: $('rd_art').checked, gates, mode});
      title = r.title; spec = r.spec; results = r.results; mdOut = r.report;
      files.push({label: 'redesigned deck', name: fileName(title + ' (redesigned)', 'pptx'), blob: r.blob}, {label: 'what changed', name: fileName(title + ' redesign report', 'md'), blob: new Blob([r.report], {type: 'text/markdown'})});
    } else if (otype === 'appimages') {
      $('dirst').textContent = 'Studio drawing'; $('agents').innerHTML = `<div class="agent" style="grid-column:1/-1"><h3 class="Studio">Studio · pictures</h3><div class="role" id="r-studio-app-illustrator"><span class="dot"></span>Illustrator</div></div>`;
      const r = await appImages(parseImageList(goal), $('aistyle').value.trim(), WS, gates);
      title = `Pictures for my app (${r.n})`; results = r.results; mdOut = r.guide;
      files.push({label: 'pictures (zip)', name: fileName('app pictures', 'zip'), blob: r.blob}, {label: 'picture list', name: fileName('app pictures', 'md'), blob: new Blob([r.guide], {type: 'text/markdown'})});
      log('Studio', 'app', `${r.n} picture(s), ${r.kb} KB in all, ready to unzip into images/`, 'ok');
    } else if (otype === 'rebuild') {
      $('dirst').textContent = 'Studio rebuilding'; $('agents').innerHTML = rebuildBoard();
      const r = await rebuildSite($('rburl').value, goal, gates); title = r.title; results = r.results;
      const run0 = {app: {spec: r.built.spec, versions: [{version: 1, src: r.built.src, change: ''}]}, title, results, files: []};
      files.push(...await appFiles(run0)); appState = run0.app;
      mdOut = `# ${title}\n\nRebuilt from ${$('rburl').value.trim()}: ${r.site.pages.length} page(s) read.${r.site.notes ? '\n\nReader notes: ' + r.site.notes : ''}\n\n## Spec\n${r.built.spec}`;
    } else if (otype === 'restyle') {
      const f = await appSource(); if (!f) throw new Error('Choose your app\'s .html file or paste its web address first');
      $('dirst').textContent = 'Studio restyling'; $('agents').innerHTML = restyleBoard();
      const r = await restyleApp(f, goal, gates);
      title = r.name + ' (restyled)'; mdOut = r.report;
      appState = {mode: 'edit', name: r.name, spec: r.summary, data: r.data, versions: [{version: 0, src: r.orig, change: 'Original'}, {version: 1, src: r.src, change: 'Restyle'}]};
      files.push(...await appFiles({app: appState, title: r.name, results: {}, files: []}));
      files.push({label: 'change report', name: fileName(r.name + ' restyle report', 'md'), blob: new Blob([r.report], {type: 'text/markdown'})});
    } else if (otype === 'improve') {
      const f = await appSource(); if (!f) throw new Error('Choose your app\'s .html file or paste its web address first');
      $('dirst').textContent = 'Studio reviewing'; $('agents').innerHTML = improveBoard(true);
      const r = await improveApp(f, goal, gates, F.sugOnly);
      if (cacheNote()) log('Studio', 'improve', cacheNote(), 'ok');
      if (r.sugOnly) { title = r.name + ' (suggested fixes)'; mdOut = r.report; copyText = r.paste;
        files.push({label: 'fix list', name: fileName(r.name + ' suggested fixes', 'md'), blob: new Blob([r.report], {type: 'text/markdown'})}); }
      else {
      title = r.name + ' (improved)'; mdOut = r.report; copyText = r.paste || '';
      appState = {mode: 'edit', name: r.name, spec: r.summary, data: r.data, versions: [{version: 0, src: r.orig, change: 'Original'}, {version: 1, src: r.src, change: 'Improvements'}]};
      files.push(...await appFiles({app: appState, title: r.name, results: {}, files: []}));
      files.push({label: 'change report', name: fileName(r.name + ' improvement report', 'md'), blob: new Blob([r.report], {type: 'text/markdown'})}); }
    } else {
      let p = A.plan;
      if (!p) {
        $('dirst').textContent = 'Planning';
        p = await plan(goal, only, otype, n);
        const est = estText(estimate(p, otype));
        if (gates) { $('dirst').textContent = 'Waiting for your approval'; log('Director', '', 'plan ready, waiting for your approval'); p = await approvePlan(p, est); }
        else log('Director', '', est);
        A.plan = p; await save();
      } else log('Director', '', `Resuming: ${Object.keys(A.results).length} of ${p.steps.length} step(s) already done, ${money(RUNCOST.total)} spent before`, 'ok');
      $('steps').innerHTML = p.steps.map(s => `<li id="st-${s.id}"><span class="st">${s.id}</span><span>${AGENTS[s.agent].n}, ${s.team.replace('_', ' ')}: ${esc(s.task)}${s.needs.length ? ` <span class="st">(after ${s.needs.join(', ')})</span>` : ''}</span><span class="s">queued</span></li>`).join('');
      log('Director', '', esc(p.summary || 'plan approved'));
      $('dirst').textContent = 'Teams working';
      results = {...A.results}; const done = new Set(Object.keys(results).filter(id => p.steps.some(s => s.id === id)));
      done.forEach(id => stepState(id, 'done', 'done'));
      while (done.size < p.steps.length) {
        let wave = p.steps.filter(s => !done.has(s.id) && s.needs.every(x => done.has(x)));
        if (!wave.length) wave = p.steps.filter(s => !done.has(s.id));
        await Promise.all(wave.map(async s => {
          stepState(s.id, 'working');
          const ctx = s.needs.map(x => `--- ${x} ---\n${results[x].text}`).join('\n\n');
          try { results[s.id] = await runTeam(s, ctx); A.results[s.id] = results[s.id]; await save(); stepState(s.id, 'done', 'done'); log(AGENTS[s.agent].n, s.team, `${s.id} done`, 'ok'); }
          catch (e) { if (e.cap) throw e; results[s.id] = {text: `[${s.id} failed: ${e.message}]`, images: []}; stepState(s.id, 'failed', 'fail'); log(AGENTS[s.agent].n, s.team, `${s.id} failed: ${esc(e.message)}`, 'err'); }
          done.add(s.id);
        }));
      }
      title = F.ctitle || p.title || goal;
      const notesMd = `# ${title}\n\nTask: ${goal}\n\n` + Object.entries(results).map(([id, r]) => `## ${id}\n\n${r.text}`).join('\n\n');
      const srcMd = () => LIB ? `\n\n## Approved sources used\n\n${LIB.summary()}\n\nPassages given to teams:\n${[...USED].sort().map(c => '- ' + c).join('\n')}` : '';
      $('dirst').textContent = {office: 'Office building', studio: 'Studio building', trainer: 'Training studio building'}[FINAL[otype]];
      if (otype === 'pptx') {
        role('office', 'powerpoint', 'Slide planner', 'live'); log('Office', 'powerpoint', 'Slide planner writing the slide plan');
        spec = A.spec;
        if (!spec) {
          spec = await slideSpec(goal, title, results, n);
          if (gates) { log('Office', 'powerpoint', 'outline ready, waiting for your approval'); spec = await approveSlides(spec); }
          A.spec = spec; await save();
        } else log('Office', 'powerpoint', 'using the slide outline you already approved');
        role('office', 'powerpoint', 'Slide planner', 'done');
        if (F.narrate) {
          if (!hasGem()) log('Office', 'powerpoint', 'Narration skipped: add a Gemini key in Settings', 'err');
          else {
            log('Office', 'powerpoint', 'Narrator writing a script for each slide');
            const slidesTxt = [{title: spec.title, bullets: [spec.subtitle || ''], notes: ''}, ...spec.slides].map((x, k) => `${k + 1}. ${x.title}\n${(x.bullets || []).join('; ')}\nNotes: ${(x.notes || '').replace(/\[[^\]]*\]/g, '')}`).join('\n\n');
            const sc = jsonOf(await claude('You write narration for self-study pilot training slides: a clear, calm instructor voice, 40-110 words per slide, spoken English, no citations, no bracketed tags, never contradict the slide. Return ONLY JSON: {"scripts": [one string per slide, in order, starting with the title slide]}', slidesTxt, {max: 6000, mock: JSON.stringify({scripts: [spec.title, ...spec.slides.map(x => 'Narration for ' + x.title)]})}));
            const scripts = (sc.scripts || []).slice(0, spec.slides.length + 1);
            A.audio = {}; let k = 0;
            for (const [idx, txt] of scripts.entries()) {
              try { A.audio[idx] = await geminiSpeak(txt, 'calm, clear airline training instructor'); k++; log('Gemini', 'narration', `slide ${idx + 1} narrated`); }
              catch (e) { if (e.cap) throw e; log('Gemini', 'narration', `slide ${idx + 1} narration failed: ${esc(e.message)}`, 'err'); }
            }
            A.scripts = scripts;
            log('Office', 'powerpoint', `${k} of ${scripts.length} slides narrated`, k ? 'ok' : 'err');
          }
        }
        const BR = brandFor(mode); if (masterFor(mode)) log('Office', 'powerpoint', `Following your master deck ${esc(MASTER.file)}`); else if (BR) log('Office', 'powerpoint', `Using your deck design from ${esc(BR.file)}`);
        role('office', 'powerpoint', 'Builder', 'live'); log('Office', 'powerpoint', `Builder creating ${(spec.slides || []).length + 1} slides`);
        const {blob, problems} = await deckOut(spec, results, {brand: BR, audio: A.audio || {}, mode, bg: F.bg}); role('office', 'powerpoint', 'Builder', 'done');
        role('office', 'powerpoint', 'QA', 'live'); log('Office', 'powerpoint', 'QA: ' + (problems.length ? esc(problems.join('; ')) : 'all checks passed'), problems.length ? 'err' : 'ok'); role('office', 'powerpoint', 'QA', 'done');
        files.push({label: 'deck', name: fileName(title, 'pptx'), blob});
        if (A.scripts) files.push({label: 'narration script', name: fileName(title + ' narration', 'md'), blob: new Blob([`# Narration: ${title}\n\n` + A.scripts.map((x, k) => `## Slide ${k + 1}\n\n${x}`).join('\n\n')], {type: 'text/markdown'})});
      } else if (otype === 'app') {
        const built = await studioBuild(goal, results, null);
        const run0 = {app: {spec: built.spec, versions: [{version: 1, src: built.src, change: ''}]}, title, results, files: []};
        files.push(...await appFiles(run0)); appState = run0.app;
      } else if (otype === 'text') {
        log('Office', '', 'Writer assembling the document');
        mdOut = await claude('Combine the team outputs into one polished, well-organised Markdown document. Keep sources and every [VERIFY] flag.', `GOAL: ${goal}\n\n${notesMd}${srcMd()}`, {max: 8000});
        files.push({label: 'document', name: fileName(title, 'md'), blob: new Blob([mdOut], {type: 'text/markdown'})});
      } else if (DOCKIT[otype]) {
        const k = await trainingKit(otype, goal, results, n); mdOut = k.md + srcMd(); title = k.title || title;
        files.push({label: DOCKIT[otype].name + ' (printable)', name: fileName(title, 'html'), blob: new Blob([printHtml(title, mdOut)], {type: 'text/html'})});
        files.push({label: DOCKIT[otype].name + ' (Markdown)', name: fileName(title, 'md'), blob: new Blob([mdOut], {type: 'text/markdown'})});
      } else if (otype === 'scenario') {
        const k = await trainingKit('scenario', goal, results, n); mdOut = k.md + srcMd();
        files.push({label: 'scenario', name: fileName(title, 'md'), blob: new Blob([mdOut], {type: 'text/markdown'})});
      } else {
        let j = await trainingKit(otype, goal, results, n);
        if (gates && j.items.length) { log('Trainer', 'kit', `${j.items.length} items ready, waiting for your approval`); j.items = await approveItems(otype === 'cbta' ? 'Approve the objectives' : otype === 'drill' ? 'Approve the procedures' : otype === 'cards' ? 'Approve the flashcards' : 'Approve the questions', j.items, TRAIN[otype].label); }
        title = F.ctitle || j.title || title;
        if (otype === 'quiz') {
          preview = quizHtml(j);
          files.push({label: 'quiz app', name: fileName(title, 'html'), blob: new Blob([preview], {type: 'text/html'})});
          files.push({label: 'Moodle XML', name: fileName(title + ' moodle', 'xml'), blob: new Blob([moodleXml(j)], {type: 'application/xml'})});
          files.push({label: 'GIFT', name: fileName(title + ' gift', 'txt'), blob: new Blob([gift(j)], {type: 'text/plain'})});
          try { files.push({label: 'QTI 2.1 package', name: fileName(title + ' qti', 'zip'), blob: await qtiZip(j)}); } catch (e) { log('Trainer', 'kit', 'QTI package skipped: ' + esc(e.message), 'err'); }
          files.push({label: 'question bank (CSV)', name: fileName(title, 'csv'), blob: new Blob([csv([['Question','A','B','C','D','Answer','Explanation','Source','Competency','Approved source?'], ...j.items.map(it => [it.q, ...it.options, 'ABCD'[+it.answer], it.explanation, it.source, it.competency, /UNVERIFIED/i.test(it.source || '') ? 'NO - UNVERIFIED' : 'yes'])])], {type: 'text/csv'})});
        } else if (otype === 'drill') {
          preview = drillHtml(j);
          files.push({label: 'trainer app', name: fileName(title, 'html'), blob: new Blob([preview], {type: 'text/html'})});
          files.push({label: 'steps (CSV)', name: fileName(title, 'csv'), blob: new Blob([csv([['Procedure', 'When', 'Step', 'Action', 'Response / callout', 'Memory item', 'Source'], ...j.items.flatMap(it => it.steps.map((st, k) => [it.name, it.trigger, k + 1, st.action, st.response, st.memory ? 'yes' : '', it.source]))])], {type: 'text/csv'})});
        } else if (otype === 'cards') {
          preview = cardsHtml(j);
          files.push({label: 'flashcard app', name: fileName(title, 'html'), blob: new Blob([preview], {type: 'text/html'})});
          files.push({label: 'Anki deck (TSV)', name: fileName(title, 'txt'), blob: new Blob([j.items.map(it => [it.front, (/UNVERIFIED/i.test(it.source || '') ? '[UNVERIFIED] ' : '') + it.back + (it.source ? ' (' + it.source + ')' : '')].map(x => String(x).replace(/[\t\n]/g, ' ')).join('\t')).join('\n')], {type: 'text/plain'})});
        } else {
          mdOut = cbtaMd(j) + srcMd();
          files.push({label: 'CBTA map', name: fileName(title, 'md'), blob: new Blob([mdOut], {type: 'text/markdown'})});
          files.push({label: 'CBTA map (CSV)', name: fileName(title, 'csv'), blob: new Blob([csv([['Objective','Competencies','Observable behaviours','Assessment','Source'], ...j.items.map(it => [it.objective, (it.competencies || []).join(' '), (it.behaviours || []).join('; '), it.assessment, it.source])])], {type: 'text/csv'})});
        }
      }
      files.push({label: 'team notes', name: fileName(title + ' notes', 'md'), blob: new Blob([notesMd + srcMd()], {type: 'text/markdown'})});
    }
    const flags = OUTSIDE ? ((mdOut + preview + JSON.stringify(spec || {})).match(/UNVERIFIED/gi) || []).length : 0;
    if (OUTSIDE) log('Director', '', `${flags} UNVERIFIED flag(s) in the final output`, flags ? 'err' : 'ok');
    const run = {id: uid(), at: Date.now(), mode, project: otype === 'course' ? F.project : project, title, goal, otype, results, spec, files, app: appState, md: mdOut, preview, outside: OUTSIDE, flags, cost: {...RUNCOST}, demo: DEMO, bg: F.bg || null, copyText, audio: A.audio || null, sources: [...USED]};
    if (!DEMO) { (SPEND[monthKey()] ||= {anthropic: 0, openai: 0, perplexity: 0, gemini: 0, runs: 0}).runs++; ls.set('concordium.spend', JSON.stringify(SPEND)); }
    log('Director', '', `Cost of this run: ${DEMO ? 'demo estimate ' : '≈ '}${money(RUNCOST.total)}`, 'ok');
    if (WS) run.space = WS.id;
    if (F.localOnly) run.localOnly = true;
    await dbPut('runs', run);   // the checkpoint is kept until the finished run is safely saved
    await dbDel('active', 'current');
    // keep the latest 30 runs, plus up to 60 that belong to a workspace
    const allRuns = (await runMeta()).sort((a, b) => b.at - a.at), old = [...allRuns.filter(r => !r.space).slice(30), ...allRuns.filter(r => r.space).slice(60)]; for (const r of old) await dbDel('runs', r.id);
    if (WS) await spaceLearn(WS.id, run, mdOut || (typeof spec === 'string' ? spec : JSON.stringify(spec || appState?.spec || '')) || Object.values(results).map(r => r.text || '').join('\n'));
    log('Director', '', `<b>Done</b> in ${Math.round((Date.now() - t0) / 1000)}s`, 'ok'); $('dirst').textContent = 'Done';
    showResults(run); renderHistory(); renderIdle(); $('results').scrollIntoView({behavior:'smooth'});
    if (child) await dbDel('active', 'child');
    return run;
  } catch (e) {
    log('Director', '', 'Run stopped: ' + esc(e.message), 'err'); $('dirst').textContent = 'Stopped'; $('gate').hidden = true;
    if (child) { await dbDel('active', 'child'); throw e; }
    if (otype === 'course') { await dbDel('active', 'current'); log('Director', '', 'Course progress saved. Resume it from the top of the Work screen.', 'ok'); }
    else if (/cancelled by you/.test(e.message) || !A.plan || ['council', 'improve', 'restyle', 'rebuild', 'ask'].includes(otype)) await dbDel('active', 'current');
    else { A.error = e.message; await save(); log('Director', '', 'Progress saved. Resume this run from the top of the Work or Create screen.', 'ok'); }
  } finally {
    if (!child) { RUNNING = false; RUNCTL = null; CAPBASE = 0; $('stopbtn').hidden = true; $('runbtn').disabled = false; showResume(); try { await wake?.release(); } catch (e) {} wake = null; }
  }
};
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && $('runbtn').disabled && !wake) { try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {} } });


/* ---------- resume interrupted runs ---------- */
async function showResume(){
  const act = await dbAll('active'), crs = act.find(x => x.id === 'course' && x.design), c = $('resumecard');
  if (crs && !$('runbtn').disabled) {
    const tot = crs.design.modules.reduce((t, m) => t + (m.outputs || []).length, 0);
    c.hidden = false;
    c.innerHTML = `<h3>Unfinished course</h3><p style="margin:6px 0">${esc(crs.design.title)}</p><p class="hint">${crs.done.length} of ${tot} item(s) built · ${money(crs.cost?.total || 0)} spent so far. Finished items are already in your Work projects.</p><div class="btns"><button class="go" id="rs_go" style="margin-top:0;width:auto;flex:1">Resume course</button><button id="rs_no">Discard</button></div>`;
    $('rs_go').onclick = () => { document.querySelector('nav button[data-tab=work]').click(); startRun(crs); };
    $('rs_no').onclick = async () => { await dbDel('active', 'course'); c.hidden = true; toast('Unfinished course discarded'); showResume(); };
    return;
  }
  const a = act.find(x => x.id === 'current'), c2 = c;
  if (!a || !a.plan || $('runbtn').disabled) { c.hidden = true; return; }
  const k = Object.keys(a.results || {}).length, lbl = (OUTPUTS.work.concat(OUTPUTS.create).find(o => o[0] === a.otype) || [, a.otype])[1];
  c.hidden = false;
  c.innerHTML = `<h3>Unfinished run</h3><p style="margin:6px 0">${esc(a.goal.slice(0, 140))}</p><p class="hint">${a.mode === 'work' ? 'Work' : 'Create'} · ${esc(lbl)} · ${k} of ${a.plan.steps.length} step(s) done${a.spec ? ' · outline approved' : ''} · ${money(a.cost?.total || 0)} spent so far${a.error ? '<br>Stopped: ' + esc(a.error.slice(0, 160)) : '<br>The app was closed or paused before it finished.'}</p><div class="btns"><button class="go" id="rs_go" style="margin-top:0;width:auto;flex:1">Resume</button><button id="rs_no">Discard</button></div>`;
  $('rs_go').onclick = () => { document.querySelector(`nav button[data-tab=${a.mode}]`).click(); startRun(a); };
  $('rs_no').onclick = async () => { await dbDel('active', 'current'); c.hidden = true; toast('Unfinished run discarded'); };
}

/* ---------- sync across devices: the Create side, through the user's own Google Drive ---------- */
// The Work side (Work library, Work projects, Work rules) and the master deck / airline template sync only if the user turns them on, and never anything in a Work folder named "Local only".
const GSI = 'https://accounts.google.com/gsi/client', GDRV = 'https://www.googleapis.com/drive/v3', GUP = 'https://www.googleapis.com/upload/drive/v3';
const SYNC_KEYS = ['k_anthropic', 'k_openai', 'k_perplexity', 'k_gemini'], SYNC_SKIP = [...SYNC_KEYS, 'scope'];
let SYNCING = false, SYNC_TIMER = null, GTOKEN = null, GTOKEN_EXP = 0;
const syncCfg = () => JSON.parse(ls.get('concordium.sync') || '{}'), setSyncCfg = c => ls.set('concordium.sync', JSON.stringify(c));
const syncIdx = () => JSON.parse(ls.get('concordium.syncidx') || '{}'), setSyncIdx = x => ls.set('concordium.syncidx', JSON.stringify(x));
// a fingerprint of a record that's the same on every device (pictures and files count by size and type)
function fp(v){
  const s = JSON.stringify(v, (k, x) => x instanceof Blob ? `blob:${x.size}:${x.type}` : x);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
async function packRec(v){ if (v instanceof Blob) return {__blob: await toData(v), type: v.type}; if (Array.isArray(v)) return Promise.all(v.map(packRec));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await packRec(x); return o; } return v; }
async function unpackRec(v){ if (v && typeof v === 'object' && '__blob' in v) return new Blob([await fromData(v.__blob)], {type: v.type || ''}); if (Array.isArray(v)) return Promise.all(v.map(unpackRec));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await unpackRec(x); return o; } return v; }
// what syncs: Create documents and photos, Create projects, Create image bank, Create rules and folders, general settings, and (if chosen) the API keys, encrypted
const LOCAL_ONLY = 'Local only';
function inScope(key){ const c = syncCfg(); if (/^w__images__(master|brand)$/.test(key)) return !!c.master; if (key.startsWith('w__')) return !!c.work; if (key === 'meta__keys') return !!(c.keys && c.pass); return true; }
async function localSet(){
  const out = {}, c = syncCfg(), W = !!c.work, keep = d => folderOf(d) !== LOCAL_ONLY;
  for (const d of await dbAll('docs')) if (keep(d)) { if (libOf(d) === 'create') out['docs__' + d.id] = d; else if (W) out['w__docs__' + d.id] = d; }
  for (const d of await dbAll('refs')) if (keep(d)) { if (libOf(d) === 'create') out['refs__' + d.id] = d; else if (W) out['w__refs__' + d.id] = d; }
  // Runs built from "Local only" documents never sync; summaries can be of Work files, so they sync only with Work.
  for (const r of await dbAll('runs')) { if (r.localOnly) continue; if (r.mode === 'sum') { if (W) out['w__runs__' + r.id] = r; } else if (r.mode && r.mode !== 'work') out['runs__' + r.id] = r; else if (W && r.mode === 'work') out['w__runs__' + r.id] = r; }
  for (const w of await dbAll('spaces')) { if (w.mode === 'work') { if (W) out['w__spaces__' + w.id] = w; } else out['spaces__' + w.id] = w; }
  for (const x of await dbAll('images')) { if (x.kind === 'bank') { if (x.lib === 'create') out['images__' + x.id] = x; else if (W) out['w__images__' + x.id] = x; } else if (c.master && (x.id === 'master' || x.id === 'brand')) out['w__images__' + x.id] = x; }
  if (W) out['w__meta__work'] = {id: 'work', rules: RULES.filter(r => r.scope === 'work').sort((a, b) => String(a.id) < String(b.id) ? -1 : 1), folders: [...new Set(FOLDERS.work || [])].sort(), scope: S.scope || ''};
  const st = Object.fromEntries(Object.entries(S).filter(([k]) => !SYNC_SKIP.includes(k)).sort(([a], [b]) => a < b ? -1 : 1));
  out['meta__settings'] = {id: 'settings', settings: st, rules: RULES.filter(r => r.scope !== 'work').sort((a, b) => String(a.id) < String(b.id) ? -1 : 1), folders: [...new Set(FOLDERS.create || [])].sort()};
  if (c.keys && c.pass) out['meta__keys'] = {id: 'keys', enc: await keysSealed(c.pass), ph: fp(SYNC_KEYS.map(k => S[k] || '').join('|') + '|' + c.pass)};
  return out;
}
// API keys are locked with the passphrase before they leave the device
const kdf = async (pass, salt) => crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256'}, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
const b64e = u => btoa(String.fromCharCode(...new Uint8Array(u))), b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let SEALCACHE = null;
async function keysSealed(pass){
  const plain = JSON.stringify(Object.fromEntries(SYNC_KEYS.map(k => [k, S[k] || ''])));
  if (SEALCACHE && SEALCACHE.plain === plain && SEALCACHE.pass === pass) return SEALCACHE.enc;
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await kdf(pass, salt), new TextEncoder().encode(plain));
  const enc = {salt: b64e(salt), iv: b64e(iv), ct: b64e(ct)}; SEALCACHE = {plain, pass, enc}; return enc;
}
async function keysOpen(enc, pass){ const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64d(enc.iv)}, await kdf(pass, b64d(enc.salt)), b64d(enc.ct)); return JSON.parse(new TextDecoder().decode(pt)); }
async function applyRemote(key, rec){
  const store = key.replace(/^w__/, '').split('__')[0];
  if (store === 'meta' && rec.id === 'work') {
    RULES = [...RULES.filter(r => r.scope !== 'work'), ...(rec.rules || [])]; ls.set('concordium.rules', JSON.stringify(RULES)); try { renderRules(); } catch (e) {}
    FOLDERS.work = [...new Set([...(rec.folders || []), 'General', LOCAL_ONLY])]; saveFolders(); if (rec.scope) { S.scope = rec.scope; ls.set('concordium.settings', JSON.stringify(S)); fillSettings(); }
    return true;
  }
  if (store === 'meta') {
    if (rec.id === 'settings') {
      S = {...S, ...rec.settings}; ls.set('concordium.settings', JSON.stringify(S)); fillSettings();
      const mine = RULES.filter(r => r.scope === 'work'); RULES = [...mine, ...(rec.rules || [])]; ls.set('concordium.rules', JSON.stringify(RULES)); try { renderRules(); } catch (e) {}
      FOLDERS.create = [...new Set([...(rec.folders || []), 'General'])]; saveFolders();
    } else if (rec.id === 'keys') {
      const c = syncCfg(); if (!c.pass) return false;
      try { const k = await keysOpen(rec.enc, c.pass); SYNC_KEYS.forEach(n => { if (k[n]) S[n] = k[n]; }); ls.set('concordium.settings', JSON.stringify(S)); fillSettings(); SEALCACHE = null; }
      catch (e) { syncNote('Your API keys on Drive are locked with a different passphrase. Enter the same passphrase you used on your other device.', 'bad'); return false; }
    }
    return true;
  }
  await dbPut(store, rec);
  if (store === 'images' && rec.id === 'master') { MASTER = rec; try { renderMaster(); } catch (e) {} }
  if (store === 'images' && rec.id === 'brand') { BRAND = rec; try { renderBrand(); } catch (e) {} }
  return true;
}
async function gFetch(url, opt = {}){
  const r = await fetch(url, {...opt, headers: {Authorization: 'Bearer ' + GTOKEN, ...(opt.headers || {})}});
  if (r.status === 401) { GTOKEN = null; GTOKEN_EXP = 0; throw Object.assign(new Error('Google sign-in expired'), {auth: true}); }
  if (!r.ok) throw new Error(`Google Drive HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r;
}
function loadGsi(){ return window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = GSI; s.onload = res; s.onerror = () => rej(new Error('couldn\'t load Google sign-in')); document.head.appendChild(s); }); }
// sign in: the first time shows Google's consent; later it's usually a quick, silent confirm
async function gToken(interactive){
  if (GTOKEN && Date.now() < GTOKEN_EXP - 60000) return GTOKEN;
  const t = JSON.parse(sessionStorage.getItem('concordium.gtoken') || 'null'); if (t && Date.now() < t.exp - 60000) { GTOKEN = t.tok; GTOKEN_EXP = t.exp; return GTOKEN; }
  if (!interactive) throw Object.assign(new Error('tap Sync now to sign in to Google again'), {auth: true});
  const c = syncCfg(); if (!c.client) throw new Error('add your Google client ID first');
  await loadGsi();
  return new Promise((res, rej) => {
    const tc = google.accounts.oauth2.initTokenClient({client_id: c.client, scope: 'https://www.googleapis.com/auth/drive.appdata', prompt: c.connected ? '' : 'consent',
      callback: r => { if (r.error || !r.access_token) return rej(new Error('Google sign-in was cancelled or refused')); GTOKEN = r.access_token; GTOKEN_EXP = Date.now() + (r.expires_in || 3600) * 1000;
        sessionStorage.setItem('concordium.gtoken', JSON.stringify({tok: GTOKEN, exp: GTOKEN_EXP})); res(GTOKEN); },
      error_callback: e => rej(new Error(e?.type === 'popup_closed' ? 'Google sign-in window was closed' : 'Google sign-in was blocked; allow pop-ups for this site'))});
    tc.requestAccessToken();
  });
}
async function driveList(){
  const all = []; let page = '';
  do { const r = await (await gFetch(`${GDRV}/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,appProperties)${page ? '&pageToken=' + page : ''}`)).json(); all.push(...(r.files || [])); page = r.nextPageToken || ''; } while (page);
  const map = {}; for (const f of all) { const k = f.name.replace(/\.json$/, ''); if (!map[k]) map[k] = {id: f.id, h: f.appProperties?.h || ''}; else gFetch(`${GDRV}/files/${f.id}`, {method: 'DELETE'}).catch(() => {}); }
  return map;
}
async function driveWrite(key, rec, h, fileId){
  const meta = {name: key + '.json', appProperties: {h}}; if (!fileId) meta.parents = ['appDataFolder'];
  const fd = new FormData(); fd.append('metadata', new Blob([JSON.stringify(meta)], {type: 'application/json'})); fd.append('file', new Blob([JSON.stringify(await packRec(rec))], {type: 'application/json'}));
  const r = await gFetch(fileId ? `${GUP}/files/${fileId}?uploadType=multipart&fields=id` : `${GUP}/files?uploadType=multipart&fields=id`, {method: fileId ? 'PATCH' : 'POST', body: fd});
  return (await r.json()).id;
}
const driveRead = async id => unpackRec(await (await gFetch(`${GDRV}/files/${id}?alt=media`)).json());
function syncNote(t, cls = 'hint'){ const el = $('syncstate'); if (el) { el.className = cls; el.textContent = t; } }
async function syncNow(interactive = false){
  const c = syncCfg(); if (!c.connected && !interactive) return; if (SYNCING) return; SYNCING = true; $('syncnow') && ($('syncnow').disabled = true);
  syncNote('Syncing...');
  try {
    await gToken(interactive); if (!c.connected) { c.connected = true; setSyncCfg(c); renderSync(); }
    let remote = await driveList(); const idx = syncIdx(), n = {up: 0, down: 0, del: 0};
    // Work was removed from Drive on another device: stop syncing Work here too, and keep this device's Work untouched
    const wipe = remote['meta__wipe'] && +remote['meta__wipe'].h; delete remote['meta__wipe'];
    if (wipe && wipe > (c.wipeSeen || 0)) { const c2 = syncCfg(); c2.work = false; c2.master = false; c2.wipeSeen = wipe; setSyncCfg(c2); Object.keys(idx).filter(k => k.startsWith('w__')).forEach(k => delete idx[k]); setSyncIdx(idx); renderSync(); toast('Work sync was turned off on another device; your Work here is unchanged'); }
    const local = await localSet();
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(idx)].filter(inScope))) {
      const L = local[key], R = remote[key], was = idx[key], lh = L ? (L.ph || fp(L)) : null;
      if (L && !R) { if (was && !/meta__/.test(key)) { await dbDel(key.replace(/^w__/, '').split('__')[0], L.id); n.del++; delete idx[key]; } else { await driveWrite(key, L, lh); idx[key] = lh; n.up++; } }
      else if (!L && R) { if (was && !/meta__/.test(key)) { await gFetch(`${GDRV}/files/${R.id}`, {method: 'DELETE'}); n.del++; delete idx[key]; } else { const rec = await driveRead(R.id); if (await applyRemote(key, rec)) { idx[key] = R.h; n.down++; } } }
      else if (L && R) {
        if (lh === R.h) idx[key] = lh;
        else if (was && R.h === was) { await driveWrite(key, L, lh, R.id); idx[key] = lh; n.up++; }   // changed here
        else { const rec = await driveRead(R.id); if (await applyRemote(key, rec)) { idx[key] = R.h; n.down++; } }  // changed elsewhere (if both changed, the other device's copy wins)
      } else delete idx[key];
    }
    setSyncIdx(idx); { const c3 = syncCfg(); c3.last = Date.now(); setSyncCfg(c3); }
    if (n.down) { await renderLibrary(); await renderHistory(); try { await loadSpaces(); } catch (e) {} }
    syncNote(`Synced ${new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}: ${n.up} sent, ${n.down} received${n.del ? `, ${n.del} removed` : ''}.`, 'ok');
    return n;
  } catch (e) { syncNote(e.auth ? 'Sign-in needed: tap Sync now.' : 'Sync failed: ' + e.message, e.auth ? 'hint' : 'bad'); if (interactive) throw e; }
  finally { SYNCING = false; $('syncnow') && ($('syncnow').disabled = false); }
}
function scheduleSync(){ if (SYNCING || !syncCfg().connected) return; clearTimeout(SYNC_TIMER); SYNC_TIMER = setTimeout(() => syncNow(false), 4000); }
function renderSync(){
  const c = syncCfg(), el = $('syncbox'); if (!el) return;
  el.innerHTML = c.connected ? `<p class="ok" style="margin:6px 0">Connected to your Google Drive.</p><p id="syncstate" class="hint">${c.last ? 'Last synced ' + new Date(c.last).toLocaleString() : 'Not synced yet.'}</p>
    <label class="chk"><input type="checkbox" id="sync_work"${c.work ? ' checked' : ''}> Also sync the Work side (Work library, Work projects, Work rules)</label>
    <label class="chk"><input type="checkbox" id="sync_master"${c.master ? ' checked' : ''}> Also sync my master deck and airline template</label>
    <p class="hint" style="margin:2px 0 8px">Only while nothing in Work is restricted WestJet material. Anything in a Work folder named "${LOCAL_ONLY}" never syncs.${c.work || c.master ? ' <button id="sync_wipe" style="min-height:36px;margin-top:6px">Remove Work items from Drive</button>' : ''}</p>
    <label class="chk"><input type="checkbox" id="sync_keys"${c.keys ? ' checked' : ''}> Also sync my API keys, locked with a passphrase</label>
    <div id="sync_passrow"${c.keys ? '' : ' hidden'}><label class="f" for="sync_pass">Passphrase (use the same one on every device)</label><input type="password" id="sync_pass" autocomplete="new-password" value="${esc(c.pass || '')}"></div>
    <div class="btns"><button class="go" id="syncnow" style="margin-top:0;width:auto;flex:1">Sync now</button><button id="syncoff">Disconnect</button></div>`
    : `<label class="f" for="sync_client">Google client ID</label><input type="text" id="sync_client" value="${esc(c.client || '')}" placeholder="....apps.googleusercontent.com" autocomplete="off">
    <button class="go" id="syncconnect">Connect Google Drive</button><p id="syncstate" class="hint"></p>`;
  if (c.connected) {
    $('syncnow').onclick = () => syncNow(true).catch(() => {});
    $('syncoff').onclick = () => { setSyncCfg({client: c.client}); ls.set('concordium.syncidx', '{}'); sessionStorage.removeItem('concordium.gtoken'); GTOKEN = null; renderSync(); toast('Disconnected. Your data on this device is unchanged.'); };
    const flip = k => () => { const n = syncCfg(); n[k] = $('sync_' + k).checked; setSyncCfg(n); if (k === 'work' && n.work && !(FOLDERS.work || []).includes(LOCAL_ONLY)) { FOLDERS.work = [...(FOLDERS.work || []), LOCAL_ONLY]; saveFolders(); } renderSync(); scheduleSync(); };
    $('sync_work').onchange = flip('work'); $('sync_master').onchange = flip('master');
    if ($('sync_wipe')) $('sync_wipe').onclick = async () => {
      $('sync_wipe').disabled = true; try { await gToken(true); const remote = await driveList(), idx = syncIdx(); let n = 0;
        for (const [k, f] of Object.entries(remote)) if (k.startsWith('w__')) { await gFetch(`${GDRV}/files/${f.id}`, {method: 'DELETE'}); n++; }
        const at = Date.now(); await driveWrite('meta__wipe', {id: 'wipe', at}, String(at), remote['meta__wipe']?.id);
        Object.keys(idx).filter(k => k.startsWith('w__')).forEach(k => delete idx[k]); setSyncIdx(idx); const c2 = syncCfg(); c2.work = false; c2.master = false; c2.wipeSeen = at; setSyncCfg(c2); renderSync();
        toast(`Removed ${n} Work item(s) from Drive. Work is still on this device.`); } catch (e) { toast('Couldn\'t remove: ' + e.message); $('sync_wipe').disabled = false; } };
    $('sync_keys').onchange = () => { $('sync_passrow').hidden = !$('sync_keys').checked; const n = syncCfg(); n.keys = $('sync_keys').checked; setSyncCfg(n); };
    $('sync_pass').onchange = () => { const n = syncCfg(); n.pass = $('sync_pass').value; setSyncCfg(n); SEALCACHE = null; if (n.keys && n.pass.length < 8) toast('Use at least 8 characters'); else scheduleSync(); };
  } else $('syncconnect').onclick = async () => {
    const id = $('sync_client').value.trim(); if (!/\.apps\.googleusercontent\.com$/.test(id)) { syncNote('That doesn\'t look like a Google client ID (it ends in .apps.googleusercontent.com).', 'bad'); return; }
    setSyncCfg({...syncCfg(), client: id}); try { await syncNow(true); toast('Google Drive connected'); } catch (e) {}
  };
}
renderSync();
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(); });
setTimeout(() => scheduleSync(), 2500);

/* ---------- backup and restore ---------- */
const toData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(b); });
const fromData = async d => d ? await (await fetch(d)).blob() : new Blob();
function showLastBackup(){
  const t = +ls.get('concordium.lastbackup') || 0, days = t ? Math.floor((Date.now() - t) / 864e5) : null;
  $('lastbackup').textContent = t ? `Last backup: ${new Date(t).toLocaleString()}${days >= 14 ? ` (${days} days ago, time for a new one)` : ''}` : 'No backup saved yet.';
  $('lastbackup').className = days === null || days >= 14 ? 'hint bad' : 'hint';
}
/* Ask the browser to keep Echelon's data (so Chrome won't clear it when space is low) and warn when storage is getting full. */
async function storageCheck(quiet){
  let line = '';
  try {
    const kept = navigator.storage?.persisted ? await navigator.storage.persisted() || await navigator.storage.persist() : false;
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    const mb = n => (n / 1048576).toFixed(n > 1048576 * 100 ? 0 : 1) + ' MB';
    if (est) { const pct = est.quota ? est.usage / est.quota : 0; line = `Storage used: ${mb(est.usage || 0)}${est.quota ? ` of about ${mb(est.quota)}` : ''}. `;
      if (pct > 0.8) { line += 'Nearly full: save a backup and delete old runs. '; if (!quiet) toast('Echelon storage is over 80% full. Save a backup and delete old runs.'); } }
    line += kept ? 'Protected: the browser won\u2019t clear it to free space.' : 'Not protected yet: the browser may clear it when space is low, so keep backups. Installing Echelon as an app usually protects it.';
  } catch (e) {}
  if ($('storeinfo')) $('storeinfo').textContent = line;
  try { const big = (await runMeta()).filter(r => r.size > 1e5).sort((a, b) => b.size - a.size).slice(0, 8), tot = (await runMeta()).reduce((t, r) => t + (r.size || 0), 0);
    $('storebig').innerHTML = big.length ? `<p class="hint" style="margin:0 0 6px">All projects together: about ${mbText(tot)}.</p>` + big.map(r => `<div class="item"><div>${esc(r.title)}<small>${mbText(r.size)} · ${new Date(r.at).toLocaleDateString()} · ${r.mode === 'work' ? 'Work' : r.mode === 'sum' ? 'Summary' : 'Create'}</small></div><button class="sm" data-delrun="${esc(r.id)}" data-storeref="1">Delete</button></div>`).join('') : '<p class="hint">No large projects.</p>'; } catch (e) {}
  if (quiet) return;
  const t = +ls.get('concordium.lastbackup') || 0, synced = (() => { try { return !!syncCfg().on; } catch (e) { return false; } })();
  if (!synced && (!t || Date.now() - t > 14 * 864e5) && ((await dbAll('docs')).length || (await runMeta()).length)) setTimeout(() => toast(t ? 'Your last backup is over two weeks old. Settings → Save backup file.' : 'Nothing is backed up yet. Settings → Save backup file, or turn on sync.'), 4000);
}
$('backup').onclick = async () => {
  $('backup').disabled = true; $('backupout').innerHTML = '<span class="st">Packing everything up...</span>';
  try {
    const inc = {work: $('bk_work').checked, create: $('bk_create').checked, runs: $('bk_runs').checked, keys: $('bk_keys').checked};
    const settings = {...S}; for (const k of ['k_anthropic', 'k_openai', 'k_perplexity', 'k_gemini']) delete settings[k];
    let sealed = null;
    if (inc.keys) { const pass = $('bk_pass').value; if (pass.length < 8) throw new Error('Type a passphrase of at least 8 characters to include the keys, or untick Include API keys.'); sealed = await keysSealed(pass); }
    const docs = (await dbAll('docs')).filter(d => inc[libOf(d)]);
    const refs = []; for (const r of (await dbAll('refs')).filter(r => inc[libOf(r)])) refs.push({...r, blob: await toData(r.blob)});
    const runs = [];
    if (inc.runs) for (const r of await dbAll('runs')) runs.push(await packRec(r));
    const images = []; for (const x of await dbAll('images')) if (x.kind === 'bank' ? inc[x.lib || 'work'] : inc.work) images.push(await packRec(x));
    const spaces = []; for (const w of (await dbAll('spaces')).filter(w => inc[w.mode])) spaces.push(await packRec(w));
    const data = {app: 'Echelon', version: 2, at: Date.now(), include: inc, settings, sealedKeys: sealed, rules: RULES, folders: FOLDERS, pick: PICK, spend: SPEND, docs, refs, runs, images, spaces};
    const blob = new Blob([JSON.stringify(data)], {type: 'application/json'}), name = `echelon-backup-${new Date().toLocaleDateString('en-CA')}.json`;
    const a = document.createElement('a'); freeURLs('bk'); a.href = objURL('bk', blob); a.download = name; a.textContent = `Download ${name} (${(blob.size / 1048576).toFixed(1)} MB)`;
    a.style.cssText = 'display:inline-flex;align-items:center;min-height:48px;padding:0 16px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);color:var(--ink);text-decoration:none';
    $('backupout').innerHTML = ''; $('backupout').appendChild(a);
    const file = new File([blob], name, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [file]})) { const sb = document.createElement('button'); sb.textContent = 'Share to Drive or email'; sb.onclick = () => navigator.share({files: [file], title: name}).catch(() => {}); $('backupout').appendChild(sb); }
    a.click(); ls.set('concordium.lastbackup', String(Date.now())); showLastBackup();
    toast(`Backup ready: ${docs.length} document(s), ${refs.length} photo(s), ${images.length} saved picture(s) or deck file(s), ${runs.length} run(s)${inc.keys ? ', keys locked with your passphrase' : ''}`);
  } catch (e) { $('backupout').innerHTML = `<span class="bad">Backup failed: ${esc(e.message)}</span>`; }
  $('backup').disabled = false;
};
$('bk_keys').onchange = () => { $('bk_pass').hidden = !$('bk_keys').checked; };
$('restorein').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; const out = $('restoreout');
  let d; try { d = JSON.parse(await f.text()); } catch (err) { out.innerHTML = '<p class="bad">That file is not an Echelon backup.</p>'; return; }
  if (!['Echelon','Auriga','Concordium'].includes(d.app)) { out.innerHTML = '<p class="bad">That file is not an Echelon backup.</p>'; return; }
  const cnt = l => (d.docs || []).filter(x => libOf(x) === l).length;
  out.innerHTML = `<div class="gi" style="margin-top:10px"><p style="margin:0">Backup from ${new Date(d.at).toLocaleString()}</p><p class="hint">${cnt('work')} Work document(s) · ${cnt('create')} Create document(s) · ${(d.refs || []).length} photo(s) · ${(d.runs || []).length} run(s) · ${(d.rules || []).length} rule(s) · ${(d.images || []).length} saved picture(s) or deck file(s)${d.sealedKeys ? ' · includes locked API keys' : d.settings?.k_anthropic || d.settings?.k_openai ? ' · includes API keys (unlocked, from an older version)' : ''}</p>${d.sealedKeys ? '<input type="password" id="rs_pass" placeholder="Passphrase for the keys (leave empty to skip them)" autocomplete="off" style="margin:6px 0">' : ''}<p class="hint">Restoring adds these to what's already here. Items that already exist are replaced by the backup's copy.</p><button class="go" id="dorestore" style="margin-top:4px">Restore</button></div>`;
  $('dorestore').onclick = async () => {
    $('dorestore').disabled = true; $('dorestore').textContent = 'Restoring...';
    try {
      for (const x of d.docs || []) await dbPut('docs', x);
      for (const x of d.refs || []) await dbPut('refs', {...x, blob: await fromData(x.blob)});
      let keys = null;
      if (d.sealedKeys && $('rs_pass')?.value) { try { keys = await keysOpen(d.sealedKeys, $('rs_pass').value); } catch (x) { throw new Error('That passphrase does not unlock the keys. Nothing was restored.'); } }
      const v2 = (d.version || 1) >= 2;
      for (const w of d.spaces || []) await dbPut('spaces', v2 ? await unpackRec(w) : w);
      for (const x of d.images || []) await dbPut('images', await unpackRec(x));
      for (const x of d.runs || []) await dbPut('runs', v2 ? await unpackRec(x) : {...x, files: await Promise.all((x.files || []).map(async fl => ({...fl, blob: new Blob([await fromData(fl.blob)], {type: fl.type || ''})})))});
      for (const r of d.rules || []) if (!RULES.some(x => x.text === r.text)) RULES.push(r);
      for (const m of ['work', 'create']) { FOLDERS[m] = [...new Set([...(FOLDERS[m] || []), ...((d.folders || {})[m] || [])])]; }
      for (const [k, v] of Object.entries(d.spend || {})) { const cur = SPEND[k]; if (!cur || (v.runs || 0) > (cur.runs || 0)) SPEND[k] = v; }
      const keep = {k_anthropic: S.k_anthropic, k_openai: S.k_openai, k_perplexity: S.k_perplexity, k_gemini: S.k_gemini};
      S = {...S, ...(d.settings || {})}; for (const k of Object.keys(keep)) if (!d.settings?.[k]) S[k] = keep[k];
      if (keys) for (const [k, v] of Object.entries(keys)) if (v) S[k] = v;
      ls.set('concordium.settings', JSON.stringify(S)); ls.set('concordium.spend', JSON.stringify(SPEND)); saveFolders(); saveRules(); fillSettings();
      $('cap').value = S.cap; $('prices').value = JSON.stringify(price(), null, 1);
      await renderLibrary(); await renderHistory(); renderSpend();
      try { await loadSpaces(); renderSpaceSelect(); } catch (x) {}
      try { MASTER = (await dbAll('images')).find(x => x.kind === 'master') || MASTER; renderMaster(); } catch (x) {}
      const got = {docs: (await dbAll('docs')).length, runs: (await dbAll('runs')).length, images: (await dbAll('images')).length};
      const short = (d.docs || []).length > got.docs || (d.runs || []).length > got.runs || (d.images || []).length > got.images;
      out.innerHTML = short ? `<p class="bad">Restored, but fewer items are here than the backup holds (${got.docs} documents, ${got.runs} runs, ${got.images} pictures). Storage may be full.</p>` : `<p class="ok">Restored and checked: ${(d.docs || []).length} document(s), ${(d.runs || []).length} run(s), ${(d.images || []).length} picture(s)${keys ? ', API keys unlocked' : d.sealedKeys ? ' (keys skipped)' : ''}.</p>`; toast('Backup restored');
    } catch (err) { out.innerHTML = `<p class="bad">Restore failed: ${esc(err.message)}</p>`; }
  };
  e.target.value = '';
};
$('savecap').onclick = () => { S.cap = Math.max(0, +$('cap').value || 0); ls.set('concordium.settings', JSON.stringify(S)); toast(S.cap ? `Runs stop above $${S.cap.toFixed(2)}` : 'No spending cap'); };
$('saveprices').onclick = () => { try { const j = JSON.parse($('prices').value); S.prices = JSON.stringify(j); ls.set('concordium.settings', JSON.stringify(S)); toast('Prices saved'); } catch (e) { toast('That is not valid JSON'); } };
$('resetprices').onclick = () => { S.prices = ''; ls.set('concordium.settings', JSON.stringify(S)); $('prices').value = JSON.stringify(PRICE_DEFAULTS, null, 1); toast('Default prices restored'); };
$('resetspend').onclick = () => { SPEND = {}; ls.set('concordium.spend', '{}'); renderSpend(); toast('Spending history cleared'); };
$('cap').value = S.cap; $('prices').value = JSON.stringify(price(), null, 1); showLastBackup(); renderSpend(); setTimeout(storageCheck, 2500);


