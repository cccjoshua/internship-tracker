/* Before the first paint: use the appearance the tracker had last time (Settings › Appearance), so the two match. */
try { document.documentElement.dataset.look = localStorage.getItem('look') || 'system'; } catch (_) { /* first run */ }
