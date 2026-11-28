/* Echelon: Version tracker and start-up. Loaded last: everything above must already be defined.
   Classic script (not a module): its top-level names are shared with the other js/ files. Load order is set in index.html. */
/* ---------- version tracker ---------- */
const APP = {version: '1.44', build: 44, date: '2026-11-27', notes: ["Restyle my app shows a live preview of your app in each suggested look before you pick, with optional sample pictures"]};
const HOSTED = 'https://klassen580.github.io/Echelon/';
const onHost = /github\.io$/i.test(location.hostname);
let VREMOTE = null, VSTATE = 'checking';
function vRender(){
  const c = $('vchip'), t = $('vtxt'); c.className = 'vchip' + (VSTATE === 'latest' ? ' ok' : VSTATE === 'update' ? ' new' : '');
  t.textContent = VSTATE === 'update' ? `Update available: v${VREMOTE.version}` : `v${APP.version}` + (VSTATE === 'latest' ? ' · latest' : VSTATE === 'ahead' ? ' · test copy' : '');
  c.title = {checking: 'Checking for updates', latest: 'You have the latest version', update: 'A newer version is published', ahead: 'This copy is newer than the published one', offline: 'Could not check for updates'}[VSTATE];
}
async function vCheck(){
  try {
    const r = await fetch((onHost ? 'version.json' : HOSTED + 'version.json') + '?t=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) throw new Error(r.status);
    VREMOTE = await r.json();
    VSTATE = VREMOTE.build > APP.build ? 'update' : VREMOTE.build < APP.build ? 'ahead' : 'latest';
  } catch (e) { VSTATE = 'offline'; }
  vRender(); if ($('vpanel')) vPanel();
}
function vPanel(){
  let p = $('vpanel'); const fresh = !p; if (!p) { p = document.createElement('div'); p.id = 'vpanel'; p.tabIndex = -1; p.onkeydown = e => { if (e.key === 'Escape') { p.remove(); $('vchip').focus(); } }; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Version'); document.body.appendChild(p); }
  const fmt = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'}); } catch (e) { return d; } };
  const status = {checking: 'Checking for updates…', latest: '✓ You have the latest version.', offline: 'Couldn\'t reach GitHub to check. You may be offline or on a network that blocks it.',
    ahead: 'This copy is newer than the published one (a test copy).',
    update: `A newer version, <b>v${VREMOTE?.version}</b> (${fmt(VREMOTE?.date)}), is published.`}[VSTATE];
  const notes = (VSTATE === 'update' ? VREMOTE.notes : APP.notes) || [];
  p.innerHTML = `<h3>Echelon v${APP.version}</h3><p class="hint" style="margin:0">Released ${fmt(APP.date)}${onHost ? '' : ' · opened from a file'}</p>
    <p style="margin:10px 0 0">${status}</p>
    ${notes.length ? `<p style="margin:10px 0 0;font-weight:500">${VSTATE === 'update' ? 'What\'s new in v' + esc(VREMOTE.version) : 'In this version'}</p><ul>${notes.map(n => '<li>' + esc(n) + '</li>').join('')}</ul>` : ''}
    ${VSTATE === 'update' && !onHost ? '<p class="hint">You opened Echelon from a file, which doesn\'t update itself. Open the hosted version, or download the new version from GitHub (Code → Download ZIP) and replace the whole folder.</p>' : ''}
    <div class="btns">${VSTATE === 'update' ? (onHost ? '<button class="go" id="v_get" style="margin:0">Update now</button>' : `<a class="go" id="v_get" href="${HOSTED}" target="_blank" rel="noopener" style="margin:0;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;border-radius:12px">Open the latest version</a>`) : ''}
    <button id="v_chk">Check again</button><button id="v_x">Close</button></div>`;
  $('v_x').onclick = () => { p.remove(); $('vchip').focus(); }; if (fresh) setTimeout(() => ($('v_get') || $('v_x')).focus(), 0); $('v_chk').onclick = () => { VSTATE = 'checking'; vRender(); vPanel(); vCheck(); };
  if (VSTATE === 'update' && onHost) $('v_get').onclick = () => location.replace(location.pathname + '?v=' + VREMOTE.build);
}
$('vchip').onclick = () => $('vpanel') ? $('vpanel').remove() : vPanel();
vRender(); vCheck();
setInterval(() => { if (document.visibilityState === 'visible') vCheck(); }, 30 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') vCheck(); });
setMode('work'); showResume(); renderStatus(); $('demo').addEventListener('change', renderStatus);
