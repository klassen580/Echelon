/* Echelon: Agents and Office output: board and log, teams, the Director, PowerPoint decks, master deck, brand kit, image bank and image tools.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- board + log ---------- */
const REVIEW = 'Return the complete improved final version, not a critique. Mark anything safety-critical or that must be checked against official manuals with [VERIFY].';
const SOURCE_RULES = 'APPROVED SOURCES RULE: For any procedure, limitation, system description, callout or number, use ONLY the APPROVED SOURCE EXCERPTS provided, and cite each point in square brackets exactly as the excerpt is labelled, e.g. [FCOM Vol 1 Rev 47, p.12]. Do not fill gaps from general knowledge: if the excerpts don\'t cover something, write [VERIFY - not in approved sources]. Never alter wording of procedures or limitations beyond light formatting.';
const OUTSIDE_RULES = 'OUTSIDE-INFORMATION RULE: The APPROVED SOURCE EXCERPTS are the primary source; cite them in square brackets exactly as labelled, e.g. [FCOM Vol 1 Rev 47, p.12]. You MAY fill gaps with general knowledge or the outside research provided, but EVERY fact that does not come from an approved excerpt must be tagged immediately after it with [UNVERIFIED: <where it came from, e.g. general knowledge, or the web source>]. Never present outside information as approved. If outside information conflicts with an approved excerpt, use the excerpt and note the conflict as [UNVERIFIED: conflicts with approved source].';
const AUDITOR_OUT = ['Source auditor', 'You audit training content that mixes APPROVED SOURCE EXCERPTS with outside information. For every technical claim: if an approved excerpt supports it, make sure it is cited correctly; if not, it MUST carry an [UNVERIFIED: ...] tag - add the tag wherever it is missing and never remove one. Fix wording that drifted from approved sources. Return the complete corrected content, then a short "Audit notes" list including how many claims are unverified.'];
let OUTSIDE = false;
const AUDITOR = ['Source auditor', 'You audit training content against APPROVED SOURCE EXCERPTS. Keep a technical claim only if a cited excerpt supports it, fix wrong citations, correct wording that drifted from the source, and mark anything unsupported as [VERIFY - not in approved sources]. Return the complete corrected content, then a short "Audit notes" list.'];
const ART_DIRECTOR = 'You are the art director for pilot training slides. Turn the task into ONE image-generation prompt. Decide the right kind of picture: a clean cutaway or schematic for systems, an accurate-looking flight-deck or exterior view for orientation, or a simple conceptual scene for human factors. Describe the single main subject and what must be clearly visible, viewpoint and framing, what to leave out, and how the amber accent marks the key item. Use the lesson content so the picture matches what the slide teaches. Follow the HOUSE STYLE exactly. If REFERENCE PHOTOS are provided, keep their layout and proportions and restyle to the house style. Output only the prompt.';
const CRITIC = 'You are a strict image critic for airline training slides. You will see numbered candidate images and the brief. Score each 1-10 on: matches the brief, looks technically plausible (no impossible or duplicated controls, sensible proportions), no text or garbled lettering, follows the house style, reads clearly at slide size. Return ONLY JSON: {"best": index starting at 1, "score": int, "problems": [str], "revised_prompt": str}. revised_prompt fixes the best image\'s problems and is required whenever score < 9.';

const TEAM_SYS = 'You are one specialist on a professional team producing training and creative content. Follow the instructions under YOUR ROLE exactly and return only your work, no preamble.';
const AGENTS = {
  perplexity: {n:'Perplexity', strengths:'current facts, web research with sources', teams:{research:[['Researcher','Research the task on the web. Return a factual brief with key facts, figures, dates and inline citations.'],['Fact checker','Independently verify every claim in the draft with fresh searches. Correct anything wrong, remove anything unsupported, keep citations. ' + REVIEW]]}},
  claude: {n:'Claude', strengths:'writing, reasoning, structuring training content, analysis, reviewing', lib:true, teams:{
    writing:[['Writer','You are a precise professional writer. Produce clear, well-structured content.'],['Editor','You are a demanding editor. Tighten, correct and clarify. ' + REVIEW]],
    instructional_design:[['Instructional designer','You design pilot training material. Define learning objectives, then structure the content into teachable sections with key points, checks of understanding and common errors.'],['Training reviewer','You are a senior training captain reviewing course material for accuracy, clarity and flow. ' + REVIEW]],
    analysis:[['Analyst','You analyse problems step by step and give concrete, reasoned conclusions.'],['Critic','You stress-test the analysis, fix weak reasoning and gaps. ' + REVIEW]]}},
  chatgpt: {n:'ChatGPT', strengths:'image generation: technical illustrations, cutaways, flight-deck and aircraft views, concept scenes (can work from reference photos); brainstorming', teams:{
    images:[['Art director'],['Illustrator'],['Image critic']],
    brainstorm:[['Brainstormer','Generate many varied, creative, practical ideas. Group and rank them.']]}},
  gemini: {n:'Gemini', strengths:'independent second-opinion review from a different AI family, long documents, Google Search research', lib:true, teams:{
    review:[['Independent reviewer','You are an independent reviewer from a different AI company than the authors. Check the material for factual errors, gaps, unclear explanations and anything that could mislead a pilot. ' + REVIEW]],
    research:[['Google researcher','Research the task with Google Search. Return a factual brief with key facts, figures and dates, citing sources.'],['Fact checker','Verify every claim in the draft with fresh searches, correct errors, keep citations. ' + REVIEW]]}},
  office: {n:'Office', strengths:'builds the final PowerPoint deck', teams:{powerpoint:[['Slide planner'],['Builder'],['QA']]}},
  studio: {n:'Studio', strengths:'builds single-file apps and webpages', teams:{app:[['Product planner'],['Developer'],['Code reviewer'],['QA tester']]}},
  trainer: {n:'Trainer', strengths:'builds training kits', teams:{kit:[['Item writer'],['Reviewer'],['QA']]}}
};
const slug = s => s.toLowerCase().replace(/[^a-z]+/g, '-');
const FINAL = {appimages:'studio', rebuild:'studio', restyle:'studio', redesign:'office', tomaster:'office', drill:'trainer', lesson:'trainer', grading:'trainer', debrief:'trainer', pptx:'office', text:'office', app:'studio', improve:'studio', quiz:'trainer', cards:'trainer', scenario:'trainer', cbta:'trainer'};
function drawBoard(only, otype){
  $('agents').innerHTML = Object.entries(AGENTS).filter(([k]) => !['office','studio','trainer'].includes(k) || FINAL[otype] === k).filter(([k]) => !(only && k === 'perplexity') && (k !== 'gemini' || hasGem())).map(([k, a]) => `<div class="agent${only && k === 'perplexity' ? ' off' : ''}"><h3 class="${a.n}">${a.n}</h3>${
    Object.entries(a.teams).map(([t, roles]) => `<div class="team"><b>${t.replace('_', ' ')}</b>${[...roles.map(r => r[0]), ...(a.lib && LIB ? ['Source auditor'] : [])].map(r => `<div class="role" id="r-${k}-${t}-${slug(r)}"><span class="dot"></span>${r}</div>`).join('')}</div>`).join('')}</div>`).join('');
}
const role = (k, t, r, cls) => { const el = $(`r-${k}-${t}-${slug(r)}`); if (el) { el.classList.remove('live', 'done'); if (cls) el.classList.add(cls); } };
function log(who, team, msg, cls = ''){
  const d = document.createElement('div');
  d.innerHTML = `<span class="t">${new Date().toTimeString().slice(0, 5)}</span><span class="tag ${who}">${who}</span> <span class="${cls}">${msg}</span>`;
  $('log').appendChild(d); $('log').scrollTop = 1e6;
}
const stepState = (id, txt, cls) => { const li = $('st-' + id); if (li) { li.querySelector('.s').textContent = txt; li.className = cls || ''; } };
const jsonOf = t => { const m = String(t).match(/\{[\s\S]*\}/); if (!m) throw new Error(String(t).trim() ? 'expected JSON, got: ' + String(t).trim().slice(0, 200) : 'the AI sent back an empty reply' + (LASTSTOP ? ` (stopped: ${LASTSTOP})` : '')); try { return JSON.parse(m[0]); } catch (e) { throw new Error('the AI\'s reply was cut off or malformed' + (LASTSTOP === 'max_tokens' ? ' (it ran out of room)' : '') + ': ' + e.message); } };

/* ---------- teams ---------- */
let LIB = null, USED = new Set(), REFS = [];
async function runTeam(step, context){
  if (step.agent === 'chatgpt' && step.team === 'images') return imageTeam(step, context);
  const a = AGENTS[step.agent]; let roles = a.teams[step.team].map(r => [...r]);
  let sources = '';
  if (a.lib && LIB) {
    const hits = LIB.search(step.task + ' ' + context.slice(0, 600), 6);
    hits.forEach(h => USED.add(LIB.cite(h)));
    sources = hits.map(h => `[${LIB.cite(h)}]\n${h.text}`).join('\n\n');
    log('Library', '', `${hits.length} approved passages for ${step.id}`);
    roles = roles.map(([r, i]) => [r, i + '\n\n' + (OUTSIDE ? OUTSIDE_RULES : SOURCE_RULES)]).concat([OUTSIDE ? AUDITOR_OUT : AUDITOR]);
  }
  let work = '';
  for (const [r, inst] of roles) {
    role(step.agent, step.team, r, 'live'); log(a.n, step.team, `${r} working on ${step.id}`);
    let p = `TASK: ${step.task}\n` + (sources ? `\nAPPROVED SOURCE EXCERPTS:\n${sources}\n` : '') + (context ? `\nINPUT FROM OTHER TEAMS:\n${context}\n` : '') + (work ? `\nYOUR TEAMMATE'S DRAFT (you are the ${r}; improve it):\n${work}\n` : '');
    // Claude teams: same system + shared task/sources block for every role, so it is cached; the role brief comes after it
    const shared = `TASK: ${step.task}\n` + (sources ? `\nAPPROVED SOURCE EXCERPTS:\n${sources}\n` : '') + (context ? `\nINPUT FROM OTHER TEAMS:\n${context}\n` : '');
    const rolePart = `YOUR ROLE: ${r}\n${inst}\n` + (work ? `\nYOUR TEAMMATE'S DRAFT (you are the ${r}; improve it and return the full improved version):\n${work}\n` : '');
    work = step.agent === 'gemini' ? await gemini(inst + (OUTSIDE && step.team === 'research' ? ' This is OUTSIDE research for an approved-source training project: tag every fact [UNVERIFIED: <source>].' : ''), p, {web: step.team === 'research', model: S.m_gem_review}) : step.agent === 'perplexity' ? await research(inst + (OUTSIDE ? ' This is OUTSIDE research for an approved-source training project: tag every fact [UNVERIFIED: <source>].' : ''), p) : step.agent === 'chatgpt' ? await gptText(inst, p) : await claude(TEAM_SYS, rolePart, {cache: shared});
    role(step.agent, step.team, r, 'done');
  }
  if (OUTSIDE && (step.agent === 'perplexity' || (step.agent === 'gemini' && step.team === 'research'))) work = 'OUTSIDE RESEARCH - NOT FROM THE APPROVED LIBRARY. Everything below is UNVERIFIED unless confirmed by an approved source.\n\n' + work;
  return {text: work, images: []};
}
async function imageTeam(step, context){
  const bk = step.bank && BANK.find(x => x.id === step.bank);
  if (bk) { role('chatgpt', 'images', 'Illustrator', 'done'); log('ChatGPT', 'images', `${step.id}: using "${esc(bk.title)}" from your image bank (no cost)`, 'ok');
    return {text: `Image for ${step.id} from the image bank: ${bk.title}. Shows: ${bk.title}. Critic notes: none`, images: [bk.data], pick: 0}; }
  const refs = REFS.filter(r => (step.references || []).includes(r.name));
  role('chatgpt', 'images', 'Art director', 'live'); log('ChatGPT', 'images', `Art director briefing ${step.id}${refs.length ? ` from ${refs.length} reference photo(s)` : ''}`);
  const MODE = illusMode(), artist = MODE === 'gemini' ? 'Gemini' : MODE === 'both' ? 'ChatGPT and Gemini' : 'ChatGPT';
  const adText = (i, t, m) => useGptCritic() ? gptText(i, t, m) : gemini(i, t, {model: S.m_gem_review, mock: m});
  let prompt = (await adText(ART_DIRECTOR, `TASK: ${step.task}\n\nHOUSE STYLE: ${S.house}\n${refs.length ? '\nREFERENCE PHOTOS: ' + refs.map(r => r.name).join(', ') + '\n' : ''}${context ? '\nLESSON CONTENT:\n' + context.slice(0, 4000) : ''}`, step.task)).trim() || step.task;
  prompt += '\n\nStyle: ' + S.house;
  role('chatgpt', 'images', 'Art director', 'done');
  let drafts = [], review = {}, bestIdx = 0;
  for (const attempt of [1, 2]) {
    role('chatgpt', 'images', 'Illustrator', 'live');
    const nc = Math.max(1, S.cands);
    log(MODE === 'gemini' ? 'Gemini' : MODE === 'both' ? 'Images' : 'ChatGPT', 'images', `${MODE === 'both' ? 'ChatGPT and Gemini each drawing 1 draft' : 'Illustrator drawing ' + nc + ' draft(s)'} for ${step.id}${attempt === 2 ? ' (redo)' : ''}`);
    const made = MODE === 'gemini' ? await geminiImages(prompt, nc, refs)
      : MODE === 'both' ? (await Promise.all([gptImages(prompt, Math.max(1, nc - 1), refs).catch(e => (log('ChatGPT', 'images', 'ChatGPT draft failed: ' + esc(e.message), 'err'), [])),
                                               geminiImages(prompt, 1, refs).catch(e => (log('Gemini', 'images', 'Gemini draft failed: ' + esc(e.message), 'err'), []))])).flat()
      : await gptImages(prompt, nc, refs);
    if (!made.length) throw new Error('no image returned');
    role('chatgpt', 'images', 'Illustrator', 'done'); role('chatgpt', 'images', 'Image critic', 'live');
    log('ChatGPT', 'images', `Image critic reviewing ${made.length} draft(s)`);
    try {
      const crit = (i, t, im, m) => useGptCritic() ? gptVision(i, t, im, m) : gemini(i, t, {images: im, model: S.m_gem_review, mock: m});
      review = jsonOf(await crit(CRITIC, `BRIEF:\n${prompt}\n\nCandidates 1-${made.length} follow in order.`, made, JSON.stringify({best: 1, score: attempt === 1 ? 8 : 9, problems: ['demo review'], revised_prompt: prompt})));
    } catch (e) { review = {best: 1, score: null, problems: ['review failed: ' + e.message]}; }
    const pick = Math.min(Math.max(+review.best || 1, 1), made.length) - 1;
    drafts.push(...made); bestIdx = drafts.length - made.length + pick;
    role('chatgpt', 'images', 'Image critic', 'done');
    log('ChatGPT', 'images', `critic: draft ${pick + 1} scores ${review.score ?? '?'}/10${(review.problems || []).length ? ' - ' + esc(review.problems.slice(0, 2).join('; ')) : ''}`);
    if (review.score == null || review.score >= S.minscore || attempt === 2) break;
    prompt = review.revised_prompt || prompt;
  }
  return {text: `Image for ${step.id} (critic ${review.score ?? '?'}/10). Shows: ${step.task}. Critic notes: ${(review.problems || []).join('; ') || 'none'}`, images: drafts, pick: bestIdx};
}

