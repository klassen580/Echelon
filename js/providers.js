/* Echelon: AI providers: direct calls to Claude, ChatGPT, Perplexity and Gemini from this browser, plus the cost meter.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- API calls (direct from this browser) ---------- */
let DEMO = false, CUR_RULES = '';
/* One AI job at a time: demo mode, rules and cost totals are shared, so a second job waits until the first is done. */
const opBusy = () => { if (RUNNING || RUNCTL) { toast('Wait for the current run or summary to finish, or stop it, first'); return true; } return false; };
const need = k => { if (!S[k]) throw new Error({k_anthropic:'Claude',k_openai:'OpenAI',k_perplexity:'Perplexity',k_gemini:'Gemini'}[k] + ' key missing (Settings tab)'); return S[k]; };
const SVC = u => /anthropic/.test(u) ? 'Claude' : /openai/.test(u) ? 'OpenAI' : /googleapis/.test(u) ? 'Gemini' : /perplexity/.test(u) ? 'Perplexity' : 'The service';
// plain-English explanation of an API error, keeping "HTTP nnn" so callers can still test for it
function explain(url, status, raw){
  const s = SVC(url), t = raw.toLowerCase();
  let why = '';
  if (status === 401 || /invalid.*(api.?key|x-api-key)|api key not valid|incorrect api key/.test(t)) why = `${s} rejected the API key. Re-copy it into Settings.`;
  else if (/credit|billing|insufficient_quota|quota exceeded|payment/.test(t)) why = `${s} account is out of credits or billing isn't set up.`;
  else if (/verif/.test(t) && s === 'OpenAI') why = 'OpenAI needs Organization Verification before it allows this image model (platform.openai.com → Settings → Organization).';
  else if (status === 404 || /model.*(not found|does not exist|not_found)|unknown model/.test(t)) why = `${s} doesn't recognise a model name. Check the model names in Settings, or tap Test connections.`;
  else if (status === 403) why = `${s} refused this request (permission or region).`;
  else if (status === 429) why = `${s} is rate-limiting this account. Wait a minute and try again.`;
  else if (status === 413 || /too large|too long|context length|maximum context/.test(t)) why = 'The request was too big. Try fewer folders or a shorter document.';
  else if (status >= 500) why = `${s} had a temporary problem. Try again shortly.`;
  return `HTTP ${status}: ${why ? why + ' ' : ''}(${raw.slice(0, 220)})`;
}
async function post(url, headers, body, isForm, timeoutMs = 240000){
  const tries = 4;
  for (let a = 0; a < tries; a++) {
    let r; const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    try { r = await fetch(url, {method:'POST', signal: ctl.signal, headers: isForm ? headers : {...headers, 'content-type':'application/json'}, body: isForm ? body : JSON.stringify(body)}); }
    catch (e) {
      clearTimeout(timer);
      if (a < tries - 1) { await sleep(2000 * 2 ** a + Math.random() * 800); continue; }
      const err = new Error(e.name === 'AbortError' ? `${SVC(url)} took too long to answer (over ${Math.round(timeoutMs / 1000)} s).` : `Couldn't reach ${SVC(url)}: network or browser block (${e.message})`); err.network = e.name !== 'AbortError'; throw err;
    }
    clearTimeout(timer);
    if (r.ok) return r.json();
    const t = (await r.text()).slice(0, 600);
    if ([408, 409, 429, 500, 502, 503, 504, 529].includes(r.status) && a < tries - 1 && !/credit|billing|insufficient_quota/i.test(t)) {
      const ra = +r.headers.get('retry-after'); await sleep(ra > 0 && ra < 90 ? ra * 1000 : 3000 * 2 ** a + Math.random() * 1000); continue;
    }
    throw new Error(explain(url, r.status, t));
  }
}
const respText = r => r.output_text || (r.output || []).filter(o => o.type === 'message').flatMap(o => o.content).filter(c => c.type === 'output_text' || c.type === 'text').map(c => c.text).join('\n');

let LASTFETCH = '', LASTSTOP = '';
const CACHESTAT = {read: 0, write: 0, fresh: 0};
/* app work shares ONE cached copy of the app's code: the original file goes first (cached for an hour), the edits made since come after it.
   Every review and edit step in a run, and a rerun on the same file within the hour, then pays about 10% to read the code again. */
