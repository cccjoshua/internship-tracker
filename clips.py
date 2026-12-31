"""Jobs sent from the Chrome extension ("clips").

The extension posts a job it read from the page you are on (LinkedIn, Handshake, company career sites,
job boards in Japan or Europe...). The server keeps it in data/clips.json and stores the posting text for
Claude analysis; the open tracker page then adds it to your applications (with Undo) and acknowledges it.
The server never edits tracker.json itself, so your edits and the clip can never overwrite each other.
"""
import json
import os
import re
import secrets
import threading
import datetime as dt
import time
import urllib.parse

import fetcher
import safeio

LOCK = threading.Lock()
PATH = ""
ALLOW = ""  # data/extensions.json: the Chrome extensions you allowed, by ID
ASKING = {}  # extension ID -> when it last asked; memory only
LOOK = {"v": "system"}  # the tracker page's appearance (light, dark, system), so the extension matches it; memory only
FIELDS = ("company", "role", "location", "url", "posted", "deadline", "source", "track", "status", "notes", "pay", "workMode")
TRACKING = re.compile(r"^(utm_|trk|tracking|ref|refid|src|source|gh_src|lever-|ccuid|cmp|campaign|fbclid|gclid|mc_|_hs|si$|position$|pagenum$|from$)", re.I)


def configure(data_dir):
    global PATH, ALLOW
    PATH, ALLOW = os.path.join(data_dir, "clips.json"), os.path.join(data_dir, "extensions.json")
    ASKING.clear()


# ---- which extension may talk to the tracker
# Chrome sets the Origin header itself, so an extension cannot pretend to be another one. Any extension you installed
# could reach 127.0.0.1, though; only the ones you allowed once in the tracker are answered.
EXT_ORIGIN = re.compile(r"^chrome-extension://([a-p]{32})$")


def allowed():
    try:
        with open(ALLOW, encoding="utf-8") as f:
            d = json.load(f)
        return [x for x in d.get("allowed") or [] if isinstance(x, dict) and re.match(r"^[a-p]{32}$", str(x.get("id")))]
    except (OSError, ValueError, AttributeError):
        return []


def ext_ok(ext_id):
    if any(x["id"] == ext_id for x in allowed()):
        return True
    if ext_id in ASKING or len(ASKING) < 5:
        ASKING[ext_id] = dt.datetime.now()
    return False


def asking():
    """Extensions that asked in the last 10 minutes and are not allowed yet."""
    old = dt.datetime.now() - dt.timedelta(minutes=10)
    for k in [k for k, t in ASKING.items() if t < old]:
        ASKING.pop(k, None)
    return sorted(ASKING, key=ASKING.get, reverse=True)


def decide(ext_id, ok):
    if not re.match(r"^[a-p]{32}$", str(ext_id or "")):
        raise ValueError("Unknown extension.")
    with LOCK:
        L = [x for x in allowed() if x["id"] != ext_id]
        if ok:
            if ext_id not in ASKING:
                raise ValueError("That extension is no longer asking. Press its button again.")
            L.append({"id": ext_id, "at": dt.datetime.now().astimezone().isoformat(timespec="seconds")})
        safeio.write_json(ALLOW, {"allowed": L}, indent=1, private=True)
        ASKING.pop(ext_id, None)
    return L


# ---- keys: the same rules as app.js (norm, urlKey, listingKey), so duplicates match across both
def norm(s):
    s = (s or "").lower()
    s = re.sub(r"\b(summer|fall|winter|spring|internship|intern|co-?op)\b|\b20\d\d\b", "", s)
    return re.sub(r"[^a-z0-9]", "", s)


def safe_url(u):
    u = (u or "").strip()
    if u and not re.match(r"^[a-z][a-z0-9+.-]*:", u, re.I) and re.match(r"^[\w-]+(\.[\w-]+)+(/|$)", u):
        u = "https://" + u
    return u if re.match(r"^https?://[^\s\"'<>]+$", u, re.I) else ""


def url_key(u):
    u = safe_url(u).lower()
    return re.sub(r"/+$", "", re.sub(r"#.*$", "", u))


