/* Runs in the page when you press the extension's button on an open email. Self-contained: Chrome copies it into the tab.
   Reads one message, the one on screen (the last open one in a thread), from Gmail or Outlook on the web.
   A text you selected is used instead of the message body. Nothing runs in the background. */
export const MAIL_HOST = /^(mail\.google\.com|outlook\.(live|office|office365)\.com|outlook\.cloud\.microsoft)$/;
export function readEmail() {
  const one = (s) => (s || '').replace(/[\u200b\u034f\ufeff\u00ad]/g, '').replace(/[ \t]+/g, ' ').trim();
  const shown = (e) => !!e && e.getClientRects().length > 0;
  const last = (sel, root) => [...(root || document).querySelectorAll(sel)].filter(shown).pop() || null;
  const iso = (s) => {
    s = one(s); if (!s) return '';
    const z = s.match(/(20\d\d)\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/);
    if (z) return `${z[1]}-${z[2].padStart(2, '0')}-${z[3].padStart(2, '0')}`;
    const d = new Date(s.replace(/\bat\b/i, ' ').replace(/\(.*?\)/g, ' ').replace(/\u202f/g, ' '));
    return isNaN(d) || d.getFullYear() < 2000 ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const sel = one(String(getSelection() || '')).length > 40 ? String(getSelection()) : '';
  const out = { subject: '', from: '', fromName: '', date: '', text: '', open: false };
  if (location.hostname === 'mail.google.com') {
    const body = last('div.a3s'), box = body && (body.closest('.adn, .gs') || document), who = box && (last('span.gD[email]', box) || last('span[email]', box));
    out.subject = one((last('h2.hP') || {}).innerText);
    if (who) { out.from = who.getAttribute('email') || ''; out.fromName = one(who.getAttribute('name') || who.innerText); }
    const when = box && last('span.g3[title], span.g3[alt]', box); if (when) out.date = iso(when.getAttribute('title') || when.getAttribute('alt'));
    out.text = body ? body.innerText : '';
  } else {
    const body = last('[aria-label="Message body"], div[id^="UniqueMessageBody"], [role="document"]'), pane = (body && body.closest('[role="main"], [data-app-section="ConversationContainer"]')) || document;
    out.subject = one((last('[role="heading"][title], [id$="_SUBJECT"], [role="main"] [role="heading"][aria-level="2"], [role="main"] [role="heading"][aria-level="3"]', pane) || {}).innerText);
    const who = [...pane.querySelectorAll('[title*="@"], [aria-label*="@"], span')].filter(shown).map((e) => `${e.getAttribute('title') || ''} ${e.getAttribute('aria-label') || ''} ${e.children.length ? '' : e.textContent}`).map((t) => t.match(/([^<>\n]{0,80})<?\b([\w.+-]+@[\w.-]+\.\w{2,})>?/)).find(Boolean);
    if (who) { out.from = who[2]; out.fromName = one(who[1].replace(/^\s*(From|寄件者)\s*:?/i, '').replace(/[<(]\s*$/, '')); }
    const when = last('[data-testid="SentReceivedSavedTime"]', pane); if (when) out.date = iso(when.innerText);
    out.text = body ? body.innerText : '';
  }
  out.open = !!out.text || !!sel; out.text = (sel || out.text).slice(0, 30000);
  return out;
}