/* ---------- director ---------- */
function roster(only){
  return Object.entries(AGENTS).filter(([k]) => !['office','studio','trainer'].includes(k) && !(only && k === 'perplexity') && (k !== 'gemini' || hasGem()))
    .map(([k, a]) => `- "${k}": ${a.strengths}. Teams: ${Object.entries(a.teams).filter(([t]) => !(only && k === 'gemini' && t === 'research')).map(([t, r]) => `${t} (${r.map(x => x[0]).join(' -> ')})`).join('; ')}`).join('\n');
}
async function plan(goal, only, otype, nslides){
  const lib = LIB ? `An APPROVED DOCUMENT LIBRARY is loaded (Claude teams search it automatically):\n${LIB.summary()}\n${OUTSIDE ? 'The library is the primary source. OUTSIDE INFORMATION IS ALLOWED for gaps and background: Perplexity may research, and Claude teams may use general knowledge, but all outside facts get flagged UNVERIFIED automatically. Still build procedures from the library wherever it covers them.' : 'Technical/procedural content must come from Claude teams using the library. ' + (only ? '' : 'Use Perplexity only for non-procedural background, never procedures.')}\n` : '';
  const bank = BANK.length ? `IMAGE BANK (approved images already made; for an image step whose subject matches one, add "bank": "<id>" so it is reused at no cost):\n${BANK.slice(0, 40).map(b => `- ${b.id}: ${b.title}${b.tags ? ' [' + b.tags + ']' : ''}`).join('\n')}\n` : '';
  const refs = REFS.length ? `REFERENCE PHOTOS available for image steps (add "references": [file names] to an image step when a photo shows what it should depict): ${REFS.map(r => r.name).join(', ')}\n` : '';
  const prompt = `GOAL: ${goal}\nOUTPUT: ${OUT_DESC[otype] ? OUT_DESC[otype](nslides) : otype === 'pptx' ? `PowerPoint deck, about ${nslides} slides` : otype === 'app' ? 'A single-file HTML app or webpage. The Studio team builds it automatically at the end, so do NOT plan coding steps. Plan only what it needs first: research, content/copy, data, and any images (ChatGPT images become the app\'s artwork: logos, illustrations, backgrounds). Many apps need 0-2 steps.' : 'Markdown document'}\n\nYOUR AGENTS AND THEIR TEAMS:\n${roster(only)}\n\n${lib}${refs}${bank}\nRules: use Perplexity for current or citable facts; ChatGPT 'images' for each visual (one step per image, 0-6 images; make each image step depend on the Claude step whose content it illustrates; write each image task as exactly what it must show); Claude for writing, structure and analysis.${hasGem() ? ' Add one Gemini "review" step after the main Claude content step(s) for an independent second opinion from a different AI family.' : ''} Independent steps run in parallel. 2-10 steps.\n\nReturn ONLY JSON: {"summary": str, "title": str, "steps": [{"id": "s1", "agent": "claude|perplexity|chatgpt", "team": str, "task": str, "needs": [], "references": []}]}`;
  const mock = JSON.stringify({summary:'Research, structure the lesson, then illustrate it.', title: goal.replace(/^build (a |an )?/i, ''), steps:[
    {id:'s1', agent:'perplexity', team:'research', task:'Research the topic', needs:[]},
    {id:'s2', agent:'claude', team:'instructional_design', task:'Objectives, lesson structure and instructor notes', needs:['s1']},
    {id:'s3', agent:'chatgpt', team:'images', task:'System overview cutaway', needs:['s2']},
    {id:'s4', agent:'chatgpt', team:'images', task:'Flight deck panel close-up', needs:['s2'], references: REFS.slice(0, 1).map(r => r.name)}].concat(hasGem() ? [{id:'s5', agent:'gemini', team:'review', task:'Independent second-opinion review of the lesson', needs:['s2']}] : [])});
  const p = jsonOf(await claude('You are the Director of a team of AI agents. You split work and assign it to the best agent.', prompt, {model: DIR(), mock}));
  const cleanId = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 24);
  if (!Array.isArray(p.steps)) p.steps = [];
  p.steps.forEach((s, i) => { s.id = cleanId(s.id) || 's' + (i + 1); s.needs = (Array.isArray(s.needs) ? s.needs : []).map(cleanId); s.task = String(s.task || ''); });
  const ids = new Set(p.steps.map(s => s.id));
  p.steps.forEach(s => {
    if (only && s.agent === 'perplexity') { s.agent = 'claude'; s.team = 'writing'; s.task = 'Using only the approved library: ' + s.task; }
    if (!AGENTS[s.agent] || ['office','studio','trainer'].includes(s.agent) || (s.agent === 'gemini' && !hasGem())) s.agent = 'claude';
    if (only && s.agent === 'gemini' && s.team === 'research') s.team = 'review';
    if (!AGENTS[s.agent].teams[s.team]) s.team = Object.keys(AGENTS[s.agent].teams)[0];
    s.needs = (s.needs || []).filter(n => ids.has(n) && n !== s.id);
    s.references = (s.references || []).filter(r => REFS.some(x => x.name === r)).slice(0, 4);
    if (s.bank && !BANK.some(b => b.id === s.bank)) delete s.bank;
  });
  return p;
}

/* ---------- office: build the deck ---------- */
const imgSize = src => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r([3, 2]); i.src = src; });
async function slideSpec(goal, title, results, nslides){
  const material = Object.entries(results).map(([id, r]) => `### ${id}\n${r.text}`).join('\n\n');
  const imgs = Object.entries(results).filter(([, r]) => r.images.length).map(([id, r]) => `- ${id}: ${r.text.slice(0, 160)}`).join('\n') || '(none)';
  const prompt = `GOAL: ${goal}\nTarget slide count: ${nslides}\n\nAVAILABLE IMAGES (reference by id):\n${imgs}\n\nTEAM MATERIAL:\n${material}\n\nReturn ONLY JSON: {"title": str, "subtitle": str, "slides": [{"layout": "bullets", "title": str, "bullets": [str, ...max 6, each under 15 words], "image": image id or null, "notes": "speaker notes for the instructor"}]}. ${LAYOUT_GUIDE} Use each image at most once. Keep [VERIFY] flags in the notes. Final slide: key takeaways.` + (LIB ? ' Keep every [source, page] citation from the material in the speaker notes of the slide it supports. Never add technical content that is not in the material. Add a final References slide listing each source document and revision.' : '') + (OUTSIDE ? ' OUTSIDE INFORMATION IS PRESENT: any bullet containing outside information must END with the tag [UNVERIFIED] (keep the details in the notes), and add a slide titled "Unverified content - check before use" listing every unverified point and where it came from. Never drop an UNVERIFIED tag.' : '');
  const ids = Object.keys(results).filter(id => results[id].images.length);
  const mock = JSON.stringify({title, subtitle:'Built by Echelon (demo mode)', slides:[
    {title:'Learning objectives', bullets:['Objective one','Objective two','Objective three'], image: ids[0] || null, notes:'Demo notes.'},
    {title:'System overview', bullets:['Point A','Point B [VERIFY]'].concat(OUTSIDE ? ['Point C from outside [UNVERIFIED: general knowledge]'] : []), image: ids[1] || null, notes:'[VERIFY] Check point B against the FCOM.' + (OUTSIDE ? ' Point C [UNVERIFIED: general knowledge].' : '')},
    {title:'Key takeaways', bullets:['Takeaway 1','Takeaway 2'], image:null, notes:''}].concat(OUTSIDE ? [{title:'Unverified content - check before use', bullets:['Point C: general knowledge [UNVERIFIED]'], image:null, notes:'Confirm against approved sources.'}] : [])});
  return jsonOf(await claude('You are a presentation designer for pilot training courses.', prompt, {max: 8000, mock}));
}
const LAYOUT_GUIDE = `Pick the best "layout" for each slide (vary them; bullets is the default): "bullets" (title + bullets, image on the right if given); "two" (compare two things: add "left" and "right", each {"heading": str, "bullets": [str]}); "number" (one key figure: add "big" like "1,500 hrs" and "label"); "callout" (a WARNING, CAUTION, NOTE or memory item: add "box": {"kind": "memory"|"warning"|"caution"|"note"|"key", "text": exact wording}, bullets optional); "table" (add "table": rows of cells, first row = headers; best for limits and values); "image" (one big image with 1-3 short bullets); "section" (a divider slide: title + optional one-line subtitle as the first bullet). Start a bullet with "- " to make it a sub-bullet.`;
const zpath = (dir, rel) => { const out = []; for (const p of (rel.startsWith('/') ? rel.slice(1) : dir + rel).split('/')) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); } return out.join('/'); };
async function parsePptx(file){ await lib('zip');
  const zip = await JSZip.loadAsync(file);
  const P = 'http://schemas.openxmlformats.org/presentationml/2006/main', A = 'http://schemas.openxmlformats.org/drawingml/2006/main', RN = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xml = async n => zip.file(n) ? new DOMParser().parseFromString(await zip.file(n).async('string'), 'application/xml') : null;
  const rels = async n => { const d = n.lastIndexOf('/'); const x = await xml(n.slice(0, d) + '/_rels/' + n.slice(d + 1) + '.rels'); const m = {}; [...(x?.getElementsByTagName('Relationship') || [])].forEach(r => m[r.getAttribute('Id')] = r.getAttribute('Target')); return m; };
  const pres = await xml('ppt/presentation.xml'), prel = await rels('ppt/presentation.xml');
  let order = [...(pres?.getElementsByTagNameNS(P, 'sldId') || [])].map(x => prel[x.getAttributeNS(RN, 'id') || x.getAttribute('r:id')]).filter(Boolean).map(t => zpath('ppt/', t));
  if (!order.length) order = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
  const txt = el => [...el.getElementsByTagNameNS(A, 't')].map(t => t.textContent).join('');
  const slides = [];
  for (const [i, n] of order.entries()) {
    const x = await xml(n); if (!x) continue;
    const rm = await rels(n), dir = n.slice(0, n.lastIndexOf('/') + 1);
    let title = ''; const paras = [], tables = [], images = [], seen = new Set();
    for (const sp of x.getElementsByTagNameNS(P, 'sp')) {
      const type = sp.getElementsByTagNameNS(P, 'ph')[0]?.getAttribute('type') || '';
      if (/^(sldNum|dt|ftr|hdr)$/.test(type)) continue;
      const ps = [...sp.getElementsByTagNameNS(A, 'p')].map(p => ({lvl: +(p.getElementsByTagNameNS(A, 'pPr')[0]?.getAttribute('lvl') || 0), text: txt(p).trim()})).filter(p => p.text);
      if (/title/i.test(type) && !title) title = ps.map(p => p.text).join(' ');
      else paras.push(...ps);
    }
    for (const tbl of x.getElementsByTagNameNS(A, 'tbl')) tables.push([...tbl.getElementsByTagNameNS(A, 'tr')].map(tr => [...tr.getElementsByTagNameNS(A, 'tc')].map(tc => txt(tc).trim())));
    for (const b of x.getElementsByTagNameNS(A, 'blip')) {
      const t = rm[b.getAttributeNS(RN, 'embed') || b.getAttribute('r:embed')]; if (!t) continue;
      const path = zpath(dir, t); if (seen.has(path) || !/\.(png|jpe?g|gif)$/i.test(path) || !zip.file(path)) continue; seen.add(path);
      const b64 = await zip.file(path).async('base64'); if (b64.length > 6e6) continue;
      images.push(`data:image/${/png$/i.test(path) ? 'png' : /gif$/i.test(path) ? 'gif' : 'jpeg'};base64,${b64}`);
    }
    let notes = ''; const nt = Object.values(rm).find(t => /notesSlide/i.test(t));
    if (nt) { const nx = await xml(zpath(dir, nt)); if (nx) notes = [...nx.getElementsByTagNameNS(P, 'sp')].filter(sp => sp.getElementsByTagNameNS(P, 'ph')[0]?.getAttribute('type') === 'body').map(sp => [...sp.getElementsByTagNameNS(A, 'p')].map(txt).join('\n')).join('\n').trim(); }
    slides.push({n: i + 1, title, paras, tables, notes, images});
  }
  return slides;
}
/* ---------- master deck: every deck follows the user's own PowerPoint style ---------- */
const MX = {P: 'http://schemas.openxmlformats.org/presentationml/2006/main', A: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  R: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PR: 'http://schemas.openxmlformats.org/package/2006/relationships',
  CT: 'http://schemas.openxmlformats.org/package/2006/content-types', IN: 914400};