# ---- which job is it? The employer's own number for it, read from the address. The same requisition has many addresses
# (language folder, city spelling, an /apply/ step, a "-1" repost), so two addresses are compared by this number first.
# web/core.js jobRef() is the same function; tests/test_parity.py keeps them identical.
UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
REFS = (  # (name, host, address after the host, does the number need the host to be unique?)
    ("workday", r"\.myworkday(?:jobs|site)\.com$", r"/job/(?:[^?#]*?)_([a-z]{0,4}[-_]?\d[\da-z]*(?:-\d+)*)(?:/|[?#]|$)", True),
    ("lever", r"(?:^|\.)lever\.co$", rf"/({UUID})", False),
    ("ashby", r"(?:^|\.)ashbyhq\.com$", rf"/({UUID})", False),
    ("greenhouse", r"(?:^|\.)greenhouse\.io$", r"(?:/jobs/|[?&](?:token|gh_jid)=)(\d{4,})", False),
    ("linkedin", r"(?:^|\.)linkedin\.com$", r"(?:/jobs/view/(?:[^/?#]*?-)?|[?&]currentjobid=)(\d{6,})", False),
    ("handshake", r"(?:^|\.)joinhandshake\.com$", r"(?:/(?:jobs|job-search|stu/postings)/|[?&]jobid=)(\d{5,})", False),
    ("smartrecruiters", r"(?:^|\.)smartrecruiters\.com$", r"/(\d{9,})", False),
    ("icims", r"\.icims\.com$", r"/jobs/(\d+)", True),
    ("jobvite", r"(?:^|\.)jobvite\.com$", r"/job/(\w{6,})", False),
    ("workable", r"(?:^|\.)workable\.com$", r"/j/(\w{6,})", False),
    ("amazon", r"(?:^|\.)amazon\.jobs$", r"/jobs/(\d{5,})", False),
    ("oracle", r"\.oraclecloud\.com$", r"/job/(\d+)", True),
    ("eightfold", r"\.eightfold\.ai$|^apply\.careers\.microsoft\.com$", r"(?:/careers/job/|[?&]pid=)(\d{6,})", True),
    ("avature", r"\.avature\.net$|^careers\.ibm\.com$", r"/jobdetail(?:[^?#]*/|[^#]*[?&]jobid=)(\d{4,})", True),
    ("csod", r"\.csod\.com$", r"/requisition/(\d+)", True),
    ("adp", r"^myjobs\.adp\.com$", r"[?&]reqid=(\d{6,})", True),
    ("greenhouse", r"", r"[?&]gh_jid=(\d{4,})", False),
    ("successfactors", r"", r"/job/[^/?#]+/(\d{8,})(?:/|[?#]|$)", True),
)


def job_ref(u):
    """"workday:amat:r2635961" for every address of that requisition, or "" when the address carries no number."""
    m = re.match(r"^https?://(?:www\.)?([^/?#:]+)(?::\d+)?([^\s]*)$", safe_url(u).lower())
    if not m:
        return ""
    host, rest = m[1], m[2]
    for name, h, path, per_host in REFS:
        if h and not re.search(h, host):
            continue
        r = re.search(path, rest)
        if r:
            n = r[1]
            if name == "workday":
                n = re.sub(r"(\d{5,})-\d{1,2}$", r"\1", n)  # R-101704-1: the first repost of R-101704
            return f"{name}:{host.split('.')[0] if name == 'workday' else host if per_host else ''}:{n}"
        if h:
            return ""
    return ""


def same_job(a, b):
    """True or False when both addresses carry a number from the same system, None when that says nothing."""
    x, y = job_ref(a), job_ref(b)
    if not x or not y or x.rsplit(":", 1)[0] != y.rsplit(":", 1)[0]:
        return None
    return x == y


def clean_company(name, url):
    """Workday prints the employer's ledger number before its name: "0001 Applied Materials, Inc"."""
    return re.sub(r"^\d{2,6}\s*[-–:]?\s+(?=[A-Za-z])", "", name or "") if job_ref(url).startswith("workday:") else (name or "")


def listing_key(url, company, role):
    return url_key(url) or ("k:" + norm(company) + "|" + norm(role))


