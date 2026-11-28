/* Echelon: Workspaces and standing agents: workspaces, revision watcher, regulatory checker, app image sets and deck redesign.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- workspaces: standing agents that remember a project, and run a list of tasks ---------- */
const SPECIALISTS = [['researcher', 'Researcher', 'Where to look and what to trust, e.g. "prefer Boeing and Transport Canada sources"'],
  ['writer', 'Writer', 'Tone, terms and level, e.g. "first officers new to the MAX; use FCOM terms"'],
  ['designer', 'Designer', 'Decks and pictures, e.g. "cutaway drawings, navy and teal, few words per slide"'],
  ['reviewer', 'Reviewer', 'What to always check, e.g. "every limit matches the FCOM"'],
  ['builder', 'Builder', 'Apps and sites, e.g. "big buttons, works offline"']];
let SPACES = [], QUEUE_STOP = false, QUEUE_RUNNING = false;
const curSpace = () => SPACES.find(w => w.id === $('wsel').value) || null;
async function loadSpaces(){ try { SPACES = (await dbAll('spaces')).sort((a, b) => (b.updated || 0) - (a.updated || 0)); } catch (e) { SPACES = []; } renderSpaceSelect(); }
function renderSpaceSelect(){
  const sel = $('wsel'); if (!sel) return; const want = (sel.value && sel.value !== '__new') ? sel.value : (ls.get('concordium.ws.' + MODE) || '');
  const list = SPACES.filter(w => w.mode === MODE);
  sel.innerHTML = '<option value="">None</option>' + list.map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('') + '<option value="__new">+ New workspace</option><option value="__import">Import a workspace…</option>';
  sel.value = list.some(w => w.id === want) ? want : ''; wsInfo();
  if (!$('wscard').hidden) { const w = curSpace(); if (w) renderSpace(); else $('wscard').hidden = true; }
}
function wsInfo(){
  const w = curSpace(), q = w ? w.queue.filter(x => x.status !== 'done').length : 0;
  $('wsinfo').textContent = w ? `${w.memory.length} thing(s) remembered · ${w.runs.length} run(s)${q ? ` · ${q} task(s) in its list` : ''}` : 'Optional. A workspace remembers its brief, style, specialist notes and everything it has made, and can run a list of tasks one after another.';
  $('wsman').hidden = !w;
}
async function saveSpace(w){ w.updated = Date.now(); await dbPut('spaces', w); const i = SPACES.findIndex(x => x.id === w.id); if (i >= 0) SPACES[i] = w; else SPACES.unshift(w); wsInfo(); }
// import a shared workspace file: it arrives as a new workspace (new ids), so nothing already here is overwritten
async function importSpace(f){
  let d; try { d = JSON.parse(await f.text()); } catch (e) { return toast('That file is not an Echelon workspace'); }
  if (d.app !== 'Echelon' || d.kind !== 'workspace' || !d.workspace) return toast('That file is not an Echelon workspace');
  const w = await unpackRec(d.workspace), idMap = {};
  for (const r of d.runs || []) { const x = await unpackRec(r), nid = uid(); idMap[x.id] = nid; await dbPut('runs', {...x, id: nid, space: undefined}); }
  const nw = {...w, id: uid(), mode: w.mode === 'work' ? 'work' : 'create', name: SPACES.some(x => x.name === w.name && x.mode === w.mode) ? w.name + ' (imported)' : w.name,
    runs: (w.runs || []).map(id => idMap[id]).filter(Boolean), memory: (w.memory || []).map(m => ({...m, id: uid(), run: idMap[m.run] || null})), queue: (w.queue || []).map(q => ({...q, status: q.status === 'done' ? 'done' : 'waiting'})), agents: w.agents || {}, created: Date.now()};
  for (const [o, n] of Object.entries(idMap)) { const r = (await dbAll('runs')).find(x => x.id === n); if (r) { r.space = nw.id; await dbPut('runs', r); } }
  await saveSpace(nw);
  if (nw.mode !== MODE) { toast(`Imported "${nw.name}" into ${nw.mode === 'work' ? 'Work' : 'Create'}. Switch there to use it.`); renderSpaceSelect(); return; }
  renderSpaceSelect(); $('wsel').value = nw.id; ls.set('concordium.ws.' + MODE, nw.id); wsInfo(); renderSpace(); renderHistory();
  toast(`Imported "${nw.name}"${(d.runs || []).length ? ` with ${(d.runs || []).length} run(s)` : ''}`);
}
$('wsel').onchange = async () => {
  if ($('wsel').value === '__import') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => { if (inp.files[0]) importSpace(inp.files[0]); }; renderSpaceSelect(); inp.click(); return;
  }
  if ($('wsel').value === '__new') {
    const w = {id: uid(), mode: MODE, name: MODE === 'work' ? 'New course' : 'New project', brief: '', style: '', agents: {}, memory: [], runs: [], queue: [], learn: true, created: Date.now()};
    await saveSpace(w); renderSpaceSelect(); $('wsel').value = w.id; ls.set('concordium.ws.' + MODE, w.id); wsInfo(); renderSpace(true); return;
  }
  ls.set('concordium.ws.' + MODE, $('wsel').value); wsInfo(); if (!$('wscard').hidden && curSpace()) renderSpace(); else $('wscard').hidden = true;
};
$('wsman').onclick = () => { if ($('wscard').hidden) renderSpace(); else $('wscard').hidden = true; };
// what every agent in a run is told about the workspace
function spaceRules(w){
  if (!w) return '';
  const notes = SPECIALISTS.filter(([k]) => (w.agents?.[k] || '').trim()).map(([k, n]) => `- ${n}: ${w.agents[k].trim()}`).join('\n');
  let mem = ''; for (const m of [...w.memory].reverse()) { const line = `- ${new Date(m.at).toLocaleDateString('en-CA')} "${m.title}": ${m.text}\n`; if (mem.length + line.length > 5000) break; mem = line + mem; }
  return `\n\nWORKSPACE "${w.name}" - this run is part of an ongoing project; keep everything consistent with it.\n` + (w.brief ? `BRIEF: ${w.brief}\n` : '') + (w.style ? `STYLE AND TONE: ${w.style}\n` : '') +
    (notes ? `STANDING NOTES FOR EACH SPECIALIST (follow the one for your role):\n${notes}\n` : '') + (mem ? `ALREADY MADE IN THIS WORKSPACE (build on it, reuse its terms and style, don't repeat it unless asked):\n${mem}` : '');
}
// the librarian writes down what each run made, so the next one builds on it
async function spaceLearn(wsId, run, content){
  const w = SPACES.find(x => x.id === wsId); if (!w) return;
  w.runs = [...new Set([...(w.runs || []), run.id])];
  if (w.learn !== false) {
    try {
      const text = await claude('You are the librarian for an ongoing project. Summarise what this run produced in 2-4 short bullet points a future run needs to stay consistent: what it covers, its structure (e.g. slide or section titles), key terms or decisions, and anything it left for later. Plain text, no preamble, under 90 words.',
        `RUN TITLE: ${run.title}\nREQUEST: ${run.goal}\nOUTPUT: ${run.otype}\n\nCONTENT (start):\n${String(content || '').slice(0, 9000)}`, {model: S.m_fast, max: 700, mock: `- Demo: made "${run.title}" (${run.otype}).`});
      w.memory.push({id: uid(), at: Date.now(), run: run.id, title: run.title, text: text.trim().replace(/\n+/g, ' ').slice(0, 900)});
      log('Library', '', `Workspace "${esc(w.name)}" remembers what this run made`, 'ok');
    } catch (e) { log('Library', '', 'Couldn\'t update the workspace memory: ' + esc(e.message.slice(0, 100)), 'err'); }
  }
  await saveSpace(w); if (!$('wscard').hidden && curSpace()?.id === w.id) renderSpace();
}
function renderSpace(focusName){
  const w = curSpace(); if (!w) return; const card = $('wscard'); card.hidden = false;
  const outs = (OUTPUTS[w.mode] || []).filter(([v]) => !['improve', 'restyle', 'rebuild', 'redesign', 'tomaster', 'ask', 'council'].includes(v));
  card.innerHTML = `<div class="dir"><h2 style="margin:0">Workspace</h2><button id="ws_close" style="width:auto;min-height:36px">Close</button></div>
    <label class="f" for="ws_name">Name</label><input type="text" id="ws_name" value="${esc(w.name)}">
    <label class="f" for="ws_brief">Brief: what it's for, who it's for</label><textarea id="ws_brief" rows="3" placeholder="e.g. 737 MAX ground school for new-hire first officers, Days 1-20">${esc(w.brief)}</textarea>
    <label class="f" for="ws_style">Style and tone</label><textarea id="ws_style" rows="2" placeholder="e.g. Course | Topic titles, plain language, one idea per slide">${esc(w.style)}</textarea>
    <details style="margin-top:10px"><summary>Specialist agents (standing notes each one follows)</summary>${SPECIALISTS.map(([k, n, ph]) => `<label class="f" for="ws_a_${k}">${n}</label><textarea id="ws_a_${k}" rows="2" placeholder="${esc(ph)}">${esc(w.agents?.[k] || '')}</textarea>`).join('')}</details>
    <label class="chk"><input type="checkbox" id="ws_learn"${w.learn !== false ? ' checked' : ''}> <span>Remember what each run makes (a quick summary, well under 1¢)</span></label>
    <h3 style="margin:14px 0 6px">Remembered (${w.memory.length})</h3>${w.memory.length ? [...w.memory].reverse().slice(0, 30).map(m => `<div class="gi" style="padding:8px 10px"><b>${esc(m.title)}</b> <span class="hint">${new Date(m.at).toLocaleDateString()}</span><br><span class="hint">${esc(m.text)}</span> <button data-wsforget="${esc(m.id)}" style="min-height:30px;width:auto;padding:0 10px;margin-top:4px">Forget</button></div>`).join('') : '<p class="hint">Nothing yet. Runs made in this workspace are summarised here and every new run reads them.</p>'}
    <h3 style="margin:14px 0 6px">Task list</h3>${w.queue.length ? w.queue.map((q, i) => `<div class="gi" style="padding:8px 10px"><b>${i + 1}.</b> ${esc(q.goal)} <span class="hint">· ${esc((outs.find(o => o[0] === q.otype) || [q.otype, q.otype])[1])}${q.otype === 'pptx' ? ' · ' + esc(q.n || 10) + ' slides' : ''} · <span class="${q.status === 'done' ? 'ok' : q.status === 'stopped' ? 'bad' : ''}">${q.status === 'done' ? 'done' : q.status === 'running' ? 'running' : q.status === 'stopped' ? 'stopped' : 'waiting'}</span></span> <button data-wsdrop="${i}" style="min-height:30px;width:auto;padding:0 10px">Remove</button></div>`).join('') : '<p class="hint">Add tasks and Echelon runs them one after another, each one building on the last. Approval screens are skipped and your cost cap applies to each run. Keep this page open.</p>'}
    <textarea id="ws_qgoal" rows="2" placeholder="e.g. Day 14 deck: FMC VNAV descent planning"></textarea>
    <div class="btns" style="margin-top:6px"><select id="ws_qtype" style="flex:1">${outs.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select><input type="number" id="ws_qn" value="10" min="3" max="60" style="width:80px" aria-label="Slides"><button id="ws_qadd" style="width:auto">Add</button></div>
    <div class="btns" style="margin-top:8px"><button class="go" id="ws_run" style="margin-top:0;width:auto;flex:1"${w.queue.some(q => q.status !== 'done') ? '' : ' disabled'}>${QUEUE_RUNNING ? 'Stop after this task' : 'Run the list'}</button><button id="ws_clear" style="width:auto">Clear done</button></div>
    <p class="hint" id="ws_qest"></p>
    <details style="margin-top:10px"><summary>Share this workspace</summary><p class="hint">Saves one file with the brief, style, specialist notes, memory and task list, so a colleague can import it (workspace menu → Import a workspace). Nothing else from your device is included.${w.mode === 'work' ? ' <span class="lock">Work workspace:</span> share it only where WestJet policy allows.' : ''}</p>
      <label class="chk"><input type="checkbox" id="ws_xruns"> <span>Include the ${w.runs.length} run(s) it made (decks, files and pictures; can be large)</span></label><button id="ws_export" style="width:auto">Save workspace file</button><div class="btns" id="ws_xout"></div></details>
    <details style="margin-top:10px"><summary>Delete this workspace</summary><p class="hint">Removes the workspace, its notes and memory. Runs it made stay in your history.</p><button id="ws_del" style="width:auto">Delete workspace</button></details>`;
  const field = (id, fn) => { $(id).onchange = async () => { fn($(id)); await saveSpace(w); if (id === 'ws_name') renderSpaceSelect(); }; };
  field('ws_name', e => w.name = e.value.trim() || 'Untitled'); field('ws_brief', e => w.brief = e.value.trim()); field('ws_style', e => w.style = e.value.trim()); field('ws_learn', e => w.learn = e.checked);
  SPECIALISTS.forEach(([k]) => field('ws_a_' + k, e => { w.agents = {...(w.agents || {}), [k]: e.value.trim()}; }));
  $('ws_close').onclick = () => { card.hidden = true; };
  card.querySelectorAll('[data-wsforget]').forEach(b => b.onclick = async () => { w.memory = w.memory.filter(m => m.id !== b.dataset.wsforget); await saveSpace(w); renderSpace(); });
  card.querySelectorAll('[data-wsdrop]').forEach(b => b.onclick = async () => { const i = +b.dataset.wsdrop; if (w.queue[i]?.status === 'running') return toast('That task is running'); w.queue.splice(i, 1); await saveSpace(w); renderSpace(); });
  $('ws_qadd').onclick = async () => { const g = $('ws_qgoal').value.trim(); if (!g) return toast('Describe the task first'); w.queue.push({goal: g, otype: $('ws_qtype').value, n: Math.min(60, Math.max(3, +$('ws_qn').value || 10)), status: 'waiting'}); await saveSpace(w); renderSpace(); };
  $('ws_qtype').onchange = () => { $('ws_qn').hidden = $('ws_qtype').value !== 'pptx'; }; $('ws_qtype').onchange();
  $('ws_clear').onclick = async () => { w.queue = w.queue.filter(q => q.status !== 'done'); await saveSpace(w); renderSpace(); };
  $('ws_run').onclick = () => { if (QUEUE_RUNNING) { QUEUE_STOP = true; $('ws_run').textContent = 'Stopping after this task...'; $('ws_run').disabled = true; } else runQueue(w.id); };
  $('ws_del').onclick = async () => { if (QUEUE_RUNNING) return toast('Stop the task list first'); await dbDel('spaces', w.id); SPACES = SPACES.filter(x => x.id !== w.id); card.hidden = true; $('wsel').value = ''; ls.set('concordium.ws.' + MODE, ''); renderSpaceSelect(); toast('Workspace deleted'); };
  $('ws_export').onclick = async () => {
    $('ws_export').disabled = true;
    try {
      const runs = []; if ($('ws_xruns').checked) for (const r of await dbAll('runs')) if (w.runs.includes(r.id)) runs.push(await packRec(r));
      const data = {app: 'Echelon', kind: 'workspace', version: 1, at: Date.now(), workspace: await packRec({...w, queue: w.queue.map(q => ({...q, status: q.status === 'running' ? 'waiting' : q.status}))}), runs};
      const blob = new Blob([JSON.stringify(data)], {type: 'application/json'}), name = fileName('workspace ' + w.name, 'json'), a = document.createElement('a');
      freeURLs('wsx'); a.href = objURL('wsx', blob); a.download = name; a.textContent = `Download ${name} (${mbText(blob.size)})`; a.className = 'sm';
      $('ws_xout').innerHTML = ''; $('ws_xout').appendChild(a);
      const file = new File([blob], name, {type: 'application/json'});
      if (navigator.canShare && navigator.canShare({files: [file]})) { const sb = document.createElement('button'); sb.className = 'sm'; sb.textContent = 'Share'; sb.onclick = () => navigator.share({files: [file], title: name}).catch(() => {}); $('ws_xout').appendChild(sb); }
      a.click(); toast(`Workspace saved${runs.length ? ` with ${runs.length} run(s)` : ''}`);
    } catch (e) { toast('Could not save the workspace: ' + e.message); }
    $('ws_export').disabled = false;
  };
  const left = w.queue.filter(q => q.status !== 'done'); if (left.length) $('ws_qest').textContent = `${left.length} task(s) to run. Roughly ${money(left.reduce((t, q) => t + estimate({steps: [{agent: 'perplexity', team: 'research'}, {agent: 'claude', team: 'writing'}, {agent: 'claude', team: 'instructional_design'}]}, q.otype), 0))} in all, before images.`;
  if (focusName) { $('ws_name').focus(); $('ws_name').select(); }
}
// run the list: one task after another, each reading the workspace memory the previous one added
async function runQueue(wsId){
  const w = SPACES.find(x => x.id === wsId); if (!w || QUEUE_RUNNING) return;
  if (RUNNING || $('runbtn').disabled) return toast('Wait for the current run to finish');
  QUEUE_RUNNING = true; QUEUE_STOP = false; renderSpace();
  try {
    for (const q of w.queue) {
      if (q.status === 'done') continue; if (QUEUE_STOP) break;
      q.status = 'running'; await saveSpace(w); renderSpace();
      const run = await startRun({goal: q.goal, mode: w.mode, otype: q.otype, n: q.n || 10, project: w.mode === 'work' ? w.name : '', outside: false, useLib: w.mode === 'work' || $('approved').checked,
        folders: [...pickedFolders(w.mode)], gates: false, demo: $('demo').checked, narrate: false, sugOnly: false, space: w.id, fromList: true});
      const fresh = SPACES.find(x => x.id === wsId) || w; const item = fresh.queue.find(x => x.goal === q.goal && x.status === 'running') || q;
      item.status = run ? 'done' : 'stopped'; if (run) item.run = run.id; await saveSpace(fresh); Object.assign(w, fresh); renderSpace();
      if (!run) { toast('The task list stopped: a task didn\'t finish. Fix it, then tap Run the list to carry on.'); break; }
    }
  } finally { QUEUE_RUNNING = false; QUEUE_STOP = false; if (curSpace()?.id === wsId) renderSpace(); }
}