const mxParse = s => new DOMParser().parseFromString(s, 'application/xml');
const mxStr = d => new XMLSerializer().serializeToString(d);
const mxKid = (el, ns, n) => el ? [...el.children].find(c => c.namespaceURI === ns && c.localName === n) || null : null;
const mxAll = (el, ns, n) => el ? [...el.getElementsByTagNameNS(ns, n)] : [];
const mxRelsPath = p => p.replace(/([^/]+)$/, '_rels/$1.rels');
const mxResolve = (from, t) => { if (t.startsWith('/')) return t.slice(1); const a = from.split('/'); a.pop(); for (const s of t.split('/')) { if (s === '..') a.pop(); else if (s && s !== '.') a.push(s); } return a.join('/'); };
const mxRel = (from, to) => { const f = from.split('/'); f.pop(); const t = to.split('/'); let i = 0; while (i < f.length && i < t.length - 1 && f[i] === t[i]) i++; return '../'.repeat(f.length - i) + t.slice(i).join('/'); };
const MXMIME = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', svg: 'image/svg+xml', emf: 'image/x-emf', wmf: 'image/x-wmf',
  wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4', mov: 'video/quicktime', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bin: 'application/vnd.openxmlformats-officedocument.oleObject', rels: 'application/vnd.openxmlformats-package.relationships+xml', xml: 'application/xml'};