def canonical_url(u):
    """Strip tracking parameters; LinkedIn and Handshake links collapse to the job's own address."""
    u = safe_url(u)
    if not u:
        return ""
    p = urllib.parse.urlsplit(u)
    host = p.netloc.lower()
    if "linkedin.com" in host:
        q = urllib.parse.parse_qs(p.query)
        m = re.search(r"/jobs/view/(?:[^/]*?-)?(\d{6,})", p.path) or (re.match(r"(\d{6,})", (q.get("currentJobId") or [""])[0]))
        if m:
            return f"https://www.linkedin.com/jobs/view/{m.group(1)}/"
    if "joinhandshake.com" in host:
        m = re.search(r"/(?:jobs|job-search|stu/postings)/(\d+)", p.path) or re.search(r"(\d{5,})", urllib.parse.parse_qs(p.query).get("jobId", [""])[0])
        if m:
            return f"https://app.joinhandshake.com/jobs/{m.group(1)}"
    if re.search(r"\.myworkday(?:jobs|site)\.com$", host):  # a step of the form is not the posting
        p = p._replace(path=re.sub(r"/apply(?:/.*)?$", "", p.path, flags=re.I))
    q = [(k, v) for k, v in urllib.parse.parse_qsl(p.query, keep_blank_values=True) if not TRACKING.match(k)]
    return urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, urllib.parse.urlencode(q), ""))


# ---- storage
def _read():
    try:
        with open(PATH, encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict) and isinstance(d.get("pending"), list):
            return d
    except OSError:
        return {"pending": []}
    except ValueError:
        pass
    try:  # unreadable: kept under another name, never overwritten by the next clip
        os.replace(PATH, PATH + time.strftime(".unreadable-%Y%m%d-%H%M%S"))
    except OSError:
        pass
    return {"pending": []}


def _write(d):
    safeio.write_json(PATH, d, indent=1, private=True)


def pending():
    with LOCK:
        return _read()["pending"]


def ack(ids, saved_ids=None):
    """Remove clips from the queue. With saved_ids (the application ids in tracker.json), a clip the page says it
    added is removed only once it is really saved there; duplicates the page skipped are passed in ids too."""
    ids = set(ids or [])
    if saved_ids is not None:
        ids = {i for i in ids if i in saved_ids}
    with LOCK:
        d = _read()
        before = len(d["pending"])
        d["pending"] = [c for c in d["pending"] if c.get("id") not in ids]
        if len(d["pending"]) != before:
            _write(d)
        return before - len(d["pending"])


# ---- what the extension asks
def find(state, url, company, role):
    """An application you already track, or a clip still waiting for the page, that matches this job."""
    company = clean_company(company, url)
    u, k = url_key(canonical_url(url) or url), norm(company) + "|" + norm(role)

    def hit(x):
        same = same_job(x.get("url"), url)  # the employer's number decides; two numbers are two jobs, whatever the titles
        return same if same is not None else (u and url_key(x.get("url")) == u) or (norm(x.get("company")) + "|" + norm(x.get("role")) == k and norm(company))

    # An open application first: a closed copy of the same job must not hide it.
    for a in sorted((state or {}).get("apps") or [], key=lambda a: a.get("status") in CLOSED):
        if hit(a):
            hist = a.get("history") or []
            applied = next((h.get("d") for h in hist if h.get("s") == "applied"), "") or a.get("applied") or ""
            return {"id": a.get("id"), "status": a.get("status"), "company": a.get("company"), "role": a.get("role"), "applied": applied, "pending": False}
    for c in pending():
        if c.get("company") and "kind" not in c and hit(c):
            return {"id": c["id"], "status": c.get("status", "saved"), "company": c.get("company"), "role": c.get("role"), "applied": "", "pending": True}
    return None


def listing(feed, url, company, role):
    """The row of New listings that shows this posting, by its address or the employer's own number for it; by name only
    when the page gives both the same employer and the same role."""
    company = clean_company(company, url)
    u, k = url_key(canonical_url(url) or url), norm(company) + "|" + norm(role)
    named = None
    for x in (feed or {}).get("listings") or []:
        for w in [x.get("url")] + [y for y in x.get("altUrls") or [] if isinstance(y, str)]:
            same = same_job(w, url)
            if same or (same is None and u and url_key(w) == u):
                return x
        if same_job(x.get("url"), url) is None and norm(company) and norm(role) and norm(x.get("company")) + "|" + norm(x.get("role")) == k:
            named = named or x
    return named


_EMP = {}


def employer_counts(company):
    """USCIS approvals and recent DOL tech filings for an employer, from the cached indexes (no download here)."""
    try:
        if "h1b" not in _EMP:
            if not os.path.exists(os.path.join(fetcher.CACHE, "h1b_index.json")):
                return None, None
            _EMP["h1b"], _EMP["lca"] = fetcher.H1B(lambda m: None), fetcher.LCA()
        return _EMP["h1b"].lookup(company), _EMP["lca"].lookup_both(company)[0]
    except Exception:
        return None, None