let APPCTX = null;
const APP_SYS = 'You are a senior front-end developer and reviewer working on the single-file web app provided. Follow the task in the latest message exactly, including its reply format.';
function appStart(name, orig){ APPCTX = {name, base: orig, cur: orig, log: []}; CACHESTAT.read = CACHESTAT.write = CACHESTAT.fresh = 0; }
function cacheNote(){ const t = CACHESTAT.read + CACHESTAT.write + CACHESTAT.fresh; return t ? `Claude read ${Math.round(t / 1000)}k tokens of code and instructions; ${Math.round(100 * CACHESTAT.read / t)}% came from the cache at a tenth of the price` : ''; }
const appPrefix = () => `APP CODE (${APPCTX.name}; embedded pictures and set-aside data shown as {{DATA:n}}):\n${APPCTX.base}\n\n=====\n`;
function appChanges(){
  if (!APPCTX.log.length) return '';
  return `CHANGES ALREADY MADE TO THE CODE ABOVE, in order. The file is now the code above with these applied; your "find" text must match the file as it is NOW:\n` +
    APPCTX.log.map((e, i) => `--- change ${i + 1} ---\nFIND:\n${e.find}\nREPLACED WITH:\n${e.replace}`).join('\n') + '\n\n=====\n';
}
function appRecord(before, edits, after){
  if (!APPCTX || APPCTX.cur !== before) return;
  APPCTX.log.push(...(edits || []).filter(e => e && typeof e.find === 'string').map(e => ({find: e.find, replace: String(e.replace ?? '')})));
  APPCTX.cur = after;
  // once the change list gets long, start a fresh cached copy from the current file
  if (APPCTX.log.reduce((t, e) => t + e.find.length + e.replace.length, 0) > 60000) { APPCTX.base = after; APPCTX.log = []; }
}
async function claude(system, prompt, {model = WRK(), max = 6000, web = false, mock, images = [], domains = null, cache = '', cacheHour = false, fetchTokens = 30000, timeout = 240000, effort = null} = {}){
  capCheck();
  if (DEMO) { await sleep(700); meter('anthropic', tokCost(model, 3000 + (prompt.length + cache.length) / 4, 1200) + (web ? 3 * price().web_search : 0)); return mock ?? `[demo Claude output] ${prompt.slice(0, 160)}`; }
  // a shared prefix (library excerpts, a long document) is marked for prompt caching so repeat calls pay ~10% for it
  if (cache) prompt = [{type: 'text', text: cache, cache_control: cacheHour ? {type: 'ephemeral', ttl: '1h'} : {type: 'ephemeral'}}, {type: 'text', text: prompt}];
  const content = Array.isArray(prompt) ? (images.length ? [...images.map(u => ({type: 'image', source: {type: 'base64', media_type: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1)}})), ...prompt] : prompt) : images.length ? [...images.map(u => ({type: 'image', source: {type: 'base64', media_type: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1)}})), {type: 'text', text: prompt}] : prompt;
  // Claude 5 models think before answering, and thinking counts against max_tokens: "max" is the room for the answer, plus headroom for thinking
  const body = {model, max_tokens: Math.min(64000, max + Math.max(8000, max)), system: system + CUR_RULES, messages: [{role:'user', content}]};
  if (!effort && ECO()) effort = 'medium';
  if (effort && !/haiku/i.test(model)) body.output_config = {effort};
  const H = {'x-api-key': need('k_anthropic'), 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'};
  if (web) body.tools = [{type:'web_search_20250305', name:'web_search', max_uses: domains ? 8 : 5, ...(domains ? {allowed_domains: domains} : {})}];
  let r, useH = H, useBody = body;
  const bill = x => { const u = x.usage || {}, cc = u.cache_creation || {}, w1h = cc.ephemeral_1h_input_tokens || 0, w5 = cc.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
    CACHESTAT.read += u.cache_read_input_tokens || 0; CACHESTAT.write += w1h + w5; CACHESTAT.fresh += u.input_tokens || 0;
    meter('anthropic', tokCost(model, (u.input_tokens || 0) + 1.25 * w5 + 2 * w1h + 0.1 * (u.cache_read_input_tokens || 0), u.output_tokens || 0) + (u.server_tool_use?.web_search_requests || 0) * price().web_search); };
  if (web && domains && WEBFILTER()) {
    // smart filtering: Claude runs a little code to keep only the relevant parts of each page before reading it, so long pages cost far less
    const xBody = {...body, tools: [{type: 'web_search_20260318', name: 'web_search', max_uses: 8, allowed_domains: domains}, {type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 6, allowed_domains: domains, max_content_tokens: fetchTokens}]};
    try { r = await post('https://api.anthropic.com/v1/messages', H, xBody, false, timeout); useBody = xBody; LASTFETCH = 'smart filtering'; }
    catch (e) { if (!/HTTP 400/.test(e.message)) throw e; LASTFETCH = ''; }
  }
  if (!r && web && domains) {
    // also let Claude open pages on that site directly; fall back to search only if fetching isn't available
    const fH = {...H, 'anthropic-beta': 'web-fetch-2025-09-10'}, fBody = {...body, tools: [...body.tools, {type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 6, allowed_domains: domains, max_content_tokens: fetchTokens}]};
    try { r = await post('https://api.anthropic.com/v1/messages', fH, fBody, false, timeout); useH = fH; useBody = fBody; LASTFETCH = 'search and page fetch'; }
    catch (e) { if (!/HTTP 400/.test(e.message)) throw e; LASTFETCH = 'search only (' + e.message.slice(0, 120) + ')'; }
  }
  if (!r) r = await post('https://api.anthropic.com/v1/messages', H, body, false, timeout);
  bill(r);
  // long web lookups can pause mid-way; hand Claude its own progress back so it can finish (up to 3 times)
  const all = [...(r.content || [])];
  for (let k = 0; k < 3 && r.stop_reason === 'pause_turn'; k++) {
    useBody = {...useBody, messages: [...useBody.messages, {role: 'assistant', content: r.content}]};
    r = await post('https://api.anthropic.com/v1/messages', useH, useBody, false, timeout); bill(r); all.push(...(r.content || []));
  }
  if (r.stop_reason === 'pause_turn') log('Library', '', 'Web lookup was cut short; results may be partial', 'err');
  LASTSTOP = r.stop_reason || '';
  // thought for so long there was no room left to answer: ask again with less thinking and more room
  if (r.stop_reason === 'max_tokens' && !all.some(b => b.type === 'text' && b.text.trim()) && !web) {
    log('Director', '', 'Claude used its whole reply budget thinking; asking again with lighter thinking', 'err');
    const b2 = {...body, max_tokens: Math.min(64000, body.max_tokens * 2), output_config: {effort: 'low'}};
    try { r = await post('https://api.anthropic.com/v1/messages', H, b2, false, timeout); }
    catch (e) { if (!/HTTP 400/.test(e.message)) throw e; delete b2.output_config; r = await post('https://api.anthropic.com/v1/messages', H, b2, false, timeout); } bill(r); all.length = 0; all.push(...(r.content || [])); LASTSTOP = r.stop_reason || '';
  }
  const blocks = all.filter(b => b.type === 'text');
  let text = blocks.map(b => b.text).join('');
  const cites = [...new Set(blocks.flatMap(b => (b.citations || []).map(c => `${c.title} - ${c.url}`)))];
  if (cites.length) text += '\n\nSources:\n' + cites.map(c => '- ' + c).join('\n');
  return text;
}
async function gptText(instructions, input, mock){
  capCheck();
  if (DEMO) { await sleep(600); meter('openai', tokCost(S.m_gpt, 2500 + String(input).length / 4, 700)); return mock ?? `[demo ChatGPT output] ${input.slice(0, 160)}`; }
  const r = await post('https://api.openai.com/v1/responses', {Authorization: 'Bearer ' + need('k_openai')}, {model: S.m_gpt, instructions: instructions + CUR_RULES, input});
  meter('openai', tokCost(S.m_gpt, r.usage?.input_tokens || 0, r.usage?.output_tokens || 0));
  return respText(r);
}
async function gptVision(instructions, text, images, mock){
  capCheck();
  if (DEMO) { await sleep(600); meter('openai', tokCost(S.m_gpt, 2000 + images.length * 1500, 300)); return mock; }
  const content = [{type:'input_text', text}, ...images.map(u => ({type:'input_image', image_url: u}))];
  const r = await post('https://api.openai.com/v1/responses', {Authorization: 'Bearer ' + need('k_openai')}, {model: S.m_gpt, instructions, input: [{role:'user', content}]});
  meter('openai', tokCost(S.m_gpt, r.usage?.input_tokens || 0, r.usage?.output_tokens || 0));
  return respText(r);
}
async function gptImages(prompt, n, refs = [], shape = 'wide'){
  capCheck();
  if (DEMO) { await sleep(1200); meter('openai', n * price().image_estimate); return Array.from({length: n}, (_, i) => demoImage(prompt, i)); }
  const auth = {Authorization: 'Bearer ' + need('k_openai')};
  const call = extra => {
    if (refs.length) {
      const fd = new FormData();
      Object.entries({model: S.m_edit, prompt, n, ...extra}).forEach(([k, v]) => fd.append(k, v));
      refs.forEach(ref => fd.append('image[]', ref.blob, ref.name));
      return post('https://api.openai.com/v1/images/edits', auth, fd, true);
    }
    return post('https://api.openai.com/v1/images/generations', auth, {model: S.m_img, prompt, n, ...extra});
  };
  let r;
  try { r = await call({size: {wide: '1536x1024', square: '1024x1024', tall: '1024x1536'}[shape] || '1536x1024', quality: 'high'}); }
  catch (e) { if (/HTTP 400/.test(e.message) && /size|quality/i.test(e.message)) r = await call({}); else throw e; }
  const out = (r.data || []).filter(d => d.b64_json).map(d => 'data:image/png;base64,' + d.b64_json), u = r.usage, pm = price()[refs.length ? S.m_edit : S.m_img] || [5, 30, 8];
  meter('openai', u ? ((u.input_tokens_details?.text_tokens ?? u.input_tokens ?? 0) * pm[0] + (u.input_tokens_details?.image_tokens || 0) * (pm[2] || pm[0]) + (u.output_tokens || 0) * pm[1]) / 1e6 : out.length * price().image_estimate);
  return out;
}
async function geminiImages(prompt, n, refs = [], shape = 'wide'){
  capCheck();
  if (DEMO) { await sleep(1200); meter('gemini', n * price().gemini_image_estimate); return Array.from({length: n}, (_, i) => demoImage('Gemini: ' + prompt, i + 3)); }
  const b64 = blob => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  const refParts = await Promise.all(refs.map(async r => { const u = await b64(r.blob); return {inlineData: {mimeType: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1)}}; }));
  const url = GEM + encodeURIComponent(S.m_gimg) + ':generateContent';
  const one = async () => {
    const body = cfg => ({contents: [{role: 'user', parts: [{text: prompt + '\n\nLandscape 3:2 image for a training slide. Any labels must be spelled exactly as given.'}, ...refParts]}], generationConfig: {responseModalities: ['TEXT', 'IMAGE'], ...cfg}});
    let r;
    try { r = await post(url, gemKey(), body({imageConfig: {aspectRatio: {wide: '3:2', square: '1:1', tall: '2:3'}[shape] || '3:2', imageSize: '2K'}})); }
    catch (e) { if (!/HTTP 400/.test(e.message)) throw e; r = await post(url, gemKey(), body({})); }
    const u = r.usageMetadata || {}, pm = price()[S.m_gimg] || [2, 12, 120];
    meter('gemini', u.candidatesTokenCount ? ((u.promptTokenCount || 0) * pm[0] + u.candidatesTokenCount * (pm[2] || pm[1])) / 1e6 : price().gemini_image_estimate);
    const d = (r.candidates?.[0]?.content?.parts || []).find(x => x.inlineData)?.inlineData;
    return d ? `data:${d.mimeType || 'image/png'};base64,${d.data}` : null;
  };
  return (await Promise.all(Array.from({length: n}, one))).filter(Boolean);
}
// who draws: falls back to whichever service has a key
function illusMode(){
  const m = S.illus || 'chatgpt'; if (DEMO) return m;
  const o = !!S.k_openai, g = !!S.k_gemini;
  if (m === 'both') return o && g ? 'both' : o ? 'chatgpt' : 'gemini';
  if (m === 'gemini') return g ? 'gemini' : 'chatgpt';
  return o ? 'chatgpt' : g ? 'gemini' : 'chatgpt';
}
const useGptCritic = () => DEMO || !!S.k_openai;
let pplxBlocked = false;
const pplxCost = () => { const e = price().pplx_effort || {}; return e[S.pplx_effort] ?? 0.05; };
async function research(instructions, input){
  capCheck();
  if (DEMO) { await sleep(900); meter('perplexity', pplxCost()); return `[demo research] ${input.slice(0, 160)}\n\nSources:\n- Example source - https://example.com`; }
  if (S.k_perplexity && !pplxBlocked) {
    try {
      const PH = {Authorization: 'Bearer ' + S.k_perplexity}; let r;
      try { r = await post('https://api.perplexity.ai/v1/agent', PH, {effort: S.pplx_effort || 'low', instructions, input}); }
      catch (e) { if (!/HTTP 4(00|22)/.test(e.message)) throw e; log('Perplexity', 'research', 'Research preset not accepted; using the backup model', 'err');
        r = await post('https://api.perplexity.ai/v1/agent', PH, {model: S.m_pplx, instructions, input, tools: [{type:'web_search'}]}); }
      meter('perplexity', +r.usage?.cost?.total_cost || pplxCost());
      if (r.status === 'failed' || r.error) throw new Error('Perplexity research failed: ' + (r.error?.message || r.status));
      let text = respText(r);
      if (!text.trim()) throw new Error('Perplexity returned no answer' + (r.status && r.status !== 'completed' ? ` (status: ${r.status})` : ''));
      if (r.status === 'incomplete') text += '\n\n(Note: Perplexity stopped early; this research may be incomplete.)';
      // sources: the URLs the answer actually cites (annotations) first, then the rest of what it searched
      const seen = new Set(), list = [];
      const add = (title, url, date) => { if (!url || seen.has(url)) return; seen.add(url); list.push(`- ${title || url}${date ? ' (' + date + ')' : ''} - ${url}`); };
      (r.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []).flatMap(c => c.annotations || []).filter(a => a.type === 'url_citation').forEach(a => add(a.title, a.url));
      const cited = list.length;
      (r.output || []).filter(o => o.type === 'search_results').flatMap(o => o.results || []).forEach(x => add(x.title, x.url, x.date || x.last_updated));
      if (list.length) text += '\n\nSources' + (cited ? ` (first ${cited} cited in the answer)` : '') + ':\n' + list.slice(0, 15).join('\n');
      return text;
    } catch (e) {
      const acct = /HTTP (401|402|403)/.test(e.message);
      if (!e.network && !acct) throw e;
      pplxBlocked = true;
      log('Perplexity', 'research', acct ? 'Perplexity isn\'t available on this account (' + esc(e.message.replace(/\s*\(.*$/, '')) + '). Claude web search is doing the research instead.' : 'Perplexity can\'t be reached from the browser; Claude web search is taking over research', 'err');
      if (acct) toast('Perplexity has no API credits, so Claude web search is doing the research. Add credits at console.perplexity.ai to use Perplexity.');
    }
  }
  return claude(instructions, input, {web: true});
}


/* ---------- Gemini ---------- */
const GEM = 'https://generativelanguage.googleapis.com/v1beta/models/';
/* Gemini key goes in a header, never in the URL (URLs end up in logs and browser history). */
function gemKey(){ return {'x-goog-api-key': need('k_gemini')}; }
const hasGem = () => DEMO || !!S.k_gemini;
async function gemini(system, prompt, {web = false, images = [], model = S.m_gem, mock, max = 8000} = {}){
  capCheck();
  if (DEMO) { await sleep(700); meter('gemini', tokCost(model, 3000 + prompt.length / 4 + images.length * 1300, 1200) + (web ? 2 * price().google_search : 0)); return mock ?? `[demo Gemini output] ${prompt.slice(0, 160)}`; }
  const parts = [{text: prompt}, ...images.map(u => ({inlineData: {mimeType: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1)}}))];
  // Gemini's thinking tokens come out of maxOutputTokens, so never ask for a tiny budget
  const body = {systemInstruction: {parts: [{text: system + CUR_RULES}]}, contents: [{role: 'user', parts}], generationConfig: {maxOutputTokens: Math.max(max, 2048)}};
  if (web) body.tools = [{google_search: {}}];
  const url = GEM + encodeURIComponent(model) + ':generateContent';
  let r = await post(url, gemKey(), body);
  const empty = x => !(x.candidates?.[0]?.content?.parts || []).some(p => p.text && !p.thought);
  if (empty(r) && r.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
    const u0 = r.usageMetadata || {}; meter('gemini', tokCost(model, u0.promptTokenCount || 0, (u0.candidatesTokenCount || 0) + (u0.thoughtsTokenCount || 0)));
    body.generationConfig.maxOutputTokens = Math.min(65536, body.generationConfig.maxOutputTokens * 4); r = await post(url, gemKey(), body);
  }
  const c = r.candidates?.[0], u = r.usageMetadata || {}, g = c?.groundingMetadata;
  meter('gemini', tokCost(model, u.promptTokenCount || 0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0)) + (g ? (g.webSearchQueries || []).length * price().google_search : 0));
  let text = (c?.content?.parts || []).filter(x => x.text && !x.thought).map(x => x.text).join('');
  const src = (g?.groundingChunks || []).map(x => x.web).filter(Boolean).map(w => `${w.title} - ${w.uri}`);
  if (src.length) text += '\n\nSources:\n' + [...new Set(src)].map(x => '- ' + x).join('\n');
  if (!text) throw new Error('Gemini returned no text' + (c?.finishReason ? ' (' + c.finishReason + ')' : ''));
  return text;
}
function wavFromPcm(b64, rate = 24000){
  const pcm = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)), h = new DataView(new ArrayBuffer(44));
  const w = (o, t) => [...t].forEach((ch, i) => h.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  const all = new Uint8Array(44 + pcm.length); all.set(new Uint8Array(h.buffer), 0); all.set(pcm, 44);
  let bin = ''; for (let i = 0; i < all.length; i += 32768) bin += String.fromCharCode(...all.subarray(i, i + 32768));
  return 'data:audio/wav;base64,' + btoa(bin);
}
async function geminiSpeak(text, style){
  capCheck();
  if (DEMO) { await sleep(400); meter('gemini', price().tts_estimate); const n = 4800, pcm = new Uint8Array(n * 2); return wavFromPcm(btoa(String.fromCharCode(...pcm)), 24000); }
  const url = GEM + encodeURIComponent(S.m_tts) + ':generateContent';
  let r;
  try { r = await post(url, gemKey(), {contents: [{role: 'user', parts: [{text, ...(style ? {speech_metadata: {style}} : {})}]}], generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {voice: S.tts_voice}}}}); }
  catch (e) { if (!/HTTP 400/.test(e.message)) throw e; r = await post(url, gemKey(), {contents: [{role: 'user', parts: [{text: (style ? `Say in a ${style} voice: ` : '') + text}]}], generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: S.tts_voice}}}}}); }
  const u = r.usageMetadata || {}; meter('gemini', tokCost(S.m_tts, u.promptTokenCount || 0, u.candidatesTokenCount || 0) || price().tts_estimate);
  const d = (r.candidates?.[0]?.content?.parts || []).find(x => x.inlineData)?.inlineData;
  if (!d) throw new Error('Gemini returned no audio');
  if (/wav/i.test(d.mimeType)) return 'data:audio/wav;base64,' + d.data;
  return wavFromPcm(d.data, +(String(d.mimeType).match(/rate=(\d+)/) || [, 24000])[1]);
}

