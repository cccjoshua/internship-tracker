/* The online demo has no server: this file answers the page's requests from answers recorded with made-up data
   (scripts/build_demo.js). Changes live in this tab until you reload; nothing is sent or stored anywhere.
   The clock stays on the day the demo was built, so "3 days ago" in the data stays true. */
(function () {
  var REC = window.IAT_DEMO_DATA, real = window.fetch.bind(window), state = null, SHIFT = Date.now() - REC.now, D = Date;
  function Now(a) { if (!(this instanceof Now)) return new D(D.now() - SHIFT).toString(); var d = arguments.length ? new (Function.prototype.bind.apply(D, [null].concat([].slice.call(arguments))))() : new D(D.now() - SHIFT); Object.setPrototypeOf(d, Now.prototype); return d; }
  Now.prototype = Object.create(D.prototype); Now.prototype.constructor = Now; Now.now = function () { return D.now() - SHIFT; }; Now.UTC = D.UTC; Now.parse = D.parse; window.Date = Now;
  window.IAT_DEMO = 'Demo with made-up people, companies and jobs. Changes last until you reload.';
  var say = function (code, body) { return Promise.resolve(new Response(JSON.stringify(body), { status: code, headers: { 'Content-Type': 'application/json' } })); };
  var hash = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); };
  window.fetch = function (url, o) {
    var u = new URL(String(url && url.url || url), location.href), i = u.pathname.indexOf('/api/'), m = ((o && o.method) || 'GET').toUpperCase();
    if (u.origin !== location.origin || i < 0) return real(url, o);
    var path = u.pathname.slice(i + 1), body = o && typeof o.body === 'string' ? o.body : '';
    if (path === 'api/state') {
      if (m === 'GET') return say(200, state || REC.answers['GET api/state'].body);
      state = JSON.parse(body); state.rev = (+state.baseRev || 0) + 1; delete state.baseRev; return say(200, { ok: true, rev: state.rev });
    }
    if (path === 'api/clips' || path === 'api/clips/ack') return say(200, { pending: [], asking: [], removed: 0 });
    if (m === 'PUT' && path === 'api/profile') { var pr = JSON.parse(body), rec = REC.answers['GET api/profile']; rec.body = Object.assign({}, rec.body, pr.profile, { rev: (+pr.baseRev || 0) + 1 }); return say(200, { ok: true, rev: rec.body.rev, updatedAt: new Date().toISOString() }); }
    if (m === 'PUT' && (path === 'api/resume' || path === 'api/letter')) {
      var d = JSON.parse(body), kind = path.slice(4), at = 'GET api/job?key=' + encodeURIComponent(d.key), job = (REC.answers[at] || (REC.answers[at] = { status: 200, body: { job: null, resume: null, letter: null } })).body;
      job[kind] = Object.assign({ key: d.key, company: d.company, role: d.role, versions: [], notes: {}, state: {} }, job[kind], { current: d.resume, updatedAt: new Date().toISOString() });
      return say(200, { ok: true, resume: job[kind] });
    }
    var hit = REC.answers[m + ' ' + path + u.search + (body ? '#' + hash(body) : '')] || REC.answers[m + ' ' + path + u.search] || (m === 'GET' && REC.answers['GET ' + path]);
    if (hit) return say(hit.status, hit.body);
    if (m === 'GET') return say(404, { error: 'Not part of the online demo.' });
    return say(501, { error: 'This runs on your own computer, not in the online demo. The README shows how to start it.' });
  };
})();