const MXCT = {slide: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml', notes: 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'};
async function mxRels(zip, part){
  const f = zip.file(mxRelsPath(part)); if (!f) return [];
  return mxAll(mxParse(await f.async('string')), MX.PR, 'Relationship').map(r => { const ext = r.getAttribute('TargetMode') === 'External', t = r.getAttribute('Target');
    return {id: r.getAttribute('Id'), type: r.getAttribute('Type'), kind: r.getAttribute('Type').split('/').pop(), target: t, ext, path: ext ? null : mxResolve(part, t)}; });
}
function mxRelsXml(list){ return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  list.map(r => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(r.target)}"${r.ext ? ' TargetMode="External"' : ''}/>`).join('') + '</Relationships>'; }
async function mxPkg(zip){
  const presPath = 'ppt/presentation.xml', pres = mxParse(await zip.file(presPath).async('string')), rels = await mxRels(zip, presPath);
  const sz = mxAll(pres, MX.P, 'sldSz')[0], W = +sz.getAttribute('cx'), H = +sz.getAttribute('cy'), slides = [], cache = {};
  const doc = async p => cache[p] || (cache[p] = {doc: mxParse(await zip.file(p).async('string')), rels: await mxRels(zip, p), path: p});
  for (const s of mxAll(pres, MX.P, 'sldId')) {
    const rel = rels.find(r => r.id === s.getAttributeNS(MX.R, 'id')); if (!rel || !zip.file(rel.path)) continue;
    const sl = await doc(rel.path), lr = sl.rels.find(r => r.kind === 'slideLayout'), lay = lr && zip.file(lr.path) ? await doc(lr.path) : null;
    const mr = lay?.rels.find(r => r.kind === 'slideMaster'), mas = mr && zip.file(mr.path) ? await doc(mr.path) : null;
    const nr = sl.rels.find(r => r.kind === 'notesSlide'), notes = nr && zip.file(nr.path) ? await doc(nr.path) : null;
    slides.push({...sl, sldId: s, relId: rel.id, layout: lay, master: mas, notes, layoutName: mxAll(lay?.doc, MX.P, 'cSld')[0]?.getAttribute('name') || ''});
  }
  const ctDoc = mxParse(await zip.file('[Content_Types].xml').async('string'));
  return {zip, pres, presPath, rels, W, H, slides, ctDoc};
}
// shape helpers
const mxTree = d => mxAll(d, MX.P, 'spTree')[0];
const mxShapes = d => { const t = mxTree(d); return t ? [...t.children].filter(c => ['sp', 'pic', 'grpSp', 'graphicFrame', 'cxnSp', 'contentPart'].includes(c.localName)) : []; };
const mxNv = el => [...el.children].find(c => /^nv/.test(c.localName));
const mxPh = el => { const ph = mxAll(mxNv(el), MX.P, 'ph')[0]; return ph ? {type: ph.getAttribute('type') || 'obj', idx: ph.getAttribute('idx') || '0'} : null; };
const mxIsTitle = ph => ph && /^(title|ctrTitle)$/.test(ph.type);
const mxText = el => mxAll(el, MX.A, 'p').map(p => mxAll(p, MX.A, 't').map(t => t.textContent).join('')).join('\n').trim();
const mxName = el => mxAll(mxNv(el), MX.P, 'cNvPr')[0]?.getAttribute('name') || '';
function mxXfrm(el){
  const sp = mxKid(el, MX.P, 'spPr') || mxKid(el, MX.P, 'grpSpPr');
  return sp ? mxKid(sp, MX.A, 'xfrm') : mxKid(el, MX.P, 'xfrm');
}
function mxBoxOf(x){ if (!x) return null; const o = mxKid(x, MX.A, 'off'), e = mxKid(x, MX.A, 'ext'); return o && e ? {x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy')} : null; }
function mxMatchPh(doc, ph, byTypeOnly){
  if (!doc) return null; const list = mxShapes(doc.doc).filter(s => mxPh(s));
  const T = t => /title/i.test(t) ? 'title' : t;
  return (!byTypeOnly && list.find(s => mxPh(s).idx === ph.idx && ph.idx !== '0')) || list.find(s => T(mxPh(s).type) === T(ph.type)) || (!mxIsTitle(ph) && list.find(s => /body|obj/.test(mxPh(s).type))) || null;
}
// where a shape sits, following placeholders back to their layout and master
function mxBox(el, sl){
  const own = mxBoxOf(mxXfrm(el)); if (own) return own;
  const ph = mxPh(el); if (!ph) return null;
  const l = mxMatchPh(sl.layout, ph); const lb = l && mxBoxOf(mxXfrm(l)); if (lb) return lb;
  const m = mxMatchPh(sl.master, ph, true); return m ? mxBoxOf(mxXfrm(m)) : null;
}
// inherited paragraph style for level lvl (1-based): own list style, then layout, master placeholder, master text styles
function mxLvl(el, sl, lvl){
  const tag = `lvl${lvl}pPr`, ph = mxPh(el), chain = [];
  const ls = e => mxKid(mxKid(e, MX.P, 'txBody'), MX.A, 'lstStyle');
  chain.push(ls(el));
  if (ph) { chain.push(ls(mxMatchPh(sl.layout, ph))); chain.push(ls(mxMatchPh(sl.master, ph, true)));
    const tx = mxAll(sl.master?.doc, MX.P, 'txStyles')[0]; chain.push(mxKid(tx, MX.P, mxIsTitle(ph) ? 'titleStyle' : 'bodyStyle')); }
  else { const tx = mxAll(sl.master?.doc, MX.P, 'txStyles')[0]; chain.push(mxKid(tx, MX.P, 'otherStyle')); }
  return chain.filter(Boolean).map(c => mxKid(c, MX.A, tag)).filter(Boolean);
}
const mxInhSz = (el, sl, lvl) => { for (const p of mxLvl(el, sl, lvl)) { const d = mxKid(p, MX.A, 'defRPr'); if (d?.getAttribute('sz')) return +d.getAttribute('sz'); } return mxIsTitle(mxPh(el)) ? 3200 : 1800; };
const mxInhBullet = (el, sl, lvl) => { for (const p of mxLvl(el, sl, lvl)) { if (mxKid(p, MX.A, 'buNone')) return false; if (mxKid(p, MX.A, 'buChar') || mxKid(p, MX.A, 'buAutoNum')) return true; } return false; };
const mxInhMarL = (el, sl, lvl) => { for (const p of mxLvl(el, sl, lvl)) if (p.getAttribute('marL') != null) return {marL: +p.getAttribute('marL'), indent: +(p.getAttribute('indent') || 0)}; return {marL: 285750 * lvl, indent: -285750}; };
const SYMFONT = /wingdings|symbol|webdings|marlett/i;

/* learn the style from the master deck: a title/section slide and a content slide */
async function learnMaster(file){ await lib('zip');
  const zip = await JSZip.loadAsync(file), pk = await mxPkg(zip), {W, H, slides} = pk;
  if (!slides.length) throw new Error('that deck has no slides. Save it with one title slide and one content slide in your style.');
  const bleed = (el, sl) => { const b = mxBox(el, sl); return el.localName === 'pic' && b && b.w >= 0.9 * W && b.h >= 0.8 * H; };
  const titleOf = sl => { const sh = mxShapes(sl.doc).filter(s => mxText(s));
    return sh.find(s => mxPh(s) && /\|/.test(mxText(s)) && (mxBox(s, sl)?.y ?? H) < 0.25 * H) || sh.find(s => mxIsTitle(mxPh(s))) ||
      sh.filter(s => (mxBox(s, sl)?.y ?? H) < 0.25 * H).sort((a, b) => mxBox(a, sl).y - mxBox(b, sl).y)[0] || null; };
  let ci = slides.findIndex((sl, i) => i > 0 && mxShapes(sl.doc).some(s => bleed(s, sl) || (mxPh(s) && /\|/.test(mxText(s)))));
  if (ci < 0) ci = slides.findIndex((sl, i) => i > 0 && titleOf(sl)); if (ci < 0) ci = 0;
  const C = slides[ci], T = slides[0], ct = titleOf(C);
  if (!ct) throw new Error(`couldn't find a slide title on slide ${ci + 1} of the master. Make sure its content slide has a title.`);
  const tb = mxBox(ct, C) || {x: 0.5 * MX.IN, y: 0.3 * MX.IN, w: W - MX.IN, h: 0.8 * MX.IN};
  const ttext = mxText(ct).split('\n')[0], prefix = ttext.includes('|') ? ttext.split('|')[0].trim() : '';
  const runs = mxAll(mxAll(ct, MX.A, 'p')[0], MX.A, 'r'), clr = r => mxAll(r, MX.A, 'srgbClr')[0]?.getAttribute('val');
  const theme = Object.keys(zip.files).filter(n => /^ppt\/theme\/theme\d+\.xml$/.test(n)).sort()[0], th = theme ? mxParse(await zip.file(theme).async('string')) : null;
  const tcol = n => { const e = mxAll(th, MX.A, n)[0]; return mxAll(e, MX.A, 'srgbClr')[0]?.getAttribute('val') || mxAll(e, MX.A, 'sysClr')[0]?.getAttribute('lastClr'); };
  const accent = (runs.length > 1 && clr(runs[runs.length - 1])) || tcol('accent1') || '2E86C1', heading = (runs.length && clr(runs[0])) || tcol('dk2') || '1F3A5F';
  // keep on the content template: the title, full-bleed pictures, edge bars and corner logos; drop the sample content
  const keep = mxShapes(C.doc).filter(s => { if (s === ct) return true; if (bleed(s, C)) return true; const b = mxBox(s, C); if (!b || mxText(s)) return false;
    const bar = (b.w >= 0.9 * W && b.h <= 0.12 * H) || (b.h >= 0.9 * H && b.w <= 0.08 * W);
    const corner = s.localName === 'pic' && b.w < 0.2 * W && b.h < 0.2 * H && (b.x < MX.IN || b.x + b.w > W - MX.IN) && (b.y < MX.IN || b.y + b.h > H - MX.IN);
    return bar || corner; }).map(s => mxShapes(C.doc).indexOf(s));
  const tShapes = mxShapes(T.doc).filter(s => mxText(s));
  const tMain = tShapes.find(s => mxIsTitle(mxPh(s))) || tShapes.slice().sort((a, b) => (mxBox(b, T)?.w || 0) - (mxBox(a, T)?.w || 0))[0];
  const left = tb.x > 0.3 * MX.IN ? tb.x : 0.5 * MX.IN;
  // house body text colour: the most used colour in non-title text across the master's slides
  const inks = {}; slides.forEach(sl => { const t = titleOf(sl); mxShapes(sl.doc).filter(x => x !== t && mxText(x)).forEach(x => mxAll(x, MX.A, 'rPr').forEach(r => { if (+(r.getAttribute('sz') || 0) >= 3200) return; const v = mxAll(mxKid(r, MX.A, 'solidFill'), MX.A, 'srgbClr')[0]?.getAttribute('val'); const lum = v && parseInt(v.slice(0, 2), 16) * 0.3 + parseInt(v.slice(2, 4), 16) * 0.59 + parseInt(v.slice(4, 6), 16) * 0.11; const len = (r.parentNode && mxKid(r.parentNode, MX.A, 't')?.textContent.length) || 0;
    if (v && lum < 100) inks[v.toUpperCase()] = (inks[v.toUpperCase()] || 0) + len; })); });
  const neutralInk = Object.entries(inks).sort((a, b) => b[1] - a[1])[0]?.[0] || '262626';
  const bgIdx = mxShapes(C.doc).map((s, i) => bleed(s, C) ? i : -1).filter(i => i >= 0);
  let thumb = null; const tf = zip.file('docProps/thumbnail.jpeg'); if (tf) thumb = 'data:image/jpeg;base64,' + await tf.async('base64');
  return {W, H, ci, prefix, accent: accent.toUpperCase(), heading: heading.toUpperCase(), ink: neutralInk, keep, bgIdx, titleIdx: mxShapes(C.doc).indexOf(ct),
    coverMain: tMain ? mxShapes(T.doc).indexOf(tMain) : -1, region: {l: left, t: tb.y + tb.h + 0.2 * MX.IN, r: W - left, b: H - 0.35 * MX.IN},
    titleBox: tb, layouts: [T.layoutName, C.layoutName], slides: slides.length, thumb, hasNotes: !!pk.rels.find(r => r.kind === 'notesMaster')};
}

/* convert any deck (old template or one Echelon built) into the master's style */
async function applyMaster(srcFile, masterFile, opts = {}){ await lib('zip');
  const L = opts.learned || await learnMaster(masterFile); const prefix = opts.prefix ?? L.prefix;
  const O = await mxPkg(await JSZip.loadAsync(masterFile)), S = await mxPkg(await JSZip.loadAsync(srcFile));
  const zo = O.zip, zs = S.zip, notes = [], dense = [], dropped = {}, skipped = [];
  const T = O.slides[0], C = O.slides[L.ci], CT_S = S.ctDoc;
  // ---- source analysis: titles, repeated banners and old backgrounds ----
  const sW = S.W, sH = S.H, s0 = Math.min(O.W / sW, O.H / sH);
  const sig = (el, sl) => { const b = mxBox(el, sl); return b ? `${el.localName}|${Math.round(b.x / 91440)}|${Math.round(b.y / 91440)}|${Math.round(b.w / 91440)}|${Math.round(b.h / 91440)}|${mxText(el).toUpperCase().replace(/\s+/g, ' ')}` : null; };
  const counts = {}; S.slides.forEach(sl => new Set(mxShapes(sl.doc).map(e => sig(e, sl)).filter(Boolean)).forEach(k => counts[k] = (counts[k] || 0) + 1));
  const need = Math.max(3, Math.ceil(S.slides.length * 0.5));
  const bannerText = new Set(Object.entries(counts).filter(([k, c]) => c >= need && k.split('|')[5]).map(([k]) => k.split('|').slice(5).join('|')));
  const isBanner = (el, sl) => { const k = sig(el, sl), b = mxBox(el, sl); if (k && !mxPh(el) && bannerText.has(k.split('|').slice(5).join('|')) && mxText(el).length < 40) return true; return k && counts[k] >= need && !mxPh(el) && b && (b.y < 0.25 * sH || b.y > 0.8 * sH) && !/^ECH_/.test(mxName(el)); };
  const isBleed = (el, sl) => { const b = mxBox(el, sl); return el.localName === 'pic' && b && b.w >= 0.9 * sW && b.h >= 0.8 * sH; };
  const srcTitle = (sl, shapes) => shapes.find(s => /^ECH_(TITLE|SECTION|COVER)$/.test(mxName(s))) || shapes.find(s => mxIsTitle(mxPh(s)) && mxText(s)) ||
    shapes.filter(s => mxText(s) && !isBanner(s, sl) && (mxBox(s, sl)?.y ?? sH) < 0.22 * sH && mxText(s).length < 90 && mxAll(s, MX.A, 'p').filter(p => p.textContent.trim()).length <= 2)
      .sort((a, b) => mxBox(a, sl).y - mxBox(b, sl).y)[0] || null;
  // words that are acronyms in this deck (all caps inside normal sentences) stay in capitals when ALL-CAPS titles are tidied
  const ACR = new Set(); S.slides.forEach(sl => mxShapes(sl.doc).forEach(s => mxText(s).split('\n').forEach(line => { if (/[a-z]/.test(line)) (line.match(/\b[A-Z][A-Z0-9/&-]{1,7}\b/g) || []).forEach(w => ACR.add(w)); })));
  const SMALL = new Set(['and', 'of', 'the', 'to', 'in', 'for', 'on', 'a', 'an', 'or', 'at', 'by', 'with', 'vs']);
  const tcase = t => /[a-z]/.test(t) || t.replace(/[^A-Z]/g, '').length < 4 ? t : t.split(/(\s+)/).map((w, k) => /^\s+$/.test(w) || ACR.has(w.replace(/[^A-Z0-9/&-]/g, '')) || /\d|\//.test(w) || (w.replace(/[^A-Z]/g, '').length <= 3 && !SMALL.has(w.toLowerCase())) ? w :
    (k && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase())).join('');
  // ---- remove the master's own slides from the output package ----
  const ctO = O.ctDoc, ctTypes = mxKid(ctO, MX.CT, 'Types') || ctO.documentElement;
  const dropOverride = p => mxAll(ctO, MX.CT, 'Override').filter(o => o.getAttribute('PartName') === '/' + p).forEach(o => o.remove());
  const prels = O.rels.filter(r => !O.slides.some(s => s.relId === r.id));
  const sldIdLst = mxAll(O.pres, MX.P, 'sldIdLst')[0]; [...sldIdLst.children].forEach(c => c.remove());
  mxAll(O.pres, MX.P, 'custShowLst').forEach(e => e.remove());
  mxAll(O.pres, MX.P, 'ext').filter(e => /sectionLst/.test(mxStr(e))).forEach(e => e.remove());
  for (const sl of O.slides) { zo.remove(sl.path); zo.remove(mxRelsPath(sl.path)); dropOverride(sl.path); if (sl.notes) { zo.remove(sl.notes.path); zo.remove(mxRelsPath(sl.notes.path)); dropOverride(sl.notes.path); } }
  const notesMaster = O.rels.find(r => r.kind === 'notesMaster');
  // ---- copying parts (pictures, audio, charts) from the source deck ----
  const copied = {}; let nPart = 0;
  const srcCT = p => { const o = mxAll(CT_S, MX.CT, 'Override').find(o => o.getAttribute('PartName') === '/' + p); if (o) return {over: o.getAttribute('ContentType')};
    const ext = p.split('.').pop().toLowerCase(), d = mxAll(CT_S, MX.CT, 'Default').find(o => o.getAttribute('Extension').toLowerCase() === ext); return {def: d?.getAttribute('ContentType') || MXMIME[ext] || 'application/octet-stream', ext}; };
  const addDefault = (ext, type) => { if (!mxAll(ctO, MX.CT, 'Default').some(d => d.getAttribute('Extension').toLowerCase() === ext)) { const d = ctO.createElementNS(MX.CT, 'Default'); d.setAttribute('Extension', ext); d.setAttribute('ContentType', type); ctTypes.insertBefore(d, ctTypes.firstChild); } };
  const addOverride = (p, type) => { dropOverride(p); const o = ctO.createElementNS(MX.CT, 'Override'); o.setAttribute('PartName', '/' + p); o.setAttribute('ContentType', type); ctTypes.appendChild(o); };
  async function copyPart(path){
    if (copied[path]) return copied[path]; const f = zs.file(path); if (!f) return null;
    const dir = path.split('/').slice(0, -1).join('/'), base = path.split('/').pop(), ext = base.includes('.') ? base.split('.').pop() : 'bin';
    let out; do { out = `${dir}/e${++nPart}_${base}`; } while (zo.file(out));
    copied[path] = out; const ct = srcCT(path);
    if (ct.over) addOverride(out, ct.over); else addDefault(ct.ext || ext.toLowerCase(), ct.def);
    zo.file(out, await f.async('uint8array'));
    const sub = await mxRels(zs, path);
    if (sub.length) { const list = []; for (const r of sub) { if (r.ext) { list.push(r); continue; } if (/slide$|slideLayout|notesSlide/.test(r.kind)) continue; const t = await copyPart(r.path); if (t) list.push({...r, target: mxRel(out, t)}); }
      zo.file(mxRelsPath(out), mxRelsXml(list)); }
    return out;
  }
  // ---- the content background goes into the slide layout: change it once (View → Slide Master) and every slide follows ----
  const layoutBg = !!(C.layout && L.bgIdx.length);
  if (layoutBg) {
    const ld = mxParse(await zo.file(C.layout.path).async('string')), lrels = await mxRels(zo, C.layout.path), ltree = mxTree(ld);
    let lid = Math.max(1, ...mxAll(ld, MX.P, 'cNvPr').map(c => +c.getAttribute('id') || 0)) + 1, after = mxKid(ltree, MX.P, 'grpSpPr');
    for (const k of L.bgIdx) {
      const el = ld.importNode(mxShapes(C.doc)[k], true), blip = mxAll(el, MX.A, 'blip')[0]; if (!blip) continue;
      const r0 = C.rels.find(r => r.id === blip.getAttributeNS(MX.R, 'embed')); if (!r0) continue;
      let target = r0.path;
      if (opts.background) {
        const ext = opts.background.ext || 'jpg'; target = `ppt/media/theme_bg_${Date.now() % 1e6}.${ext}`; zo.file(target, await opts.background.blob.arrayBuffer()); addDefault(ext, MXMIME[ext] || 'image/jpeg');
        const sr = mxAll(el, MX.A, 'srcRect')[0]; if (sr) { [...sr.attributes].forEach(a => sr.removeAttribute(a.name));
          const A0 = O.W / O.H, a = opts.background.w / opts.background.h;
          if (a > A0) { const c = Math.round((1 - A0 / a) / 2 * 100000); sr.setAttribute('l', c); sr.setAttribute('r', c); } else if (a < A0) { const c = Math.round((1 - a / A0) / 2 * 100000); sr.setAttribute('t', c); sr.setAttribute('b', c); } }
      }
      let n2 = 1; while (lrels.some(r => r.id === 'rId' + n2)) n2++; const nid = 'rId' + n2;
      lrels.push({id: nid, type: r0.type, target: mxRel(C.layout.path, target)}); blip.setAttributeNS(MX.R, 'r:embed', nid);
      mxAll(el, MX.P, 'cNvPr')[0].setAttribute('id', lid++); mxAll(el, MX.P, 'cNvPr')[0].setAttribute('name', 'Theme background');
      after.after(el); after = el;
    }
    zo.file(C.layout.path, mxStr(ld)); zo.file(mxRelsPath(C.layout.path), mxRelsXml(lrels.map(({id, type, target, ext}) => ({id, type, target, ext}))));
  }
  // ---- build each slide ----
  const tplC = {xml: mxStr(C.doc), rels: C.rels}, tplT = {xml: mxStr(T.doc), rels: T.rels};
  let sid = 256, rnum = Math.max(0, ...prels.map(r => +(r.id.match(/\d+/) || [0])[0])) + 1;
  const SZ = el => el.getAttribute('sz');
  const fresh = tpl => { const d = mxParse(tpl.xml); mxAll(d, MX.P, 'timing').forEach(e => e.remove()); return d; };
  const setText = (el, text) => { const ps = mxAll(el, MX.A, 'p'); ps.slice(1).forEach(p => p.remove()); const p = ps[0]; if (!p) return;
    const rs = mxAll(p, MX.A, 'r'); rs.slice(1).forEach(r => r.remove()); mxAll(p, MX.A, 'fld').forEach(r => r.remove()); mxAll(p, MX.A, 'br').forEach(r => r.remove());
    if (rs[0]) mxAll(rs[0], MX.A, 't')[0].textContent = text; else { const r = p.ownerDocument.createElementNS(MX.A, 'a:r'), t = p.ownerDocument.createElementNS(MX.A, 'a:t'); t.textContent = text; r.appendChild(t); p.insertBefore(r, mxKid(p, MX.A, 'endParaRPr')); } };
  for (const [i, sl] of S.slides.entries()) {
    const n = i + 1, shapes = mxShapes(sl.doc), title = srcTitle(sl, shapes), others = shapes.filter(s => s !== title);
    const textual = others.filter(s => mxText(s) && !isBanner(s, sl)), pics = others.filter(s => s.localName !== 'sp' && !isBleed(s, sl) && !isBanner(s, sl));
    const chars = textual.reduce((a, s) => a + mxText(s).length, 0), marked = title && mxName(title);
    const kind = marked === 'ECH_COVER' ? 'cover' : marked === 'ECH_SECTION' ? 'section' : marked === 'ECH_TITLE' ? 'content'
      : (i === 0 && !pics.length && textual.length <= 3 && chars < 220) ? 'cover'
      : (/section|header|divider|title slide|title page|thank|closing/i.test(sl.layoutName) || (!pics.length && textual.length <= 1 && chars < 40 && !textual.some(x => mxText(x).includes('\n')) && title)) ? 'section' : 'content';
    let topic = title ? mxText(title).replace(/[\s\u000b]+/g, ' ').trim() : '';
    if (prefix) topic = topic.replace(new RegExp('^\\s*' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[|:–-]\\s*', 'i'), '');
    const tpl = kind === 'content' ? tplC : tplT, d = fresh(tpl), tree = mxTree(d), path = `ppt/slides/slide${n}.xml`;
    const rels = tpl.rels.filter(r => r.kind !== 'notesSlide').map(r => ({...r})), newRel = (type, target, ext) => { let k = 1; while (rels.some(r => r.id === 'rId' + k)) k++; const id = 'rId' + k; rels.push({id, type, target, ext}); return id; };
    const tShapes = mxShapes(d);
    if (kind === 'content') {
      tShapes.forEach((s, k) => { if (!L.keep.includes(k) || (layoutBg && L.bgIdx.includes(k))) s.remove(); });
      const tt = tShapes[L.titleIdx];
      if (!topic) { tt.remove(); notes.push(`slide ${n} has no title`); }
      else {
        const p = mxAll(tt, MX.A, 'p')[0]; mxAll(tt, MX.A, 'p').slice(1).forEach(x => x.remove()); mxAll(p, MX.A, 'br').forEach(x => x.remove());
        const rs = mxAll(p, MX.A, 'r'), T0 = r => mxAll(r, MX.A, 't')[0], bar = prefix ? rs.findIndex(r => T0(r).textContent.includes('|')) : -1;
        if (bar >= 0) {
          const pre = rs.slice(0, bar), barRun = rs[bar]; let topicRun = rs[bar + 1];
          if (!topicRun) { topicRun = barRun.cloneNode(true); barRun.after(topicRun); }
          rs.slice(bar + 2).forEach(r => r.remove());
          if (pre.length) { T0(pre[0]).textContent = prefix + ' '; pre.slice(1).forEach(r => r.remove()); T0(barRun).textContent = '|'; } else T0(barRun).textContent = prefix + ' |';
          T0(topicRun).textContent = ' ' + topic;
        } else setText(tt, prefix ? prefix + ' | ' + topic : topic);
        // long titles shrink to fit one line
        const full = (prefix ? prefix + ' | ' : '') + topic, rr = mxAll(tt, MX.A, 'rPr'), base = +(rr.map(SZ).find(Boolean) || 3200);
        const cap = (L.titleBox.w / MX.IN * 72) / (base / 100 * 0.5);
        if (full.length > cap) { const nz = Math.max(Math.round(base * 0.62 / 100) * 100, Math.floor(base * cap / full.length / 100) * 100); rr.forEach(r => r.setAttribute('sz', nz)); }
      }
    } else {
      const sub = textual.filter(s => s !== title).sort((a, b) => (mxBox(a, sl)?.y || 0) - (mxBox(b, sl)?.y || 0)).map(s => mxText(s).split('\n')[0].trim())[0] || '';
      tShapes.forEach((s, k) => { if (!mxText(s)) return; if (k === L.coverMain) setText(s, tcase(topic || sub)); else setText(s, k === tShapes.findIndex((x, j) => j !== L.coverMain && mxText(x)) ? (topic ? sub : '') : ''); });
      const extra = textual.filter(s => s !== title).length - 1; if (extra > 0) notes.push(`slide ${n}: ${extra} extra text box(es) on a ${kind === 'cover' ? 'cover' : 'section'} slide weren't carried over`);
      const subBox = textual.filter(s => s !== title).sort((a, b) => (mxBox(a, sl)?.y || 0) - (mxBox(b, sl)?.y || 0))[0];
      if (subBox && mxText(subBox).split('\n').filter(x => x.trim()).length > 1) notes.push(`slide ${n}: only the first line of the ${kind === 'cover' ? 'cover' : 'section'} subtitle was kept`);
    }
    // content shapes
    if (kind === 'content') {
      const content = others.filter(s => { if (isBanner(s, sl)) { const t = mxText(s) || 'old logo or bar'; dropped[t] = (dropped[t] || 0) + 1; return false; }
        if (isBleed(s, sl)) { dropped['old background picture'] = (dropped['old background picture'] || 0) + 1; return false; }
        if (s.localName === 'sp' && !mxText(s) && (mxPh(s) || mxAll(s, MX.P, 'cNvSpPr')[0]?.getAttribute('txBox') === '1')) return false; return !!mxBox(s, sl); });
      if (content.length) {
        const bx = content.map(s => mxBox(s, sl)), b = {x: Math.min(...bx.map(q => q.x)), y: Math.min(...bx.map(q => q.y))};
        b.w = Math.max(...bx.map(q => q.x + q.w)) - b.x; b.h = Math.max(...bx.map(q => q.y + q.h)) - b.y;
        const R = L.region, k = Math.min(s0, (R.r - R.l) / Math.max(1, b.w), (R.b - R.t) / Math.max(1, b.h));
        const srcTop = title ? (mxBox(title, sl)?.y || 0) + (mxBox(title, sl)?.h || 0) : 0.15 * sH;
        const ox = Math.min(Math.max((b.x + b.w / 2) * (O.W / sW) - b.w * k / 2, R.l), R.r - b.w * k), oy = Math.min(Math.max(R.t + Math.max(0, b.y - srcTop) * s0, R.t), R.b - b.h * k);
        let minSz = 1e9; const idMap = {};
        let nextId = Math.max(1, ...mxAll(tree, MX.P, 'cNvPr').map(c => +c.getAttribute('id') || 0)) + 1;
        for (const [j, s] of content.entries()) {
          const el = d.importNode(s, true), q = bx[j];
          // relationships: pictures, audio, charts and links come across; jumps to other slides don't
          let ok = true;
          for (const node of [el, ...el.querySelectorAll('*')]) for (const at of [...node.attributes]) {
            if (at.namespaceURI !== MX.R) continue; const r = sl.rels.find(x => x.id === at.value);
            if (!r) { node.removeAttributeNode(at); continue; }
            if (r.ext) { at.value = newRel(r.type, r.target, true); continue; }
            if (/slide$/.test(r.kind)) { node.removeAttributeNode(at); continue; }
            const t = await copyPart(r.path); if (!t) { ok = false; break; } at.value = newRel(r.type, mxRel(path, t));
          }
          if (!ok) { skipped.push(`slide ${n}: an item (${s.localName}) couldn't be copied`); continue; }
          // placeholders become plain shapes so the master's own layouts don't restyle them
          const ph = mxPh(s), sh = el;
          let xf = mxXfrm(sh);
          if (!xf) { const sp = mxKid(sh, MX.P, 'spPr'); if (!sp) continue; xf = d.createElementNS(MX.A, 'a:xfrm'); xf.appendChild(d.createElementNS(MX.A, 'a:off')); xf.appendChild(d.createElementNS(MX.A, 'a:ext')); sp.insertBefore(xf, sp.firstChild); }
          mxKid(xf, MX.A, 'off').setAttribute('x', Math.round(ox + (q.x - b.x) * k)); mxKid(xf, MX.A, 'off').setAttribute('y', Math.round(oy + (q.y - b.y) * k));
          mxKid(xf, MX.A, 'ext').setAttribute('cx', Math.round(q.w * k)); mxKid(xf, MX.A, 'ext').setAttribute('cy', Math.round(q.h * k));
          mxAll(sh, MX.A, 'gridCol').forEach(g => g.setAttribute('w', Math.round(+g.getAttribute('w') * k / 1)));
          mxAll(sh, MX.A, 'tr').forEach(g => g.setAttribute('h', Math.round(+g.getAttribute('h') * k)));
          for (const bc of mxAll(sh, MX.A, 'buChar')) { bc.setAttribute('char', '\u2022'); const pp = bc.parentNode; let bf = mxKid(pp, MX.A, 'buFont'); if (!bf) { bf = d.createElementNS(MX.A, 'a:buFont'); pp.insertBefore(bf, bc); } [...bf.attributes].forEach(a => bf.removeAttribute(a.name)); bf.setAttribute('typeface', 'Arial'); }
          // text: sizes scale with the slide, fonts and bullets follow the master
          const hasStyleFont = !!mxAll(sh, MX.P, 'fontRef').length && !mxPh(s);
          const sfill = mxKid(mxKid(sh, MX.P, 'spPr'), MX.A, 'solidFill'), sv = mxAll(sfill, MX.A, 'srgbClr')[0]?.getAttribute('val');
          const darkBox = sv && (parseInt(sv.slice(0, 2), 16) * 0.3 + parseInt(sv.slice(2, 4), 16) * 0.59 + parseInt(sv.slice(4, 6), 16) * 0.11) < 110;
          for (const p of mxAll(sh, MX.A, 'p')) {
            const tc = p.closest('*|tc'), tv = tc && mxAll(mxKid(tc, MX.A, 'tcPr'), MX.A, 'srgbClr')[0]?.getAttribute('val');
            const inFill = darkBox || !!(tv && (parseInt(tv.slice(0, 2), 16) * 0.3 + parseInt(tv.slice(2, 4), 16) * 0.59 + parseInt(tv.slice(4, 6), 16) * 0.11) < 110); let ppr = mxKid(p, MX.A, 'pPr'); const lvl = (+(ppr?.getAttribute('lvl') || 0)) + 1, holder = p.closest('*|sp') || s;
            const srcP = holder === sh ? s : null, has = mxAll(p, MX.A, 't').some(t => t.textContent.trim());
            for (const r of [...mxAll(p, MX.A, 'rPr'), ...mxAll(p, MX.A, 'endParaRPr')]) {
              const z = +(SZ(r) || (srcP ? mxInhSz(srcP, sl, lvl) : 1800)), nz = Math.max(800, Math.round(z * k / 100) * 100);
              r.setAttribute('sz', nz); if (has && r.localName === 'rPr') minSz = Math.min(minSz, nz);
              ['latin', 'ea', 'cs'].forEach(f => { const e = mxKid(r, MX.A, f); if (e && !SYMFONT.test(e.getAttribute('typeface') || '')) e.remove(); });
              if (!hasStyleFont && r.localName === 'rPr' && !mxKid(r, MX.A, 'gradFill') && !inFill) {
                const sf = mxKid(r, MX.A, 'solidFill'), cur = sf && sf.firstElementChild, v = cur?.getAttribute('val') || '';
                const neutral = !sf || (cur.localName === 'srgbClr' && /^(0{6}|1[0-9A-F]{5}|2[0-9A-F]{5}|3[0-9A-F]{5})$/i.test(v) && Math.max(...[0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16))) - Math.min(...[0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16))) < 24) || (cur.localName === 'schemeClr' && /^(tx1|dk1)$/.test(v));
                if (neutral) { sf?.remove(); const f = d.createElementNS(MX.A, 'a:solidFill'), c = d.createElementNS(MX.A, 'a:srgbClr'); c.setAttribute('val', L.ink); f.appendChild(c); const ln = mxKid(r, MX.A, 'ln'); if (ln) ln.after(f); else r.insertBefore(f, r.firstChild); } }
            }
            if (ppr) ['marL', 'indent'].forEach(a => { if (ppr.getAttribute(a)) ppr.setAttribute(a, Math.round(+ppr.getAttribute(a) * k)); });
            const an = ppr && mxKid(ppr, MX.A, 'buAutoNum');
            if (an) { const bf = mxKid(ppr, MX.A, 'buFont'); if (bf && SYMFONT.test(bf.getAttribute('typeface') || '')) bf.remove();
              if (ph && !ppr.getAttribute('marL')) { const ind = mxInhMarL(s, sl, lvl); ppr.setAttribute('marL', Math.round(Math.max(ind.marL, 342900) * k)); ppr.setAttribute('indent', Math.round(Math.min(ind.indent, -342900) * k)); } }
            const bc = ppr && mxKid(ppr, MX.A, 'buChar');
            if (bc && ph && !ppr.getAttribute('marL')) { const ind = mxInhMarL(s, sl, lvl); ppr.setAttribute('marL', Math.round(ind.marL * k)); ppr.setAttribute('indent', Math.round(ind.indent * k)); }
            if (bc) { bc.setAttribute('char', '\u2022'); let bf = mxKid(ppr, MX.A, 'buFont'); if (!bf) { bf = d.createElementNS(MX.A, 'a:buFont'); ppr.insertBefore(bf, bc); } [...bf.attributes].forEach(a => bf.removeAttribute(a.name)); bf.setAttribute('typeface', 'Arial'); }
            else if (ph && !mxIsTitle(ph) && has && !(ppr && (mxKid(ppr, MX.A, 'buNone') || mxKid(ppr, MX.A, 'buAutoNum'))) && mxInhBullet(s, sl, lvl)) {
              if (!ppr) { ppr = d.createElementNS(MX.A, 'a:pPr'); p.insertBefore(ppr, p.firstChild); }
              [...ppr.children].filter(c => /^bu/.test(c.localName)).forEach(c => c.remove());
              const ind = mxInhMarL(s, sl, lvl); if (!ppr.getAttribute('marL')) ppr.setAttribute('marL', Math.round(ind.marL * k)); if (!ppr.getAttribute('indent')) ppr.setAttribute('indent', Math.round(ind.indent * k));
              const mk = (tag, attrs) => { const e = d.createElementNS(MX.A, tag); Object.entries(attrs).forEach(([a, v]) => e.setAttribute(a, v)); return e; };
              const bclr = mk('a:buClr', {}); bclr.appendChild(mk('a:srgbClr', {val: L.accent}));
              const order = ['lnSpc', 'spcBef', 'spcAft']; let after = null; for (const o of order) { const e = mxKid(ppr, MX.A, o); if (e) after = e; }
              const ins = e => { if (after) { after.after(e); after = e; } else { ppr.insertBefore(e, ppr.firstChild); after = e; } };
              ins(bclr); ins(mk('a:buFont', {typeface: 'Arial'})); ins(mk('a:buChar', {char: '\u2022'}));
            }
          }
          if (ph) { const nv = mxAll(sh, MX.P, 'nvPr')[0], pe = mxAll(nv, MX.P, 'ph')[0]; pe?.remove(); const cs = mxAll(sh, MX.P, 'cNvSpPr')[0]; if (cs) { [...cs.children].forEach(c => c.remove()); cs.setAttribute('txBox', '1'); }
            const tb = mxKid(sh, MX.P, 'txBody'), bp = mxKid(tb, MX.A, 'bodyPr'); if (bp && !bp.getAttribute('wrap')) bp.setAttribute('wrap', 'square'); }
          for (const c of mxAll(sh, MX.P, 'cNvPr')) { idMap[c.getAttribute('id')] = nextId; c.setAttribute('id', nextId++); }
          tree.appendChild(sh);
        }
        tree.querySelectorAll('*').forEach(e => { if (/^(stCxn|endCxn)$/.test(e.localName)) { const v = idMap[e.getAttribute('id')]; if (v) e.setAttribute('id', v); else e.remove(); } });
        if (minSz < 1400 || k < s0 * 0.72) dense.push({n, title: topic, pt: Math.round(minSz / 100)});
      }
    }
    // relationships actually used + speaker notes
    const used = new Set(); d.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => { if (a.namespaceURI === MX.R) used.add(a.value); }));
    const keepRels = rels.filter(r => used.has(r.id) || r.kind === 'slideLayout');
    const srcNotes = sl.notes && mxShapes(sl.notes.doc).find(s => mxPh(s)?.type === 'body'), ntext = srcNotes ? mxText(srcNotes) : '';
    if (ntext) {
      if (!notesMaster) { if (!notes.some(x => /speaker notes/.test(x))) notes.push('speaker notes weren\'t copied: your master deck has no notes page. Add a note to any slide in it, save, and upload it again.'); }
      else {
        const np = `ppt/notesSlides/notesSlide${n}.xml`, paras = mxAll(srcNotes, MX.A, 'p').map(p => { const c = p.cloneNode(true); c.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => { if (a.namespaceURI === MX.R) e.removeAttributeNode(a); })); mxAll(c, MX.A, 'hlinkClick').forEach(h => h.remove()); return mxStr(c); }).join('');
        zo.file(np, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:notes xmlns:a="${MX.A}" xmlns:r="${MX.R}" xmlns:p="${MX.P}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paras || '<a:p/>'}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
        zo.file(mxRelsPath(np), mxRelsXml([{id: 'rId1', type: notesMaster.type, target: mxRel(np, notesMaster.path)}, {id: 'rId2', type: MX.R + '/slide', target: mxRel(np, path)}]));
        addOverride(np, MXCT.notes); let k = 1; while (keepRels.some(r => r.id === 'rId' + k)) k++; keepRels.push({id: 'rId' + k, type: MX.R + '/notesSlide', target: mxRel(path, np)});
      }
    }
    zo.file(path, mxStr(d)); zo.file(mxRelsPath(path), mxRelsXml(keepRels)); addOverride(path, MXCT.slide);
    const rid = 'rId' + (rnum++); prels.push({id: rid, type: MX.R + '/slide', target: mxRel(O.presPath, path)});
    const se = O.pres.createElementNS(MX.P, 'p:sldId'); se.setAttribute('id', sid++); se.setAttributeNS(MX.R, 'r:id', rid); sldIdLst.appendChild(se);
  }
  zo.file(O.presPath, mxStr(O.pres)); zo.file(mxRelsPath(O.presPath), mxRelsXml(prels));
  // tidy: drop parts nothing points at any more (the master's sample slides, their pictures and notes)
  const reach = new Set(); const walk = async p => { if (reach.has(p)) return; reach.add(p); for (const r of await mxRels(zo, p)) if (!r.ext && zo.file(r.path)) await walk(r.path); };
  const rootRels = zo.file('_rels/.rels') ? mxAll(mxParse(await zo.file('_rels/.rels').async('string')), MX.PR, 'Relationship').map(r => r.getAttribute('Target').replace(/^\//, '')) : [];
  for (const p of rootRels) await walk(p);
  for (const name of Object.keys(zo.files)) { if (zo.files[name].dir || name === '[Content_Types].xml' || /_rels\/[^/]*\.rels$/.test(name)) continue;
    if (!reach.has(name)) { zo.remove(name); dropOverride(name); } }
  for (const name of Object.keys(zo.files)) { const m = name.match(/^(.*)_rels\/([^/]+)\.rels$/); if (m && m[2] && !zo.file(m[1] + m[2])) zo.remove(name); }
  zo.file('[Content_Types].xml', mxStr(ctO));
  const blob = await zo.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', compression: 'DEFLATE'});
  const removed = Object.entries(dropped).map(([t, c]) => `"${t.replace(/\s+/g, ' ').slice(0, 40)}" (${c} slide${c > 1 ? 's' : ''})`);
  return {blob, slides: S.slides.length, dense, notes: [...notes, ...skipped], removed, learned: L, prefix};
}

/* master deck: storage, settings and the one place every deck goes through */
let MASTER = null;
(async () => { try { MASTER = (await dbAll('images')).find(x => x.id === 'master') || null; renderMaster(); } catch (e) {} })();
const masterFor = mode => MASTER && MASTER.use?.[mode] ? MASTER : null;
async function bgInfo(file){
  if (!file) return null; const bm = await createImageBitmap(file); const r = {blob: file, w: bm.width, h: bm.height, ext: /png/i.test(file.type) ? 'png' : 'jpg'}; bm.close?.(); return r;
}
async function deckOut(spec, results, opts = {}){
  const M = opts.mode ? masterFor(opts.mode) : null;
  if (!M) return buildDeck(spec, results, {brand: opts.brand, audio: opts.audio});
  const {blob: plain, problems} = await buildDeck(spec, results, {plain: {accent: M.info.accent, heading: M.info.heading}, audio: opts.audio});
  const r = await applyMaster(plain, M.blob, {prefix: M.prefix, background: await bgInfo(opts.bg)});
  return {blob: r.blob, problems: [...problems, ...r.notes, ...r.dense.map(x => `slide ${x.n} is crowded (smallest text ${x.pt} pt)`)], master: r};
}
function masterReport(r, src, master){
  return `# ${src}: converted to your master deck\n\nMaster: ${master}. ${r.slides} slides rebuilt on its title and content slides` + (r.prefix ? `, titles as "${r.prefix} | Topic"` : '') + '.\n\n' +
    (r.removed.length ? `## Old template items removed\n${r.removed.map(x => '- ' + x).join('\n')}\n\n` : '') +
    (r.dense.length ? `## Crowded slides (consider splitting)\n${r.dense.map(x => `- Slide ${x.n}${x.title ? ` "${x.title}"` : ''}: smallest text ${x.pt} pt`).join('\n')}\n\n` : '## Crowded slides\nNone: all text is 14 pt or larger.\n\n') +
    (r.notes.length ? `## Please check\n${r.notes.map(x => '- ' + x).join('\n')}\n\n` : '') +
    (r.notes.length ? 'Everything else (wording, pictures, tables and speaker notes) is copied across unchanged, except the items under Please check.' : 'Your wording, pictures, tables and speaker notes are copied across unchanged.') + ' Nothing was sent to any AI.';
}
function renderMaster(){
  const out = $('masterout'); if (!out) return; const M = MASTER; try { outChanged(); } catch (e) {}
  if (!M) { out.innerHTML = '<p class="hint">No master deck yet.</p>'; return; }
  const I = M.info;
  out.innerHTML = `<div class="gi" style="margin-top:10px">${I.thumb ? `<img src="${esc(I.thumb)}" alt="First slide of your master deck" style="width:100%;border-radius:8px;margin-bottom:8px">` : ''}
    <p style="margin:0">${esc(M.file)}</p>
    <p class="hint">Title and section slides copy slide 1 (${esc(I.layouts[0])}). Content slides copy slide ${esc(I.ci + 1)} (${esc(I.layouts[1])}). Accent <span class="swatch" style="background:#${esc(I.accent)}"></span> Heading <span class="swatch" style="background:#${esc(I.heading)}"></span>${I.hasNotes ? '' : '<br><b>No notes page in this master</b>, so speaker notes can\'t be copied. Add a note to any slide in it and upload it again.'}</p>
    <label class="f" for="mx_pre">Title prefix (shown as "Prefix | Topic", leave blank for none)</label><input type="text" id="mx_pre" value="${esc(M.prefix)}" placeholder="e.g. FMA">
    <label class="chk"><input type="checkbox" id="mx_work"${M.use.work ? ' checked' : ''}> Every Work deck follows it</label>
    <label class="chk"><input type="checkbox" id="mx_create"${M.use.create ? ' checked' : ''}> Every Create deck follows it</label>
    <div class="btns"><button class="go" id="mx_save" style="margin-top:0;width:auto;flex:1">Save</button><button id="mx_clear">Remove master</button></div></div>`;
  $('mx_save').onclick = async () => { MASTER = {...M, prefix: $('mx_pre').value.trim(), use: {work: $('mx_work').checked, create: $('mx_create').checked}}; await dbPut('images', MASTER); renderMaster(); toast('Master deck saved'); };
  $('mx_clear').onclick = async () => { await dbDel('images', 'master'); MASTER = null; renderMaster(); toast('Master deck removed'); };
}
$('masterin').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; const out = $('masterout'); out.innerHTML = '<p class="st">Learning your style...</p>';
  try { const info = await learnMaster(f);
    MASTER = {id: 'master', kind: 'master', file: f.name, blob: new Blob([await f.arrayBuffer()], {type: f.type || 'application/vnd.openxmlformats-officedocument.presentationml.presentation'}), info, prefix: info.prefix, use: {work: true, create: true}};
    await dbPut('images', MASTER); renderMaster(); toast('Master deck added: every deck now follows it');
  } catch (err) { out.innerHTML = `<p class="bad">Couldn't use that file: ${esc(err.message)}</p>`; }
  e.target.value = '';
};

async function buildDeck(spec, results, opts = {}){ await lib('pptx'); await lib('zip');
  const PL = opts.plain || null, B = PL ? {colors: {heading: PL.heading, accent: PL.accent, ink: '262626', title: PL.heading}} : opts.brand || null, audio = opts.audio || {};
  const pptx = new PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.title = spec.title || 'Echelon deck';
  const NAVY = B?.colors?.heading || '1F3A5F', BLUE = B?.colors?.accent || '2E86C1', INK = B?.colors?.ink || '222222', TBG = B?.colors?.title || NAVY;
  const HF = B?.fontHead || 'Calibri', BF = B?.fontBody || 'Calibri';
  const logo = async sl => { if (!B?.logo) return; const [w, h] = await imgSize(B.logo); const hh = 0.55, ww = Math.min(2.4, hh * w / h); const pos = B.logoPos || 'br';
    sl.addImage({data: B.logo, x: pos.includes('r') ? 13.333 - ww - 0.3 : 0.3, y: pos.includes('b') ? 7.5 - hh - 0.2 : 0.2, w: ww, h: hh}); };
  const aRight = !(B?.logo && (B.logoPos || 'br') === 'br');
  const sound = (sl, k) => { if (audio[k]) sl.addMedia({type: 'audio', data: audio[k].replace(/^data:/, ''), extn: 'wav', x: aRight ? 12.55 : 0.3, y: 6.75, w: 0.5, h: 0.5}); };
  const t = pptx.addSlide();
  if (PL) {} else if (B?.titleBg) t.background = {data: B.titleBg}; else t.background = {color: TBG};
  const tCol = B?.titleBg ? (B?.colors?.titleTextOnImage || 'FFFFFF') : 'FFFFFF';
  if (!B?.titleBg && !PL) { t.addShape(pptx.ShapeType.rect, {x: 0, y: 6.9, w: 13.333, h: 0.6, fill: {color: BLUE}, line: {color: BLUE}}); t.addShape(pptx.ShapeType.rect, {x: 0.9, y: 2.2, w: 1.4, h: 0.09, fill: {color: B?.colors?.accent || 'F5B94E'}, line: {color: B?.colors?.accent || 'F5B94E'}}); }
  t.addText(spec.title || 'Untitled', {x:0.9, y:2.4, w:11.5, h:1.4, fontSize:44, bold:true, color: tCol, fontFace: HF, fit: 'shrink', objectName: PL ? 'ECH_COVER' : undefined});
  t.addText(spec.subtitle || '', {x:0.9, y:3.9, w:11.5, h:0.8, fontSize:20, color: B?.titleBg ? tCol : 'D6E4F0', fontFace: BF});
  await logo(t); sound(t, 0);
  const problems = [];
  const UNV = /\[UNVERIFIED[^\]]*\]/i, total = (spec.slides || []).length + 1;
  // bullet text: "- " or "  " at the start makes a sub-bullet; unverified items are amber and flagged
  const bl = (list, size) => list.map(b => { const str = String(b ?? ''); const sub = /^(\s{2,}|-\s|–\s)/.test(str); const t = str.replace(/^(\s+|-\s|–\s)/, '');
    return UNV.test(t) ? {text: t.replace(/\s*\[UNVERIFIED[^\]]*\]/gi, '') + '  ⚠ Unverified', options: {bullet: true, breakLine: true, color: 'B45309', italic: true, indentLevel: sub ? 1 : 0, fontSize: sub ? size - 2 : size}}
      : {text: t, options: {bullet: sub ? {indent: 18} : true, breakLine: true, indentLevel: sub ? 1 : 0, fontSize: sub ? size - 2 : size}}; });
  const fit = (list, narrow) => { const c = list.join(' ').length + 40 * list.length; let z = c < 200 ? 28 : c < 330 ? 26 : c < 480 ? 23 : c < 700 ? 20 : c < 950 ? 17 : 15; return narrow ? Math.max(14, z - 3) : z; };
  const imgOf = key => { const r = key && results[key]; return r && r.images?.length ? r.images[r.pick ?? 0] : null; };
  const place = async (sl, src, x, y, w, h) => { const [iw, ih] = await imgSize(src); const sc = Math.min(w / iw, h / ih); sl.addImage({data: src, x: x + (w - iw * sc) / 2, y: y + (h - ih * sc) / 2, w: iw * sc, h: ih * sc}); };
  const BOX = {memory: ['MEMORY ITEM', 'C0392B', 'FDEDEC'], warning: ['WARNING', 'C0392B', 'FDEDEC'], caution: ['CAUTION', 'B9770E', 'FEF5E7'], note: ['NOTE', BLUE, 'EBF5FB'], key: ['KEY POINT', BLUE, 'EBF5FB']};
  for (const [i, s] of (spec.slides || []).entries()) {
    const sl = pptx.addSlide(), L = s.layout || 'bullets', src = imgOf(s.image);
    if (s.image && !src) problems.push(`slide ${i + 2} wanted missing image ${s.image}`);
    if (L === 'section') {
      if (PL) {} else if (B?.titleBg) sl.background = {data: B.titleBg}; else sl.background = {color: TBG};
      if (!PL) sl.addShape(pptx.ShapeType.rect, {x: 0.9, y: 3.05, w: 1.2, h: 0.08, fill: {color: B?.colors?.accent || 'F5B94E'}, line: {color: B?.colors?.accent || 'F5B94E'}});
      sl.addText(s.title || '', {x: 0.9, y: 3.25, w: 11.5, h: 1.2, fontSize: 36, bold: true, color: tCol, fontFace: HF, objectName: PL ? 'ECH_SECTION' : undefined});
      if ((s.bullets || [])[0]) sl.addText(s.bullets[0], {x: 0.9, y: 4.45, w: 11.5, h: 0.8, fontSize: 18, color: B?.titleBg ? tCol : 'D6E4F0', fontFace: BF});
    } else {
      if (PL) {} else if (B?.contentBg) sl.background = {data: B.contentBg};
      else { sl.addShape(pptx.ShapeType.rect, {x: 0, y: 0, w: 13.333, h: 0.12, fill: {color: BLUE}, line: {color: BLUE}}); sl.addShape(pptx.ShapeType.rect, {x: 0.6, y: 1.22, w: 1.0, h: 0.05, fill: {color: BLUE}, line: {color: BLUE}}); }
      sl.addText(s.title || '', {x: 0.6, y: 0.3, w: 12.1, h: 0.9, fontSize: (s.title || '').length > 55 ? 24 : 30, bold: true, color: NAVY, fontFace: HF, fit: 'shrink', objectName: PL ? 'ECH_TITLE' : undefined});
      const bullets = (s.bullets || []).slice(0, 8), T = {fontFace: BF, color: INK, valign: 'top', paraSpaceAfter: 6};
      if (L === 'two') {
        const col = (c, x) => { if (!c) return; let y = 1.5; if (c.heading) { sl.addText(c.heading, {x, y, w: 5.9, h: 0.55, fontSize: 22, bold: true, color: BLUE, fontFace: HF}); y += 0.55; } const b = (c.bullets || []).slice(0, 7); if (b.length) sl.addText(bl(b, fit(b, true)), {...T, x, y, w: 5.9, h: 6.7 - y}); };
        col(s.left, 0.6); col(s.right, 6.85);
        sl.addShape(pptx.ShapeType.line, {x: 6.65, y: 1.6, w: 0, h: 4.9, line: {color: 'D5DBE3', width: 1}});
      } else if (L === 'number') {
        sl.addText(String(s.big || ''), {x: 0.6, y: 1.7, w: 5.2, h: 2.0, fontSize: String(s.big || '').length > 8 ? 54 : 80, bold: true, color: BLUE, fontFace: HF, align: 'center'});
        if (s.label) sl.addText(s.label, {x: 0.6, y: 3.75, w: 5.2, h: 1.0, fontSize: 22, color: INK, fontFace: BF, align: 'center'});
        if (bullets.length) sl.addText(bl(bullets, fit(bullets, true)), {...T, x: 6.3, y: 1.6, w: 6.4, h: 5.0});
      } else if (L === 'callout') {
        const bx = BOX[s.box?.kind] || BOX.note, txtB = String(s.box?.text || '');
        const h = Math.min(3.8, 1.1 + Math.ceil(txtB.length / 60) * 0.5);
        sl.addShape(pptx.ShapeType.rect, {x: 0.6, y: 1.55, w: 12.1, h, fill: {color: bx[2]}, line: {color: bx[1], width: 2}});
        sl.addShape(pptx.ShapeType.rect, {x: 0.6, y: 1.55, w: 0.16, h, fill: {color: bx[1]}, line: {color: bx[1]}});
        sl.addText(bx[0], {x: 0.95, y: 1.68, w: 6, h: 0.42, fontSize: 15, bold: true, color: bx[1], fontFace: HF, charSpacing: 2});
        sl.addText(txtB, {x: 0.95, y: 2.1, w: 11.5, h: h - 0.65, fontSize: txtB.length > 220 ? 19 : 24, color: '1B1B1B', fontFace: BF, valign: 'top', bold: s.box?.kind === 'memory'});
        if (bullets.length) sl.addText(bl(bullets, Math.min(22, fit(bullets))), {...T, x: 0.6, y: 1.85 + h, w: src ? 7.4 : 12.1, h: 6.7 - (1.75 + h)});
        if (src && 6.8 - (1.75 + h) > 1.4) await place(sl, src, 8.3, 1.75 + h, 4.4, 6.8 - (1.75 + h));
      } else if (L === 'table' && Array.isArray(s.table) && s.table.length) {
        const rows = s.table.slice(0, 14).map(r => (Array.isArray(r) ? r : [r]).slice(0, 7).map(String)), n = Math.max(...rows.map(r => r.length));
        const fz = rows.length > 9 || n > 5 ? 13 : rows.length > 6 ? 16 : 20, rh = rows.length > 9 ? 0.38 : rows.length > 6 ? 0.5 : 0.66;
        sl.addTable(rows.map((r, k) => Array.from({length: n}, (_, c) => ({text: r[c] || '', options: k === 0 ? {bold: true, color: 'FFFFFF', fill: {color: NAVY}} : {fill: {color: k % 2 ? 'F4F6F9' : 'FFFFFF'}}}))),
          {x: 0.6, y: 1.6, w: 12.1, rowH: rh, fontSize: fz, fontFace: BF, color: INK, border: {type: 'solid', color: 'D5DBE3', pt: 1}, valign: 'middle', margin: 0.08, autoPage: false});
        if (bullets.length) sl.addText(bl(bullets.slice(0, 2), 14), {...T, x: 0.6, y: 6.55, w: 12.1, h: 0.6});
      } else if (L === 'image' && src) {
        await place(sl, src, 0.6, 1.5, 8.2, 5.4);
        if (bullets.length) sl.addText(bl(bullets, fit(bullets, true)), {...T, x: 9.1, y: 1.6, w: 3.7, h: 5.2});
      } else {
        if (bullets.length) sl.addText(bl(bullets, fit(bullets, !!src)), {...T, x: 0.6, y: 1.5, w: src ? 6.3 : 12.1, h: 5.3});
        if (src) await place(sl, src, 7.2, 1.5, 5.9, 5.2);
      }
      if (!s.title) problems.push(`slide ${i + 2} has no title`);
      if (!PL) sl.addText(`${i + 2} / ${total}`, {x: aRight ? 0.4 : 11.6, y: 7.05, w: 1.4, h: 0.3, fontSize: 10, color: '8A94A6', fontFace: BF, align: aRight ? 'left' : 'right'});
    }
    if (s.notes) sl.addNotes(s.notes);
    await logo(sl); sound(sl, i + 1);
  }
  const blob = await pptx.write({outputType:'blob'});
  return {blob, problems};
}