ENROLL = re.compile(r"(currently\s+(enrolled|pursuing)|pursuing\s+an?\s|enrolled\s+in\s+an?\s|working\s+toward)[^.]{0,120}", re.I)


def degrees_in(text):
    """Degree levels a posting names in its enrollment sentence ("currently pursuing a BS or MS..."); [] when it names none."""
    out = set()
    for m in ENROLL.finditer(text or ""):
        t = m.group(0)
        if re.search(r"bachelor|undergrad|\bB\.?S\.?\b|\bB\.?A\.?\b", t, re.I):
            out.add("Bachelor's")
        if re.search(r"master|\bM\.?S\.?\b|graduate degree|graduate program", t, re.I):
            out.add("Master's")
        if re.search(r"ph\.?\s?d|doctor", t, re.I):
            out.add("PhD")
    return sorted(out)


def facts(company, text, analysis=None):
    """The raw facts a feed listing carries, for a job added from Chrome, so the page scores it the same way."""
    text = text or ""
    sig = fetcher.sponsorship_signals(text)
    h1b, lca = employer_counts(company)
    lv = ((analysis or {}).get("audience") or {}).get("degreeLevels") or []
    deg = [{"Bachelor": "Bachelor's", "Master": "Master's"}.get(x, x) for x in lv] or degrees_in(text)
    ok = not fetcher.posting_junk(text)
    return {"skillsFound": fetcher.skills_in(text) if ok else [],
            "degrees": deg, "h1b": h1b, "lca": lca, "noSponsor": sig["noSponsor"], "optExcluded": sig["optExcluded"],
            "friendly": sig["friendly"], "textRead": not fetcher.posting_junk(text)}


def sponsor_of(text):
    """yes / no / unknown for the Applications table. Citizens, U.S. persons or clearance only counts as "no":
    an F-1 student cannot take the role on CPT/OPT either."""
    sig = fetcher.sponsorship_signals(text or "")
    if fetcher.CITIZEN.search(text or "") or fetcher.CLEARANCE.search(text or ""):
        return "no"
    return "no" if sig["noSponsor"] else "yes" if sig["friendly"] else "unknown"


def _date(s):
    s = (s or "").strip()[:10]
    return s if re.match(r"^\d{4}-\d{2}-\d{2}$", s) else ""


def add(body, state):
    """Validate a clip and queue it. Returns (clip, duplicate-or-None)."""
    c = {k: str(body.get(k) or "").strip()[:2000] for k in FIELDS}
    c["company"], c["role"] = c["company"][:120], c["role"][:200]
    if not c["company"] or not c["role"]:
        raise ValueError("Company and role are required.")
    c["url"] = canonical_url(c["url"])
    c["company"] = clean_company(c["company"], c["url"])
    c["posted"], c["deadline"] = _date(c["posted"]), _date(c["deadline"])
    c["status"] = "applied" if c["status"] == "applied" else "saved"
    desc = str(body.get("description") or "")[:60000]
    c["sponsor"] = sponsor_of(desc)
    c["track"] = c["track"] if c["track"] in ("SWE", "DE", "DA", "DS", "BIE") else (fetcher.infer_track(c["role"]) if fetcher.infer_track(c["role"]) in ("SWE", "DE", "DA", "DS", "BIE") else "")
    dup = find(state, c["url"], c["company"], c["role"])
    if dup:
        return None, dup
    c["id"] = secrets.token_hex(6)
    c["key"] = listing_key(c["url"], c["company"], c["role"])
    c["at"] = dt.datetime.now().astimezone().isoformat(timespec="seconds")
    c["hasText"] = len(desc.strip()) >= 200
    c["facts"] = facts(c["company"], desc)
    with LOCK:
        d = _read()
        d["pending"].append(c)
        if c["status"] == "applied":
            _forget(d, c["url"])
        _write(d)
    return c, None


# ---- "I just submitted an application" (the extension saw a submit button pressed, then a confirmation)
CLOSED = ("rejected", "withdrawn", "missed", "ghosted", "expired")
ONWARD = ("applied", "oa", "interview", "offer", "rejected", "ghosted", "withdrawn", "expired")