loadSpaces();
/* ---------- phase 2 agents: the revision watcher and the regulatory checker ---------- */
// The watcher itself is a weekly scheduled Claude task in the cloud. It checks the CARs for new amendments and publishes
// watch/cars.json next to Echelon. Echelon reads that file and matches it against your own decks, documents and workspaces on this device.
let WATCH = null;
const WATCH_URL = () => (location.hostname.endsWith('github.io') ? location.href.replace(/[^/]*$/, '') : HOSTED) + 'watch/cars.json';
const secRx = s => new RegExp('(^|[^0-9.])' + String(s).replace(/[.]/g, '\\.') + '(?![0-9])');
async function watchLoad(){
  try { const r = await fetch(WATCH_URL() + '?t=' + Date.now(), {cache: 'no-store'}); if (!r.ok) return; WATCH = await r.json(); } catch (e) { return; }
  renderWatch();
}
// everything on this device that mentions the changed sections
async function watchAffected(ch){
  const secs = (ch.sections || []).filter(Boolean); if (!secs.length) return [];
  const hit = t => { const s = String(t || ''); return secs.filter(x => secRx(x).test(s)); }, out = [];
  for (const r of await dbAll('runs')) {
    const text = [r.title, r.md, typeof r.spec === 'string' ? r.spec : JSON.stringify(r.spec || ''), ...Object.values(r.results || {}).map(x => x.text || ''), (r.sources || []).join(' ')].join('\n');
    const m = hit(text); if (m.length) out.push({kind: 'run', id: r.id, title: r.title, mode: r.mode, otype: r.otype, space: r.space, secs: m});
  }
  for (const d of await dbAll('docs')) { if (isWeb(d)) continue; const m = hit((d.passages || []).map(p => p.text).join('\n')); if (m.length) out.push({kind: 'doc', id: d.id, title: d.title || d.name, mode: libOf(d), secs: m}); }
  for (const w of await dbAll('spaces')) { const m = hit([w.brief, w.style, ...(w.memory || []).map(x => x.text)].join('\n')); if (m.length) out.push({kind: 'space', id: w.id, title: w.name, mode: w.mode, secs: m}); }
  return out;
}
const watchSeen = () => JSON.parse(ls.get('concordium.watchseen') || '[]');
async function renderWatch(){
  const box = $('watchbox'), card = $('watchcard'); if (!WATCH) { if (box) box.innerHTML = '<p class="hint">No report yet. The watcher publishes its first one after its weekly check.</p>'; return; }
  const seen = new Set(watchSeen()), news = (WATCH.changes || []).filter(c => !c.baseline && !seen.has(c.id + '@' + c.date));
  const head = `<p class="hint" style="margin:0">CARs current to ${esc(WATCH.current_to || '?')}, last amended ${esc(WATCH.last_amended || '?')}. Checked ${WATCH.checked ? new Date(WATCH.checked).toLocaleDateString() : '?'}.</p>`;
  const list = async items => (await Promise.all(items.map(async c => { const aff = await watchAffected(c);
    return `<div class="gi" style="padding:10px"><b>${esc(c.id)}</b> <span class="hint">in force ${esc(c.date || '')}</span><br>${esc(c.summary || 'No summary yet.')}<br><span class="hint">Sections: ${esc((c.sections || []).join(', ') || 'not listed')}${c.url ? ` · <a href="${esc(safeURL(c.url))}" target="_blank" rel="noopener">source</a>` : ''}</span>` +
      (aff.length ? `<p style="margin:8px 0 4px"><b>${aff.length} of your item(s) mention these sections:</b></p>` + aff.map(a => `<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="flex:1">${a.kind === 'run' ? 'Project' : a.kind === 'doc' ? 'Library document' : 'Workspace'}: ${esc(a.title || '')} <span class="hint">(${esc(a.secs.join(', '))})</span></span>${a.kind === 'run' ? `<button data-wdraft="${esc(c.id + '@' + c.date)}|${esc(a.id)}" style="width:auto;min-height:36px">Draft update</button>` : ''}</div>`).join('') : '<p class="hint" style="margin:6px 0 0">Nothing on this device mentions these sections.</p>') + '</div>'; }))).join('');
  if (box) box.innerHTML = head + ((WATCH.changes || []).filter(c => !c.baseline).length ? await list((WATCH.changes || []).filter(c => !c.baseline).slice(-10).reverse()) : '<p class="hint">No amendments since the watcher started.</p>');
  if (card) {
    card.hidden = !news.length;
    if (news.length) card.innerHTML = `<div class="dir"><h2 style="margin:0">Revision watcher</h2><span class="pill">${news.length} new</span></div>${head}${await list(news)}<div class="btns"><button id="w_seen" style="width:auto">Mark as seen</button></div>`;
    if ($('w_seen')) $('w_seen').onclick = () => { ls.set('concordium.watchseen', JSON.stringify([...seen, ...news.map(c => c.id + '@' + c.date)])); renderWatch(); };
  }
  document.querySelectorAll('[data-wdraft]').forEach(b => b.onclick = () => watchDraft(...b.dataset.wdraft.split('|')));
}
// draft an updated version of a project for an amendment, in the same section, workspace and output type
async function watchDraft(key, runId){
  const ch = (WATCH.changes || []).find(c => c.id + '@' + c.date === key), r = (await dbAll('runs')).find(x => x.id === runId); if (!ch || !r) return;
  if (RUNNING || $('runbtn').disabled) return toast('Wait for the current run to finish');
  if ((r.mode || 'create') !== MODE) document.querySelector(`nav button[data-tab=${r.mode === 'work' ? 'work' : 'create'}]`)?.click(); else document.querySelector(`nav button[data-tab=${MODE}]`)?.click();
  const goal = `Update "${r.title}" for CARs amendment ${ch.id} (in force ${ch.date}). What changed: ${String(ch.summary || 'see the amendment').replace(/\.\s*$/, '')}. Affected sections: ${(ch.sections || []).join(', ')}. Keep everything else as it was, change only what the amendment affects, and list every change you made at the end.\n\nORIGINAL REQUEST: ${r.goal}`;
  $('goal').value = goal; $('goal').dataset.touched = '1';
  if ([...$('otype').options].some(o => o.value === r.otype)) { $('otype').value = r.otype; outChanged(); }
  if (r.space && [...$('wsel').options].some(o => o.value === r.space)) { $('wsel').value = r.space; wsInfo(); }
  $('goal').scrollIntoView({behavior: 'smooth'}); toast('The update is ready to run: check the folders and tap Run Echelon');
}