/* ---------- brand kit (airline template) ---------- */
let BRAND = null;
(async () => { try { BRAND = (await dbAll('images')).find(x => x.id === 'brand') || null; renderBrand(); } catch (e) {} })();
const brandFor = mode => BRAND && BRAND.use?.[mode] ? BRAND : null;
$('brandin').onchange = async e => { try { await lib('zip'); } catch (x) { toast(x.message); return; }
  const f = e.target.files[0]; if (!f) return; const out = $('brandout'); out.innerHTML = '<p class="st">Reading your template...</p>';
  try {
    const zip = await JSZip.loadAsync(f), xml = async n => zip.file(n) ? new DOMParser().parseFromString(await zip.file(n).async('string'), 'application/xml') : null;
    const themeName = Object.keys(zip.files).filter(n => /^ppt\/theme\/theme\d+\.xml$/.test(n)).sort()[0];
    const th = themeName ? await xml(themeName) : null, A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
    const col = name => { const el = th?.getElementsByTagNameNS(A, name)[0]; const c = el?.getElementsByTagNameNS(A, 'srgbClr')[0]?.getAttribute('val') || el?.getElementsByTagNameNS(A, 'sysClr')[0]?.getAttribute('lastClr'); return c ? c.toUpperCase() : null; };
    const font = name => th?.getElementsByTagNameNS(A, name)[0]?.getElementsByTagNameNS(A, 'latin')[0]?.getAttribute('typeface') || null;
    const scheme = {dk1: col('dk1'), lt1: col('lt1'), dk2: col('dk2'), lt2: col('lt2'), accent1: col('accent1'), accent2: col('accent2'), accent3: col('accent3')};
    const media = [];
    for (const n of Object.keys(zip.files).filter(n => /^ppt\/media\/.+\.(png|jpe?g)$/i.test(n)).sort()) {
      const b = await zip.file(n).async('base64'); if (b.length > 5.5e6) continue;
      media.push({name: n.split('/').pop(), data: `data:image/${/png$/i.test(n) ? 'png' : 'jpeg'};base64,${b}`});
    }
    const draft = {id: 'brand', kind: 'brand', file: f.name, scheme, colors: {heading: scheme.dk2 || scheme.accent1 || '1F3A5F', accent: scheme.accent1 || '2E86C1', ink: scheme.dk1 || '222222', title: scheme.dk2 || scheme.accent1 || '1F3A5F'},
      fontHead: font('majorFont') || 'Calibri', fontBody: font('minorFont') || 'Calibri', media, titleBg: null, contentBg: null, logo: null, logoPos: 'br', use: {work: true, create: false}};
    renderBrand(draft);
  } catch (err) { out.innerHTML = `<p class="bad">Couldn't read that file: ${esc(err.message)}</p>`; }
  e.target.value = '';
};
function renderBrand(d){
  const out = $('brandout'); const B = d || BRAND; if (!B) { out.innerHTML = '<p class="hint">No template yet. Decks use the Echelon style.</p>'; return; }
  const pick = (k, label) => `<label class="f">${label}</label><div class="media">${['', ...B.media.map((m, i) => i)].map(i => i === '' ? `<label><input type="radio" name="b_${k}" value=""${!B[k] ? ' checked' : ''}> None</label>` : `<label><input type="radio" name="b_${k}" value="${i}"${B[k] === B.media[i].data ? ' checked' : ''}> <img src="${esc(B.media[i].data)}" alt="${esc(B.media[i].name)}">${esc(B.media[i].name)}</label>`).join('')}</div>`;
  out.innerHTML = `<div class="gi" style="margin-top:10px">
    <p style="margin:0">${esc(B.file)}</p>
    <p class="hint">Colours: ${['heading', 'accent', 'ink', 'title'].map(k => `<span class="swatch" style="background:#${esc(B.colors[k])}" title="${k}"></span>`).join('')} · Fonts: ${esc(B.fontHead)} / ${esc(B.fontBody)}</p>
    <div class="row"><div><label class="f" for="b_head">Heading colour</label><input type="text" id="b_head" value="${esc(B.colors.heading)}"></div><div><label class="f" for="b_acc">Accent colour</label><input type="text" id="b_acc" value="${esc(B.colors.accent)}"></div></div>
    <div class="row"><div><label class="f" for="b_fh">Heading font</label><input type="text" id="b_fh" value="${esc(B.fontHead)}"></div><div><label class="f" for="b_fb">Body font</label><input type="text" id="b_fb" value="${esc(B.fontBody)}"></div></div>
    ${B.media.length ? pick('titleBg', 'Title slide background') + pick('contentBg', 'Content slide background') + pick('logo', 'Logo') : '<p class="hint">No pictures found in the template, so colours and fonts only.</p>'}
    <label class="f" for="b_pos">Logo position</label><select id="b_pos">${[['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left']].map(([v, l]) => `<option value="${v}"${B.logoPos === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <label class="chk"><input type="checkbox" id="b_work"${B.use.work ? ' checked' : ''}> Use for Work decks</label>
    <label class="chk"><input type="checkbox" id="b_create"${B.use.create ? ' checked' : ''}> Use for Create decks</label>
    <div class="btns"><button class="go" id="b_save" style="margin-top:0;width:auto;flex:1">Save design</button><button id="b_clear">Remove template</button></div></div>`;
  $('b_save').onclick = async () => {
    const val = k => { const r = document.querySelector(`input[name=b_${k}]:checked`); return r && r.value !== '' ? B.media[+r.value].data : null; };
    const hex = v => (v.replace('#', '').match(/^[0-9a-f]{6}$/i) || [null])[0];
    BRAND = {...B, colors: {...B.colors, heading: hex($('b_head').value) || B.colors.heading, accent: hex($('b_acc').value) || B.colors.accent},
      fontHead: $('b_fh').value.trim() || 'Calibri', fontBody: $('b_fb').value.trim() || 'Calibri', logoPos: $('b_pos').value,
      titleBg: B.media.length ? val('titleBg') : null, contentBg: B.media.length ? val('contentBg') : null, logo: B.media.length ? val('logo') : null, use: {work: $('b_work').checked, create: $('b_create').checked}};
    await dbPut('images', BRAND); renderBrand(); toast('Deck design saved');
  };
  $('b_clear').onclick = async () => { await dbDel('images', 'brand'); BRAND = null; renderBrand(); toast('Template removed'); };
}

/* ---------- image bank ---------- */
let BANK = [];
async function loadBank(mode){ BANK = (await dbAll('images')).filter(x => x.kind === 'bank' && (x.lib || 'work') === mode); return BANK; }
async function renderBank(){
  const items = (await dbAll('images')).filter(x => x.kind === 'bank' && (x.lib || 'work') === LIBVIEW);
  $('bankgrid').innerHTML = items.length ? items.map(x => `<figure><img src="${esc(x.data)}" alt="${esc(x.title)}"><figcaption>${esc(x.title)}${x.tags ? ' · ' + esc(x.tags) : ''}</figcaption><button data-delbank="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">×</button></figure>`).join('') : '<p class="hint">Nothing saved yet. Use "Save to bank" under any image in a finished run.</p>';
}
document.addEventListener('click', async e => { if (e.target.dataset.delbank) { await dbDel('images', e.target.dataset.delbank); renderBank(); } });

/* ---------- image tools: revise, labels, save ---------- */
const dataToBlob = async d => await (await fetch(d)).blob();
function imgTool(html){ const t = $('imgtool'); t.hidden = false; t.innerHTML = html + '<div class="btns"><button id="it_close">Close</button></div>'; $('it_close').onclick = () => { t.hidden = true; t.innerHTML = ''; }; t.scrollIntoView({behavior: 'smooth', block: 'nearest'}); }
function addVersion(id, url, note){ const r = CURRENT.results[id]; r.images.push(url); r.pick = r.images.length - 1; dbPut('runs', CURRENT); showResults(CURRENT); toast(note); }
document.addEventListener('click', async e => {
  const t = e.target, id = t.dataset.revise || t.dataset.label || t.dataset.bank; if (!id || !CURRENT) return;
  const r = CURRENT.results[id], cur = r.images[r.pick ?? 0];
  if (t.dataset.revise) {
    imgTool(`<h3>Revise image ${esc(id)}</h3><img src="${esc(cur)}" alt="" style="width:100%;border-radius:10px;margin-top:8px"><label class="f" for="rv_txt">What should change?</label><textarea id="rv_txt" placeholder="e.g. Zoom in on the hydraulic pumps and make the reservoir amber"></textarea><button class="go" id="rv_go">Revise with ChatGPT</button><p class="hint" id="rv_out"></p>`);
    $('rv_go').onclick = async () => {
      const ins = $('rv_txt').value.trim(); if (!ins) { toast('Describe the change first'); return; }
      if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_openai) { toast('Add your OpenAI key in Settings'); return; }
      $('rv_go').disabled = true; $('rv_out').textContent = 'ChatGPT is editing the image...'; resetCost();
      try { const ref = {name: 'current.png', blob: await dataToBlob(cur)};
        const [img] = await gptImages(`Edit this training illustration: ${ins}. Keep everything else the same, including the style. No text or lettering. Style: ${S.house}`, 1, [ref]);
        if (!img) throw new Error('no image returned');
        $('it_close').click(); addVersion(id, img, `Revised${DEMO ? ' (demo)' : ''}: ${money(RUNCOST.total)}. It's now selected; rebuild the deck to use it.`);
      } catch (err) { $('rv_out').textContent = 'Revision failed: ' + err.message; $('rv_go').disabled = false; }
    };
  }
  if (t.dataset.label) labelEditor(id, cur);
  if (t.dataset.bank) {
    const def = (r.text.split('Shows: ')[1] || '').split('. Critic')[0] || id;
    imgTool(`<h3>Save to image bank</h3><img src="${esc(cur)}" alt="" style="width:100%;border-radius:10px;margin-top:8px"><label class="f" for="bk_title">Name</label><input type="text" id="bk_title" value="${esc(def.slice(0, 80))}"><label class="f" for="bk_tags">Tags</label><input type="text" id="bk_tags" placeholder="e.g. hydraulics, system B, schematic"><button class="go" id="bk_go">Save to ${CURRENT.mode === 'work' ? 'Work' : 'Create'} image bank</button>`);
    $('bk_go').onclick = async () => { await dbPut('images', {id: uid(), kind: 'bank', lib: CURRENT.mode || 'create', title: $('bk_title').value.trim() || def, tags: $('bk_tags').value.trim(), data: await shrink(cur, 1600), at: Date.now()}); $('it_close').click(); toast('Saved to the image bank'); renderBank(); };
  }
});
function labelEditor(id, src){
  imgTool(`<h3>Add labels to image ${esc(id)}</h3><p class="hint">Type a label, then tap the spot on the image it points to. Repeat for more labels. Drag a label\u2019s dot to move it.</p>
    <div class="row"><input type="text" id="le_txt" placeholder="Label, e.g. System B pump" aria-label="Label text"><select id="le_col" aria-label="Label colour"><option value="#1F3A5F">Navy</option><option value="#B45309">Amber</option><option value="#B91C1C">Red</option><option value="#111111">Black</option></select></div>
    <canvas class="ed" id="le_cv" style="margin-top:10px"></canvas><div class="list lbl-list" id="le_list" style="margin-top:8px"></div>
    <button class="go" id="le_save">Save labelled copy</button>`);
  const cv = $('le_cv'), g = cv.getContext('2d'), img = new Image(), L = [];
  const draw = () => {
    g.drawImage(img, 0, 0, cv.width, cv.height);
    const fs = Math.round(cv.height * 0.036); g.font = `600 ${fs}px Inter, Arial, sans-serif`;
    for (const l of L) {
      const tw = g.measureText(l.t).width, pad = fs * 0.45, bw = tw + pad * 2, bh = fs + pad * 1.4;
      let bx = l.x < cv.width / 2 ? l.x + cv.width * 0.07 : l.x - cv.width * 0.07 - bw, by = l.y - cv.height * 0.09 - bh / 2;
      bx = Math.max(6, Math.min(cv.width - bw - 6, bx)); by = Math.max(6, Math.min(cv.height - bh - 6, by));
      const ex = l.x < bx ? bx : bx + bw, ey = by + bh / 2;
      g.strokeStyle = l.c; g.lineWidth = Math.max(2, fs * 0.12); g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = l.c; g.beginPath(); g.arc(l.x, l.y, fs * 0.28, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.strokeStyle = l.c; g.beginPath(); g.roundRect(bx, by, bw, bh, fs * 0.25); g.fill(); g.stroke();
      g.fillStyle = l.c; g.textBaseline = 'middle'; g.fillText(l.t, bx + pad, by + bh / 2);
    }
    $('le_list').innerHTML = L.map((l, i) => `<div class="item"><span>${esc(l.t)}</span><button class="sm" data-ledel="${i}">Remove</button></div>`).join('');
    $('le_list').querySelectorAll('[data-ledel]').forEach(b => b.onclick = () => { L.splice(+b.dataset.ledel, 1); draw(); });
  };
  img.onload = () => { cv.width = img.naturalWidth; cv.height = img.naturalHeight; draw(); };
  img.src = src;
  // Tap an empty spot to place the typed label; press and drag a label's dot to move it (mouse, pen or finger).
  cv.style.touchAction = 'none';
  const at = ev => { const b = cv.getBoundingClientRect(); return {x: (ev.clientX - b.left) * cv.width / b.width, y: (ev.clientY - b.top) * cv.height / b.height, k: cv.width / b.width}; };
  let drag = null;
  cv.onpointerdown = ev => { const p = at(ev), r = Math.max(cv.height * 0.036 * 0.9, 22 * p.k);
    const i = L.findIndex(l => Math.hypot(l.x - p.x, l.y - p.y) < r); drag = {i, x0: ev.clientX, y0: ev.clientY, moved: false}; try { cv.setPointerCapture(ev.pointerId); } catch (e) {} };
  cv.onpointermove = ev => { if (!drag || drag.i < 0) return; if (Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 4) drag.moved = true; if (!drag.moved) return;
    const p = at(ev); L[drag.i].x = Math.max(0, Math.min(cv.width, p.x)); L[drag.i].y = Math.max(0, Math.min(cv.height, p.y)); draw(); };
  cv.onpointerup = ev => { const d = drag; drag = null; if (!d || d.moved || d.i >= 0) return;
    const t = $('le_txt').value.trim(); if (!t) { toast('Type the label first, then tap the image. Drag a label\u2019s dot to move it.'); return; }
    const p = at(ev); L.push({x: p.x, y: p.y, t, c: $('le_col').value}); $('le_txt').value = ''; draw(); };
  cv.onpointercancel = () => { drag = null; };
  $('le_save').onclick = () => { if (!L.length) { toast('Add at least one label'); return; } const url = cv.toDataURL('image/png'); $('it_close').click(); addVersion(id, url, 'Labelled copy added and selected. Rebuild the deck to use it.'); };
}

/* ---------- edit one slide ---------- */
function renderSlides(run){
  const w = $('slidewrap'); w.hidden = !((run.otype === 'pptx' || run.otype === 'redesign') && run.spec); if (w.hidden) return;
  $('slidelist').innerHTML = run.spec.slides.map((sl, i) => `<div class="item"><div>${i + 2}. ${esc(sl.title || '(untitled)')}<small>${(sl.bullets || []).length} bullet(s)${sl.image ? ' · image ' + esc(sl.image) : ''}</small></div><button class="sm" data-editslide="${i}">Edit</button></div>`).join('');
}
document.addEventListener('click', e => {
  const i = e.target.dataset.editslide; if (i == null || !CURRENT?.spec) return;
  const sl = CURRENT.spec.slides[+i], box = e.target.closest('.item');
  box.outerHTML = `<div class="gi" id="se_box"><label class="f" for="se_t" style="margin-top:0">Slide ${+i + 2} title</label><input type="text" id="se_t" value="${esc(sl.title || '')}">
    <label class="f" for="se_b">Bullets (one per line)</label><textarea id="se_b" style="min-height:120px">${esc((sl.bullets || []).join('\n'))}</textarea>
    <label class="f" for="se_n">Speaker notes</label><textarea id="se_n">${esc(sl.notes || '')}</textarea>
    <label class="f" for="se_ai">Or ask Claude to rewrite it</label><input type="text" id="se_ai" placeholder="e.g. Make it simpler for new-hire first officers">
    <div class="btns"><button class="go" id="se_save" style="margin-top:0;width:auto;flex:1">Save and rebuild</button><button id="se_rw">Rewrite with AI</button><button id="se_x">Cancel</button></div></div>`;
  $('se_x').onclick = () => renderSlides(CURRENT);
  $('se_rw').onclick = async () => {
    const ins = $('se_ai').value.trim(); if (!ins) { toast('Say how to rewrite it'); return; }
    if (opBusy()) return; DEMO = $('demo').checked; if (!DEMO && !S.k_anthropic) { toast('Add your Claude key in Settings'); return; }
    $('se_rw').disabled = true; CUR_RULES = rulesFor(CURRENT.mode || 'create');
    try { const j = jsonOf(await claude('You rewrite one slide of a pilot training deck. Keep every citation and [VERIFY]/[UNVERIFIED] tag. Max 6 bullets, each under 15 words. Return ONLY JSON: {"title": str, "bullets": [str], "notes": str}',
        `INSTRUCTION: ${ins}\n\nSLIDE:\n${JSON.stringify({title: $('se_t').value, bullets: $('se_b').value.split('\n').filter(Boolean), notes: $('se_n').value})}`, {max: 1500, mock: JSON.stringify({title: $('se_t').value + ' (rewritten)', bullets: $('se_b').value.split('\n').filter(Boolean), notes: $('se_n').value})}));
      $('se_t').value = j.title || $('se_t').value; $('se_b').value = (j.bullets || []).join('\n'); $('se_n').value = j.notes ?? $('se_n').value; toast('Rewritten. Check it, then Save and rebuild');
    } catch (err) { toast('Rewrite failed: ' + err.message); }
    $('se_rw').disabled = false;
  };
  $('se_save').onclick = async () => {
    Object.assign(sl, {title: $('se_t').value.trim(), bullets: $('se_b').value.split('\n').map(x => x.trim()).filter(Boolean), notes: $('se_n').value});
    $('se_save').disabled = true; await rebuildCurrent('Slide updated and deck rebuilt');
  };
});
async function rebuildCurrent(msg){
  try { const {blob} = await deckOut(CURRENT.spec, CURRENT.results, {brand: brandFor(CURRENT.mode || 'create'), audio: CURRENT.audio || {}, mode: CURRENT.mode || 'create', bg: CURRENT.bg});
    CURRENT.files = CURRENT.files.map(f => f.label === 'deck' ? {...f, blob} : f); await dbPut('runs', CURRENT); downloadButtons(CURRENT.files); renderSlides(CURRENT); toast(msg); }
  catch (e) { toast('Rebuild failed: ' + e.message); }
}

