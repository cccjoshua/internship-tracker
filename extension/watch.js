/* Runs only on the sites you allowed under Settings › Automatic. It notices that you opened another posting or another
   email and tells the extension, which reads that page once. It reads and keeps nothing itself. */
(() => {
  if (window !== window.top) return;
  const alive = () => { try { return !!chrome.runtime.id; } catch (_) { return false; } };
  if (window.__iatWatch && window.__iatWatch()) return; window.__iatWatch = alive; // after an update, the new copy takes over
  const MAIL = /^(mail\.google\.com|outlook\.)/.test(location.hostname), WAIT = [0, 700, 1200, 2000, 3000, 5000, 8000]; // slow job sites fill in over several seconds
  const shown = (e) => e.getClientRects().length > 0;
  /* The same posting keeps its key when only tracking parts of the address change. */
  const what = () => {
    if (!MAIL) { const u = new URL(location.href), id = ['currentJobId', 'vjk', 'jk', 'gh_jid', 'jobId', 'pid', 'jl'].map((k) => u.searchParams.get(k)).filter(Boolean).join(); return `${u.origin}${u.pathname}|${id}`; }
    const b = [...document.querySelectorAll('div.a3s, [aria-label="Message body"], div[id^="UniqueMessageBody"]')].filter(shown).pop();
    return b && b.innerText.trim() ? `${location.hash}|${b.innerText.length}|${b.innerText.slice(0, 120)}` : '';
  };
  let last = null, turn = 0, t = 0;
  async function look() {
    if (!alive()) { obs.disconnect(); return; }
    const k = what();
    if (k !== last) { last = k; turn = 0; const c = document.getElementById('iat-toast'); if (c && c.dataset.about) c.remove(); /* the card was about what you just left */ }
    if (!k || turn >= WAIT.length) return;
    let done = false; try { const r = await chrome.runtime.sendMessage({ type: MAIL ? 'iat-mail' : 'iat-page' }); done = !!(r && r.done); } catch (_) { /* the worker is restarting: the next turn asks again */ }
    if (what() !== k) { next(0); return; }
    turn = done ? WAIT.length : turn + 1; if (turn < WAIT.length) next(WAIT[turn]);
  }
  const next = (ms) => { clearTimeout(t); t = setTimeout(look, ms); };
  let at = 0;
  const obs = new MutationObserver(() => { const n = Date.now(); if (n - at < 400) return; at = n; if (what() !== last) next(300); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  look();
})();