CO_SUFFIX = re.compile(r"\b(inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|technologies|technology|labs?|group|holdings|usa|us|the)\b", re.I)
ROLE_STOP = {"intern", "internship", "summer", "fall", "spring", "winter", "co", "op", "coop", "the", "and", "of", "for", "a", "an", "to", "in", "at", "with", "remote", "hybrid", "onsite"}


def co_key(s):
    """Company name without legal suffixes, so "Acme Robotics, Inc." and the Greenhouse slug "acmerobotics" agree."""
    return re.sub(r"[^a-z0-9]", "", CO_SUFFIX.sub(" ", (s or "").lower()))


def role_words(s):
    w = re.findall(r"[a-z0-9]+", (s or "").lower())
    out = set()
    for x in w:
        if x in ROLE_STOP or re.fullmatch(r"20\d\d", x):
            continue
        while len(x) > 4 and re.search(r"(ing|er|s)$", x):  # engineering / engineer / engineers -> engine
            x = re.sub(r"(ing|er|s)$", "", x)
        out.add(x)
    return out


DEGREE = {"master", "masters", "ms", "msc", "phd", "bachelor", "bachelors", "bs", "ba", "undergraduate", "graduate", "grad", "mba", "s"}


def near(state, company, role, url=""):
    """The tracked application this company and role most likely mean, when the exact match fails: same company (suffixes
    ignored, or one name inside the other) and role words that overlap by 60% or more, leaving out the degree and the
    city some sites put in the title. Only one clear winner counts."""
    ck = co_key(clean_company(company, url))
    if len(ck) < 3:
        return None
    rw, best, score, tie, close = role_words(role), None, 0.0, False, []
    for a in (state or {}).get("apps") or []:
        ak = co_key(a.get("company"))
        if not ak or not (ak == ck or (min(len(ak), len(ck)) >= 4 and (ak in ck or ck in ak))):
            continue
        if same_job(a.get("url"), url) is False:
            continue  # both carry the employer's number and they differ: another job
        aw, extra = role_words(a.get("role")), DEGREE | role_words(a.get("location"))
        mine, aw = (rw - extra, aw - extra) if rw - extra and aw - extra else (rw, aw)
        j = len(mine & aw) / max(1, len(mine | aw)) if mine else 0.0
        if j >= 0.6:
            close.append({"id": a.get("id"), "company": a.get("company"), "role": a.get("role"), "status": a.get("status")})
        if j > score:
            best, score, tie = a, j, False
        elif j == score and j > 0:
            tie = True
    if best is None or score < 0.6:
        return None
    if tie:
        return {"ambiguous": True, "options": close[:5]}
    hist = best.get("history") or []
    applied = next((h.get("d") for h in hist if h.get("s") == "applied"), "") or best.get("applied") or ""
    return {"id": best.get("id"), "status": best.get("status"), "company": best.get("company"), "role": best.get("role"), "applied": applied, "pending": False}


# ---- the postings you opened from the tracker, newest last; memory only, forgotten after two hours
OPENED = []
OPEN_FOR = dt.timedelta(hours=2)


def opened(app_id):
    now = dt.datetime.now()
    with LOCK:
        OPENED[:] = [(i, t) for i, t in OPENED if i != app_id and now - t < OPEN_FOR][-9:] + [(str(app_id), now)]


def by_role(state, role, hint=None):
    """The page names the job but not the employer (SuccessFactors). (application, certain): certain when it is also the
    posting you came from or opened from the tracker; otherwise the only saved job with that title, to be asked about."""
    rw, fits = role_words(role), []
    for a in (state or {}).get("apps") or []:
        if a.get("status") != "saved" or not rw:
            continue
        extra = DEGREE | role_words(a.get("location"))
        x, y = rw - extra, role_words(a.get("role")) - extra
        if x and y and len(x & y) / len(x | y) >= 0.6:
            fits.append(a)
    h, now = hint if isinstance(hint, dict) else {}, dt.datetime.now()
    recent = {i for i, t in OPENED if now - t < OPEN_FOR}
    near_by = [a for a in fits if a.get("id") in recent or same_job(a.get("url"), str(h.get("url") or "")) or (h.get("url") and url_key(a.get("url")) == url_key(canonical_url(str(h["url"]))))]
    a = near_by[0] if len(near_by) == 1 else fits[0] if len(fits) == 1 and not near_by else None
    return (a and {"id": a["id"], "status": "saved", "company": a.get("company"), "role": a.get("role"), "applied": "", "pending": False}), len(near_by) == 1