/* ---------- cost meter ---------- */
const PRICE_DEFAULTS = {
  'claude-fable-5-2': [8, 40], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
  'gpt-6.2-sol': [2, 10], 'gpt-6.2-astra': [8, 40],
  'gpt-image-2.6-flare': [5, 30, 8], 'gpt-image-2.6-sunburst': [5, 30, 8],
  'perplexity/sonar': [1, 1],
  'gemini-3.8-flash': [1.5, 7.5], 'gemini-3-pro-image': [2, 12, 120], 'gemini-4-argon': [4, 20], 'gemini-3.8-flash-tts': [1.5, 20],
  google_search: 0.014, tts_estimate: 0.01,
  web_search: 0.01, image_estimate: 0.10, gemini_image_estimate: 0.14, pplx_request: 0.005,
  pplx_effort: {fast: 0.01, low: 0.05, medium: 0.15, high: 0.6, xhigh: 1.5}
};
const price = () => { try { return {...PRICE_DEFAULTS, ...JSON.parse(S.prices || '{}')}; } catch (e) { return PRICE_DEFAULTS; } };
const tokCost = (model, i, o) => { const p = price()[model] || [2, 10]; return (i * p[0] + o * p[1]) / 1e6; };
const mbText = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 1048576 * 10 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const money = v => v < 0.01 && v > 0 ? '<$0.01' : '$' + v.toFixed(2);
let RUNCOST = {total: 0, anthropic: 0, openai: 0, perplexity: 0, gemini: 0}, RUNNING = false;
const resetCost = (from) => { RUNCOST = from ? {...from} : {total: 0, anthropic: 0, openai: 0, perplexity: 0, gemini: 0}; costUI(); };
const monthKey = () => new Date().toISOString().slice(0, 7);
let SPEND = JSON.parse(ls.get('concordium.spend') || '{}');
function meter(provider, usd){
  usd = Math.max(0, +usd || 0); RUNCOST[provider] = (RUNCOST[provider] || 0) + usd; RUNCOST.total += usd;
  if (!DEMO) { const m = SPEND[monthKey()] ||= {anthropic: 0, openai: 0, perplexity: 0, gemini: 0, runs: 0}; m[provider] = (m[provider] || 0) + usd; ls.set('concordium.spend', JSON.stringify(SPEND)); }
  costUI();
}
let CAPBASE = 0;   // cost of earlier modules in a full course, so the cap covers the whole course
function capCheck(){
  if (RUNCTL && RUNCTL.signal.aborted) throw new Error('stopped by you');
  if ((RUNNING || RUNCTL) && +S.cap > 0 && CAPBASE + RUNCOST.total >= +S.cap) { const e = new Error(`Spending cap of $${(+S.cap).toFixed(2)} reached for this ${CAPBASE ? 'course' : 'run'}. Raise it in Settings, then resume.`); e.cap = true; throw e; }
}
function costUI(){
  const el = $('costlive'); if (el) el.textContent = RUNCOST.total ? `${DEMO ? 'Demo ' : ''}≈ ${money(RUNCOST.total)} so far` : '';
  renderSpend();
}
function renderSpend(){
  const box = $('spend'); if (!box) return;
  const months = Object.keys(SPEND).sort().reverse(), cur = SPEND[monthKey()] || {anthropic: 0, openai: 0, perplexity: 0, gemini: 0, runs: 0};
  const tot = m => (m.anthropic || 0) + (m.openai || 0) + (m.perplexity || 0) + (m.gemini || 0);
  box.innerHTML = `<div class="dir"><b style="font-size:22px">${money(tot(cur))}</b><span class="st">this month · ${cur.runs} run(s)</span></div>
    <p class="hint">Claude ${money(cur.anthropic || 0)} · OpenAI ${money(cur.openai || 0)} · Perplexity ${money(cur.perplexity || 0)} · Gemini ${money(cur.gemini || 0)}</p>` +
    (months.filter(m => m !== monthKey()).slice(0, 3).map(m => `<p class="hint" style="margin:2px 0">${m}: ${money(tot(SPEND[m]))} · ${SPEND[m].runs} run(s)</p>`).join(''));
}
function estimate(p, otype){
  const P = price(), W = WRK(), img = P.image_estimate, c = Math.max(1, +S.cands || 1);
  let t = tokCost(DIR(), 6000, 1500);
  for (const s of p.steps) {
    if (s.agent === 'claude') t += (AGENTS.claude.teams[s.team]?.length || 2) * tokCost(W, 8000, 2500) + (LIB ? tokCost(W, 10000, 3000) : 0);
    else if (s.agent === 'gemini') t += tokCost(S.m_gem_review, 12000, 3000) + (s.team === 'research' ? 4 * P.google_search : 0);
    else if (s.agent === 'perplexity') t += S.k_perplexity && !pplxBlocked ? 2 * (pplxCost()) : 2 * (tokCost(W, 15000, 2000) + 5 * P.web_search);
    else if (s.team === 'images' && s.bank) t += 0;
    else if (s.team === 'images') t += 1.3 * (tokCost(S.m_gpt, 3000, 500) + c * img + tokCost(S.m_gpt, 3000 + c * 1500, 300));
    else t += tokCost(S.m_gpt, 4000, 2000);
  }
  t += otype === 'pptx' ? tokCost(W, 20000, 5000) : otype === 'app' ? tokCost(W, 15000, 2000) + 2.4 * tokCost(BLD(), 25000, 20000) : otype === 'text' || otype === 'scenario' ? 2 * tokCost(W, 20000, 6000) : 2 * tokCost(W, 20000, 8000);
  return t;
}
const estText = v => `Estimated cost: about ${money(v)} (likely ${money(v * 0.6)} to ${money(v * 1.6)})${+S.cap > 0 ? ` · cap ${money(+S.cap)} per run` : ''}`;

