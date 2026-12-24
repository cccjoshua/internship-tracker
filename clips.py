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
    u, k = url_key(canonical_url(url) or url), norm(company) + "|" + norm(role)
    for a in (state or {}).get("apps") or []:
        if (u and url_key(a.get("url")) == u) or (norm(a.get("company")) + "|" + norm(a.get("role")) == k and norm(company)):
            hist = a.get("history") or []
            applied = next((h.get("d") for h in hist if h.get("s") == "applied"), "") or a.get("applied") or ""
            return {"id": a.get("id"), "status": a.get("status"), "company": a.get("company"), "role": a.get("role"), "applied": applied, "pending": False}
    for c in pending():
        if (u and url_key(c.get("url")) == u) or (norm(c.get("company")) + "|" + norm(c.get("role")) == k and norm(company)):
            return {"id": c["id"], "status": c.get("status", "saved"), "company": c.get("company"), "role": c.get("role"), "applied": "", "pending": True}
    return None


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
    return {"skillsFound": sorted(k for k, r in fetcher.SKILL_RE.items() if r.search(text)) if ok else [],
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
        _write(d)
    return c, None


# ---- "I just submitted an application" (the extension saw a submit button pressed, then a confirmation)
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


def near(state, company, role):
    """The tracked application this company and role most likely mean, when the exact match fails: same company (suffixes
    ignored, or one name inside the other) and role words that overlap by 60% or more. Only one clear winner counts."""
    ck = co_key(company)
    if len(ck) < 3:
        return None
    rw, best, score, tie, close = role_words(role), None, 0.0, False, []
    for a in (state or {}).get("apps") or []:
        ak = co_key(a.get("company"))
        if not ak or not (ak == ck or (min(len(ak), len(ck)) >= 4 and (ak in ck or ck in ak))):
            continue
        aw = role_words(a.get("role"))
        j = len(rw & aw) / max(1, len(rw | aw)) if rw else 0.0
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


def submitted(body, state):
    """Record a submitted application. Returns (result, match):
    "marked"  - a saved application (or a clip still waiting) is queued to become Applied today;
    "already" - it is already Applied or further along, so nothing changes;
    "ambiguous" - two or more tracked roles at this company fit equally well; nothing changes, the person picks;
    "new"     - nothing matches: the caller adds it as a new clip with status Applied (needs company and role)."""
    url, company, role = str(body.get("url") or ""), str(body.get("company") or "")[:120], str(body.get("role") or "")[:200]
    m = find(state, url, company, role) or near(state, company, role)
    if not m:
        return "new", None
    if m.get("ambiguous"):
        return "ambiguous", m  # two tracked roles fit equally well: the person picks, nothing changes here
    with LOCK:
        d = _read()
        if m["pending"]:
            for c in d["pending"]:
                if c.get("id") == m["id"] and c.get("status") != "applied":
                    c["status"] = "applied"; _write(d)
            return "marked", m
        if m["status"] in ONWARD:
            return "already", m
        if not any(c.get("kind") == "applied" and c.get("appId") == m["id"] for c in d["pending"]):
            d["pending"].append({"id": secrets.token_hex(6), "kind": "applied", "appId": m["id"], "company": m["company"], "role": m["role"],
                                 "url": canonical_url(url), "at": dt.datetime.now().astimezone().isoformat(timespec="seconds")})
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