def likely(state, body):
    """When the confirmation does not say which job it was: the posting you came from in Chrome (hint), else the saved
    job you opened from the tracker last. It is only ever asked, never recorded: "Was it this one?" """
    apps = [a for a in (state or {}).get("apps") or [] if a.get("status") == "saved"]
    h = body.get("hint") if isinstance(body.get("hint"), dict) else {}
    if h.get("role") or h.get("url"):
        m = find({"apps": apps}, str(h.get("url") or ""), str(h.get("company") or ""), str(h.get("role") or "")) or near({"apps": apps}, str(h.get("company") or ""), str(h.get("role") or ""), str(h.get("url") or ""))
        if m and not m.get("ambiguous") and not m.get("pending"):
            return m
    ck, now = co_key(str(body.get("company") or "")), dt.datetime.now()
    for i, t in reversed(list(OPENED)):
        a = next((x for x in apps if x.get("id") == i), None)
        ak = co_key((a or {}).get("company"))
        if a and now - t < OPEN_FOR and (not ck or ak == ck or (min(len(ak), len(ck)) >= 4 and (ak in ck or ck in ak))):
            return {"id": a["id"], "status": "saved", "company": a.get("company"), "role": a.get("role"), "applied": "", "pending": False}
    return None


# A heading of the form or of the thank-you page, not a job title.
NOT_A_ROLE = re.compile(r"^\W*(?:(?:career|job) opportunit(?:y|ies)|careers?|jobs?|(?:my |your |job |online )?application(?: (?:form|submitted|received|complete|questions|status))?|apply(?: now| online)?|(?:candidate|my) (?:profile|home|account|information|experience)"
                        r"|sign in|log ?in|welcome\b.*|home|thank(?:s| you)\b.*|success|confirmation|congratulations\b.*|review(?: and submit)?|submit)\W*$", re.I)


def real_role(role):
    return "" if NOT_A_ROLE.match(role or "") else (role or "")


# ---- applications that went out, with nobody saying which job they were
UNSURE_DAYS, UNSURE_MAX = 14, 20


def _forget(d, url="", app_id="", item=""):
    """Drop the questions that this answer settles. True when something was dropped."""
    u, had = canonical_url(url) if url else "", d.get("unsure") or []
    left = [x for x in had if not (x["id"] == item or (u and x["url"] == u) or (app_id and any(o["id"] == app_id for o in x["options"])))]
    if len(left) != len(had):
        d["unsure"] = left
        return True
    return False


def wait_for_answer(body, match=None):
    """The card on the job site asks which job was sent, and it closes with the page. The question is kept here too, and
    the Dashboard asks it until you answer, so an application that went out is never lost."""
    m = match or {}
    options = [{"id": str(o["id"]), "role": str(o.get("role") or "")[:200], "company": str(o.get("company") or m.get("company") or body.get("company") or "")[:120]}
               for o in (m.get("options") or ([m] if m.get("id") else []))][:6]
    c = {"id": secrets.token_hex(6), "at": dt.datetime.now().astimezone().isoformat(timespec="seconds"), "company": str(body.get("company") or "").strip()[:120],
         "role": real_role(str(body.get("role") or "")[:200]), "url": canonical_url(str(body.get("url") or "")), "options": options}
    with LOCK:
        d = _read()
        same = lambda x: x["at"][:10] == c["at"][:10] and (x["url"], x["company"], x["role"]) == (c["url"], c["company"], c["role"])
        d["unsure"] = ([x for x in d.get("unsure") or [] if not same(x)] + [c])[-UNSURE_MAX:]
        _write(d)


def unsure():
    old = (dt.datetime.now() - dt.timedelta(days=UNSURE_DAYS)).isoformat()
    return [x for x in _read().get("unsure") or [] if x["at"][:19] >= old[:19]]


def settle(item, app_id, state):
    """Answered on the Dashboard: one of your jobs (it becomes Applied on the day it was sent), or none of them."""
    x = next((x for x in unsure() if x["id"] == item), None)
    if not x:
        raise ValueError("That question was already answered.")
    if app_id:
        res, _ = submitted({"appId": app_id}, state, at=x["at"])
        if res not in ("marked", "already"):
            raise ValueError("That job is no longer in your tracker.")
    with LOCK:
        d = _read()
        if _forget(d, item=item):
            _write(d)