/* the regulatory checker: every CARs reference in a result, checked against the current regulations */
async function regCheck(run){
  const out = $('regout'); const text = [run.md, typeof run.spec === 'string' ? run.spec : JSON.stringify(run.spec || ''), ...Object.values(run.results || {}).map(x => x.text || '')].join('\n').slice(0, 60000);
  if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { out.innerHTML = '<p class="bad">Add your Claude key in Settings first.</p>'; return; }
  out.innerHTML = '<p class="st">Finding the regulatory statements...</p>'; resetCost(); CUR_RULES = rulesFor('web'); const before = RUNCOST.total;
  const demo = JSON.stringify({claims: [{section: '705.106', claim: 'Demo: flight attendant ratio of 1 per 40 passengers.'}]});
  let claims; try { claims = (jsonOf(await claude('You pick out every statement in training material that states or depends on a Canadian Aviation Regulation (CARs) requirement: limits, ratios, times, duties, qualifications. For each, give the CARs section it relies on (e.g. 705.106 or 602.14(2)) if stated or clearly implied. Return ONLY JSON: {"claims": [{"section": "...", "claim": "the statement, quoted or closely paraphrased"}]}. At most 15, most important first. If there are none, return {"claims": []}.', text, {model: S.m_fast, max: 3000, mock: demo})).claims || []).filter(c => c.claim).slice(0, 15); }
  catch (e) { out.innerHTML = `<p class="bad">Couldn't read the material: ${esc(e.message)}</p>`; return; }
  if (!claims.length) { out.innerHTML = '<p class="hint">No statements that depend on the CARs were found.</p>'; return; }
  out.innerHTML = `<p class="hint">${claims.length} statement(s) to check against the current CARs. About ${money(claims.length * 0.04)}.</p><div class="btns"><button class="go" id="reg_go" style="margin-top:0;width:auto;flex:1">Check them</button></div>`;
  $('reg_go').onclick = async () => {
    $('reg_go').disabled = true; const rows = [];
    for (const [i, c] of claims.entries()) {
      out.querySelector('.hint').textContent = `Checking ${i + 1} of ${claims.length}: ${c.section || 'no section given'}...`;
      const demoV = JSON.stringify({verdict: 'matches', quote: 'Demo quote from the CARs.', url: 'https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/', note: 'Demo.'});
      try {
        const v = jsonOf(await claude('You check one statement from pilot training material against the CURRENT Canadian Aviation Regulations on laws-lois.justice.gc.ca (and the CAR Standards on tc.canada.ca if the regulation points there). Find the section, read it, and compare. Return ONLY JSON: {"verdict": "matches" | "conflicts" | "partly" | "not found", "quote": "the deciding words from the regulation, under 40 words", "url": "the page you read", "note": "one sentence: what differs, or why it matches"}.',
          `SECTION: ${c.section || 'not given; find the right one'}\nSTATEMENT: ${c.claim}`, {web: true, domains: ['laws-lois.justice.gc.ca', 'tc.canada.ca'], max: 2500, fetchTokens: 15000, mock: demoV}));
        rows.push({...c, ...v});
      } catch (e) { rows.push({...c, verdict: 'not checked', note: e.message.slice(0, 120)}); }
    }
    const icon = v => ({matches: '✓', conflicts: '✗', partly: '!', 'not found': '?'})[v] || '?', cls = v => v === 'matches' ? 'ok' : v === 'conflicts' || v === 'partly' ? 'bad' : 'hint';
    const bad = rows.filter(x => x.verdict === 'conflicts' || x.verdict === 'partly').length, okN = rows.filter(x => x.verdict === 'matches').length, unk = rows.length - bad - okN;
    const head = bad ? `${bad} statement(s) need attention${unk ? `, ${unk} could not be confirmed` : ''}` : unk ? `${okN} of ${rows.length} confirmed; ${unk} could not be found or checked, so check those yourself` : `All ${rows.length} statement(s) match the current CARs`;
    out.innerHTML = `<p class="${bad || unk ? 'bad' : 'ok'}" style="margin:0 0 6px"><b>${head}</b> · cost ${money(RUNCOST.total - before)}</p>` +
      rows.map(x => `<div class="gi" style="padding:8px 10px"><span class="${cls(x.verdict)}"><b>${icon(x.verdict)} ${esc(x.verdict)}</b></span> · ${esc(x.section || '')}<br>${esc(x.claim)}<br><span class="hint">${esc(x.note || '')}${x.quote ? ` CARs: "${esc(x.quote)}"` : ''}${x.url ? ` · <a href="${esc(safeURL(x.url))}" target="_blank" rel="noopener">source</a>` : ''}</span></div>`).join('');
    run.regcheck = {at: Date.now(), rows}; await dbPut('runs', run);
  };
}
setTimeout(watchLoad, 1500); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && WATCH) watchLoad(); });

