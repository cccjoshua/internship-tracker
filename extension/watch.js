/* Runs only on the sites you allowed under Settings › Automatic. It notices that you opened another posting or another
   email and tells the extension, which reads that page once. It reads and keeps nothing itself. */
(() => {
  if (window.__iatWatch || window !== window.top) return; window.__iatWatch = true;
  const MAIL = /^(mail\.google\.com|outlook\.)/.test(location.hostname);
  const shown = (e) => e.getClientRects().length > 0;
  const what = () => {
    if (!MAIL) return location.href.replace(/#.*$/, '');
    const b = [...document.querySelectorAll('div.a3s, [aria-label="Message body"], div[id^="UniqueMessageBody"]')].filter(shown).pop();
    return b && b.innerText.trim() ? `${location.hash}|${b.innerText.length}|${b.innerText.slice(0, 120)}` : '';
  };
  let last = '', tries = 0, t = 0, busy = false;
  const stop = () => { obs.disconnect(); clearTimeout(t); };
  async function look() {
    const k = what();
    if (k !== last) { last = k; tries = 0; }
    if (!k || busy || tries >= 4) return;
    busy = true; tries++;
    try { const r = await chrome.runtime.sendMessage({ type: MAIL ? 'iat-mail' : 'iat-page' }); if (r && r.done && what() === k) tries = 99; else if (tries < 4) later(1500); }
    catch (_) { stop(); /* the extension was reloaded: this copy is done */ }
    finally { busy = false; }
  }
  const later = (ms) => { clearTimeout(t); t = setTimeout(look, ms); };
  /* Pages that never stop changing still get looked at: the wait restarts at most every 700 ms. */
  let at = 0;
  const obs = new MutationObserver(() => { const n = Date.now(); if (n - at > 700) { at = n; if (what() !== last || tries < 4) later(700); } });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  look();
})();