def submitted(body, state, at=None):
    """Record a submitted application. Returns (result, match):
    "marked"  - a saved application (or a clip still waiting) is queued to become Applied today;
    "already" - it is already Applied or further along, so nothing changes;
    "ambiguous" - two or more tracked roles at this company fit equally well; nothing changes, the person picks;
    "confirm" - the page does not name the job, but you just came from one: nothing changes until you say yes;
    "new"     - nothing matches: the caller adds it as a new clip with status Applied (needs company and role).
    appId: the job you confirmed on that question."""
    url, company, role = str(body.get("url") or ""), str(body.get("company") or "")[:120], real_role(str(body.get("role") or "")[:200])
    if body.get("appId"):
        m = next(({"id": a["id"], "status": a.get("status"), "company": a.get("company"), "role": a.get("role"), "applied": a.get("applied") or "", "pending": False}
                  for a in (state or {}).get("apps") or [] if a.get("id") == body["appId"]), None)
    else:
        m = find(state, url, company, role) or near(state, company, role, url)
        if not m and role.strip() and not company.strip():
            m, certain = by_role(state, role, body.get("hint"))
            if m and not certain:
                return "confirm", m
    if not m:
        guess = None if company.strip() and role.strip() else likely(state, body)
        return ("confirm", guess) if guess else ("new", None)
    if m.get("ambiguous"):
        return "ambiguous", m  # two tracked roles fit equally well: the person picks, nothing changes here
    with LOCK:
        d = _read()
        if m["pending"]:
            for c in d["pending"]:
                if c.get("id") == m["id"] and c.get("status") != "applied":
                    c["status"] = "applied"; _write(d)
            return "marked", m
        if m["status"] in ONWARD and not (m["status"] in ("withdrawn", "missed", "expired") and not m["applied"]):
            return "already", m  # closed before it was ever sent is not "already applied"
        if not any(c.get("kind") == "applied" and c.get("appId") == m["id"] for c in d["pending"]):
            d["pending"].append({"id": secrets.token_hex(6), "kind": "applied", "appId": m["id"], "company": m["company"], "role": m["role"],
                                 "url": canonical_url(url), "at": at or dt.datetime.now().astimezone().isoformat(timespec="seconds")})
            _forget(d, url, m["id"] if body.get("appId") else "")
            _write(d)
    return "marked", m



# ---- "Update from this email": you confirmed a stage in the popup
STAGES = ("applied", "oa", "interview", "offer", "rejected")


def stage(body, state):
    """Queue a stage change for the open tracker page (with Undo there). auto: applied from an email that left no doubt
    (mailread's "sure"), otherwise you pressed the button. The email itself is not kept."""
    st, d, due = str(body.get("stage") or ""), _date(body.get("date")), _date(body.get("due"))
    if st not in STAGES:
        raise ValueError("Choose what the email says.")
    a = next((x for x in (state or {}).get("apps") or [] if x.get("id") == body.get("appId")), None)
    if not a:
        raise ValueError("Choose the application this email is about.")
    c = {"id": secrets.token_hex(6), "kind": "stage", "appId": a["id"], "company": a.get("company"), "role": a.get("role"), "stage": st,
         "date": min(d or dt.date.today().isoformat(), dt.date.today().isoformat()), "due": due if st == "oa" else "", "auto": bool(body.get("auto")),
         "at": dt.datetime.now().astimezone().isoformat(timespec="seconds")}
    with LOCK:
        d = _read()
        d["pending"] = [x for x in d["pending"] if not (x.get("kind") == "stage" and x.get("appId") == a["id"])] + [c]
        _write(d)
    return c


def unstage(body, state):
    """Undo from the extension. A change the page has not picked up yet is dropped; otherwise the page takes it back,
    and only while it is still that application's latest step."""
    st, d, i = str(body.get("stage") or ""), _date(body.get("date")), str(body.get("id") or "")
    a = next((x for x in (state or {}).get("apps") or [] if x.get("id") == body.get("appId")), None)
    if st not in STAGES or not a or not i:
        raise ValueError("Nothing to undo.")
    with LOCK:
        q = _read()
        left = [x for x in q["pending"] if x.get("id") != i]
        if len(left) == len(q["pending"]):
            left.append({"id": secrets.token_hex(6), "kind": "unstage", "appId": a["id"], "company": a.get("company"), "role": a.get("role"),
                         "stage": st, "date": d, "at": dt.datetime.now().astimezone().isoformat(timespec="seconds")})
        q["pending"] = left
        _write(q)
    return {"appId": a["id"]}