/* ---------- images for an app: drawn in one style, sized and compressed, named, and zipped for its images/ folder ---------- */
const IMGSHAPE = {wide: [1200, 675], square: [800, 800], tall: [800, 1200], icon: [256, 256], thumb: [400, 400], banner: [1600, 500]};
function parseImageList(txt){
  const out = [], seen = new Set();
  for (const raw of String(txt).split('\n')) {
    const line = raw.replace(/^\s*[-*•\d.)]+\s*/, '').trim(); if (!line) continue;
    const m = line.match(/^([A-Za-z0-9][\w .-]{0,40}?)\s*[:–—=]\s*(.+)$/); let name = m ? m[1] : line.split(/\s+/).slice(0, 3).join(' '), desc = m ? m[2] : line;
    let shape = 'wide'; const sm = desc.match(/\((wide|square|tall|icon|thumb|banner)\)\s*$/i); if (sm) { shape = sm[1].toLowerCase(); desc = desc.slice(0, sm.index).trim(); }
    let base = name.toLowerCase().replace(/\.(webp|png|jpe?g)$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image', nm = base, k = 2;
    while (seen.has(nm)) nm = `${base}-${k++}`; seen.add(nm);
    out.push({name: nm, desc, shape});
  }
  return out.slice(0, 24);
}
// resize to the exact shape (cropping to fill) and compress: WebP where the browser can make it, else JPEG
async function packImage(url, shape){
  const [W, H] = IMGSHAPE[shape] || IMGSHAPE.wide, im = await imgLoad(url); if (!im) return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  let d = c.toDataURL('image/webp', 0.82), ext = 'webp'; if (!d.startsWith('data:image/webp')) { d = c.toDataURL('image/jpeg', 0.85); ext = 'jpg'; }
  return {data: d, ext, w: W, h: H, bytes: Math.round((d.length - d.indexOf(',') - 1) * 0.75)};
}
async function appImages(list, style, ws, gates){
  if (!list.length) throw new Error('list the pictures one per line, like "hero: a golden retriever reading a newspaper (wide)"');
  const who = illusMode() === 'gemini' ? 'Gemini' : 'ChatGPT', each = who === 'Gemini' ? price().gemini_image_estimate : price().image_estimate;
  const look = [style, ws?.agents?.designer, ws?.style].filter(Boolean).join('. ');
  if (gates) {
    const picked = await gate(`<h3>Pictures to draw</h3><p class="hint">Style: ${esc(look || 'the illustrator picks one style that suits them all')}. Each is resized and saved as a small WebP file.</p>` +
      list.map((x, i) => `<div class="gi"><label><input type="checkbox" id="ai_c${i}" checked><span><b>images/${esc(x.name)}</b> · ${esc(x.shape)} ${IMGSHAPE[x.shape].join('×')}<br><span class="hint">${esc(x.desc)}</span></span></label></div>`).join(''),
      () => list.filter((_, i) => $('ai_c' + i).checked), n => `About ${money(n * each)} for ${n} picture${n === 1 ? '' : 's'}${DEMO ? ' (demo: free)' : ''}`);
    list = picked;
  }
  role('studio', 'app', 'Illustrator', 'live'); log(who, 'images', `Drawing ${list.length} picture(s)${look ? ' in the style: ' + esc(look.slice(0, 120)) : ''}`);
  const done = [], results = {};
  for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(async x => {
    const gen = {wide: 'wide', banner: 'wide', square: 'square', icon: 'square', thumb: 'square', tall: 'tall'}[x.shape];
    const prompt = `Picture for a mobile app: ${x.desc}.${look ? ' Style: ' + look + '.' : ''} Every picture in this set shares one consistent style. No text, letters or watermarks unless asked.${x.shape === 'icon' ? ' Simple, bold, centred, readable at small size.' : ''}`;
    try {
      const out = who === 'Gemini' ? await geminiImages(prompt, 1, [], gen) : await gptImages(prompt, 1, [], gen);
      const p = out[0] && await packImage(out[0], x.shape); if (!p) throw new Error('no picture came back');
      done.push({...x, ...p}); results['img_' + slug(x.name)] = {text: `Shows: ${x.desc}. File: images/${x.name}.${p.ext}`, images: [p.data]};
      log(who, 'images', `images/${esc(x.name)}.${p.ext} · ${p.w}×${p.h} · ${Math.round(p.bytes / 1024)} KB`, 'ok');
    } catch (e) { if (e.cap) throw e; log(who, 'images', `${esc(x.name)} skipped: ${esc(e.message.slice(0, 120))}`, 'err'); }
  }));
  role('studio', 'app', 'Illustrator', 'done'); if (!done.length) throw new Error('no pictures could be drawn');
  done.sort((a, b) => list.findIndex(x => x.name === a.name) - list.findIndex(x => x.name === b.name));
  const guide = `# Pictures for your app\n\n${done.length} picture(s), sized and compressed. Unzip into your app's **images/** folder (or attach the zip in Claude and ask for them to be added to the repository).\n\n| File | Size | Shows |\n|---|---|---|\n` +
    done.map(x => `| images/${x.name}.${x.ext} | ${x.w}×${x.h}, ${Math.round(x.bytes / 1024)} KB | ${x.desc.replace(/\|/g, '/')} |`).join('\n') +
    `\n\n## Use them in the code\n\n${done.map(x => '`<img src="images/' + x.name + '.' + x.ext + '" alt="' + x.desc.replace(/"/g, "'").slice(0, 80) + '" width="' + x.w + '" height="' + x.h + '" loading="lazy">`').join('\n\n')}\n`;
  await lib('zip'); const zip = new JSZip(); done.forEach(x => zip.file(`images/${x.name}.${x.ext}`, x.data.split(',')[1], {base64: true})); zip.file('images/README.md', guide);
  const blob = await zip.generateAsync({type: 'blob'});
  return {guide, results, blob, n: done.length, kb: Math.round(done.reduce((t, x) => t + x.bytes, 0) / 1024)};
}

/* ---------- redesign an existing deck ---------- */
// numbers with units, times, frequencies etc. that must survive a redesign
const factTokens = t => [...new Set((String(t).match(/\d[\d,.:/]*\s?(?:%|°[CF]?|ft|feet|kts?|knots|nm|NM|hrs?|hours|min|minutes|sec|seconds|psi|lbs?|kg|mb|hPa|in\.?|°|degrees|g|L|US gal|ml|V|A)?/g) || []).map(x => x.replace(/[\s,]/g, '').toLowerCase()).filter(x => /\d{2,}|\d[.:/]\d|\d[a-z%°]/.test(x)))];
const REDESIGN_SYS = keep => `You are a senior presentation designer for airline pilot training. Redesign an existing PowerPoint deck so it looks modern, clear and professional, using varied layouts.
${LAYOUT_GUIDE}
RULES:
- This is the approved content. Keep EVERY fact, number, limit, procedure step, memory item, callout and technical term. Never add facts, never drop facts, never change a value.
- ${keep ? 'Keep the wording EXACTLY as written (you may split or merge slides, move text into a better layout, and turn lists into tables, but do not reword).' : 'You may tighten wording for slides, but every number, limit, procedure step, memory item and technical term must stay exactly as written.'}
- Put WARNINGs, CAUTIONs, NOTEs and memory items in "callout" boxes with their exact text. Use "table" for values and limits laid out in rows, "two" for comparisons, "number" for one key figure, "section" for topic changes.
- No more than 6 bullets on a slide: split crowded slides into "(1 of 2)", "(2 of 2)".
- Keep each original image on the slide its content belongs to, by its id (like s3i1). Every original image should be used once.
- Keep each slide's original speaker notes in "notes" (you may add a short line for the instructor after them).
- The first original slide is usually the title slide: use it for "title" and "subtitle", not as a content slide.
- "from": the original slide number(s) each new slide came from.
Return ONLY JSON: {"title": str, "subtitle": str, "slides": [{"layout": str, "title": str, "bullets": [str], ...layout fields, "image": id or null, "art": null or "a new illustration that would help (only if asked)", "notes": str, "from": [n]}], "changes": ["short notes on what you changed and why"]}`;
async function redesignDeck(file, request, {keep = true, art = false, gates = true, mode = 'work'} = {}){
  role('office', 'powerpoint', 'Reader', 'live'); log('Office', 'powerpoint', `Reader opening ${esc(file.name)}`);
  const orig = await parsePptx(file);
  if (!orig.length) throw new Error('No slides were found in that file');
  const nImg = orig.reduce((a, x) => a + x.images.length, 0), nNotes = orig.filter(x => x.notes).length;
  log('Office', 'powerpoint', `${orig.length} slides, ${nImg} picture(s), ${nNotes} with speaker notes`, 'ok'); role('office', 'powerpoint', 'Reader', 'done');
  const results = {};
  orig.forEach(x => x.images.forEach((d, k) => results[`s${x.n}i${k + 1}`] = {text: `original picture ${k + 1} from slide ${x.n}`, images: [d], pick: 0}));
  const deckTxt = orig.map(x => `### Slide ${x.n}${x.title ? ': ' + x.title : ''}\n${x.paras.map(p => '  '.repeat(p.lvl) + '- ' + p.text).join('\n')}${x.tables.length ? '\nTABLE:\n' + x.tables.map(t => t.map(r => '| ' + r.join(' | ') + ' |').join('\n')).join('\n\n') : ''}${x.images.length ? '\nPICTURES: ' + x.images.map((_, k) => `s${x.n}i${k + 1}`).join(', ') : ''}${x.notes ? '\nSPEAKER NOTES: ' + x.notes : ''}`).join('\n\n');
  const origFacts = factTokens(orig.map(x => [x.title, ...x.paras.map(p => p.text), ...x.tables.flat(2)].join(' ')).join(' '));
  const est = tokCost(DIR(), deckTxt.length / 3.5 + 4000, deckTxt.length / 3 + 3000) + (art ? Math.min(6, orig.length) * (S.illus === 'gemini' ? price().gemini_image_estimate : price().image_estimate) : 0);
  log('Director', '', `Estimated cost about ${money(est)}${DEMO ? ' (demo: free)' : ''}`);
  role('office', 'powerpoint', 'Designer', 'live'); log('Office', 'powerpoint', `Designer (Claude) laying out a new design for ${orig.length} slides`);
  const mockSpec = () => ({title: orig[0].title || file.name.replace(/\.pptx$/i, ''), subtitle: orig[0].paras[0]?.text || 'Redesigned by Echelon (demo)', slides: orig.slice(1).flatMap((x, k) => {
    const lay = ['bullets', 'callout', 'two', 'table', 'number', 'image'][k % 6], b = x.paras.map(p => (p.lvl ? '- ' : '') + p.text).slice(0, 6), img = x.images.length ? `s${x.n}i1` : null;
    const base = {title: x.title || `Slide ${x.n}`, bullets: b, image: img, notes: x.notes, from: [x.n]};
    if (lay === 'callout') return [{...base, layout: 'callout', box: {kind: 'warning', text: b[0] || 'Demo warning'}, bullets: b.slice(1)}];
    if (lay === 'two') return [{...base, layout: 'two', left: {heading: 'Left', bullets: b.slice(0, 3)}, right: {heading: 'Right', bullets: b.slice(3)}}];
    if (lay === 'table') return [{...base, layout: 'table', table: x.tables[0] || [['Item', 'Value'], ...b.map(t => [t, '-'])]}];
    if (lay === 'number') return [{...base, layout: 'number', big: (b.join(' ').match(/\d[\d,]*/) || ['1'])[0], label: 'Key figure'}];
    return [{...base, layout: img && lay === 'image' ? 'image' : 'bullets'}];
  }), changes: ['Demo redesign: varied layouts, callouts for warnings']});
  const ask = async extra => jsonOf(await claude(REDESIGN_SYS(keep), `${request ? "OWNER'S REQUEST: " + request + '\n\n' : ''}${art ? 'New illustrations are allowed: add "art" to up to 6 slides with no picture where one would really help.\n\n' : 'Do not add "art".\n\n'}ORIGINAL DECK (${file.name}):\n${deckTxt}${extra || ''}`,
    {model: DIR(), max: 32000, timeout: 600000, mock: JSON.stringify(mockSpec())}));
  let spec = await ask();
  // fact check: every number and limit from the original must still be there
  const missing = sp => { const have = JSON.stringify(sp).replace(/[\s,]/g, '').toLowerCase(); return origFacts.filter(f => !have.includes(f)); };
  role('office', 'powerpoint', 'Designer', 'done'); role('office', 'powerpoint', 'Fact checker', 'live');
  let miss = missing(spec);
  if (miss.length) {
    log('Office', 'powerpoint', `Fact checker: ${miss.length} value(s) from your original are missing (${esc(miss.slice(0, 8).join(', '))}${miss.length > 8 ? '…' : ''}); asking the designer to put them back`, 'err');
    try { const sp2 = await ask(`\n\n=====\nYOUR PREVIOUS DESIGN LEFT OUT THESE VALUES FROM THE ORIGINAL: ${miss.join(', ')}. Return the complete design again with every one of them back where it belongs.`); if (missing(sp2).length < miss.length) { spec = sp2; miss = missing(sp2); } }
    catch (e) { log('Office', 'powerpoint', 'second design attempt failed: ' + esc(e.message), 'err'); }
  }
  log('Office', 'powerpoint', miss.length ? `Fact checker: still missing ${esc(miss.join(', '))}. These are listed in the report for you to check.` : `Fact checker: all ${origFacts.length} values from your original are in the new design`, miss.length ? 'err' : 'ok');
  role('office', 'powerpoint', 'Fact checker', 'done');
  spec.slides = (spec.slides || []).filter(x => x && (x.title || x.bullets?.length || x.box || x.table));
  if (gates) {
    log('Office', 'powerpoint', 'new design ready, waiting for your approval');
    const NAMES = {bullets: 'Bullets', two: 'Two columns', number: 'Key figure', callout: 'Callout box', table: 'Table', image: 'Big picture', section: 'Section divider'};
    const kept = await approveItems(`Approve the new design: ${esc(spec.title || '')}`, spec.slides, x => `${NAMES[x.layout] || 'Bullets'} · ${x.title || '(no title)'}${x.from?.length ? ' · from slide ' + x.from.join(', ') : ''}${x.image ? ' · picture' : ''}${x.art ? ' · new illustration' : ''}`);
    spec.slides = kept;
  }
  if (art) {
    const want = spec.slides.filter(x => x.art && !x.image).slice(0, 6);
    if (want.length) {
      role('chatgpt', 'images', 'Illustrator', 'live'); const MODEI = illusMode();
      for (const [k, x] of want.entries()) {
        log(MODEI === 'gemini' ? 'Gemini' : 'ChatGPT', 'images', `Illustrating "${esc(x.title)}"`);
        const p = `${S.house}\n\nIllustration for a Boeing 737 MAX pilot training slide titled "${x.title}": ${x.art}`;
        try { const im = MODEI === 'gemini' ? await geminiImages(p, 1, []) : await gptImages(p, 1, []); if (im.length) { results['art' + (k + 1)] = {text: x.art, images: im, pick: 0}; x.image = 'art' + (k + 1); if (x.layout === 'bullets' && !(x.bullets || []).length) x.layout = 'image'; } }
        catch (e) { if (e.cap) throw e; log('ChatGPT', 'images', `illustration failed: ${esc(e.message)}`, 'err'); }
      }
      role('chatgpt', 'images', 'Illustrator', 'done');
    }
  }
  const used = new Set(spec.slides.map(x => x.image).filter(Boolean)), unused = Object.keys(results).filter(k => /^s\d+i\d+$/.test(k) && !used.has(k));
  if (unused.length) log('Office', 'powerpoint', `${unused.length} original picture(s) weren't placed: ${esc(unused.join(', '))} (listed in the report)`, 'err');
  const BR = brandFor(mode); if (BR) log('Office', 'powerpoint', `Using your deck design from ${esc(BR.file)}`);
  role('office', 'powerpoint', 'Builder', 'live'); log('Office', 'powerpoint', `Builder creating ${spec.slides.length + 1} slides`);
  const {blob, problems} = await buildDeck(spec, results, {brand: BR});
  role('office', 'powerpoint', 'Builder', 'done'); log('Office', 'powerpoint', 'QA: ' + (problems.length ? esc(problems.join('; ')) : 'all checks passed'), problems.length ? 'err' : 'ok');
  const title = spec.title || file.name.replace(/\.pptx$/i, '');
  const lay = {}; spec.slides.forEach(x => lay[x.layout || 'bullets'] = (lay[x.layout || 'bullets'] || 0) + 1);
  const report = `# ${title}: redesign report\n\nOriginal: ${file.name}, ${orig.length} slides. New deck: ${spec.slides.length + 1} slides (title slide included).\n\n` +
    `## Fact check\n${miss.length ? `**Please check these values:** they're in your original but couldn't be found in the new deck: ${miss.join(', ')}` : `All ${origFacts.length} numbers and values from the original are in the new deck.`}\n\n` +
    `## Layouts used\n${Object.entries(lay).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n\n## What changed\n${(spec.changes || []).map(c => '- ' + c).join('\n') || '- Layout and design only'}\n\n` +
    `## Slide map (new ← original)\n${spec.slides.map((x, k) => `- ${k + 2}. ${x.title || '(untitled)'} ← slide ${(x.from || []).join(', ') || '?'}`).join('\n')}\n` +
    (unused.length ? `\n## Pictures not placed\n${unused.join(', ')}\n` : '') + `\nWording: ${keep ? 'kept exactly' : 'tightened, values kept exactly'}.`;
  return {title, spec, results, blob, report};
}

