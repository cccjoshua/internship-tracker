#!/usr/bin/env python3
"""Local server for the Internship Application Tracker.

Run:  python3 server.py            (opens http://127.0.0.1:8765)
      python3 server.py --port 9000 --no-browser --data /path/to/data

Files (all in the data folder, which is git-ignored):
- tracker.json   your applications, settings and dismissed listings. Written
                 atomically. Every save carries the revision it was based on;
                 a save based on an older revision is refused (HTTP 409) and the
                 page merges both versions instead of overwriting either.
- listings.json  job listings from the scheduled refresh. Only the refresh
                 writes it, so a refresh never conflicts with your edits.
- backups/       copies of tracker.json: at most one every 30 minutes while you
                 work, plus one before every delete, import, restore or clear.
                 All from the last 3 days are kept; older ones are thinned to
                 one per day and removed after 60 days.
- cache/         downloaded feed, H-1B index and posting-text cache.

- profile.json    your Profile: the only source of facts for resumes and match scores.
- ai/, resumes/, letters/, exports/, secrets.json   Claude API results, resume and cover letter drafts, exported files and
                 the API key (see ai.py). Never served as files.

Also serves /calendar.ics (deadlines, next steps and interviews) for a calendar
subscription. Listens on 127.0.0.1 only and refuses cross-origin writes.
When started by launchd it exits after its own code changes, so KeepAlive restarts it with the new code.
Uses only the Python standard library (Python 3.8+).
"""
import argparse
import datetime as dt
import errno
import hashlib
import http.server
import json
import os
import platform
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import traceback
import urllib.parse
import webbrowser

import ai
import clips
import mailread
import fetcher
import fullbackup
import reach
import resume_export
import safeio
import search

VERSION = "1.19.0"  # the newest heading in CHANGELOG.md; tests/test_release.py keeps them the same
REPO = "cccjoshua/internship-tracker"
ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")  # the page: HTML, JavaScript, CSS and icons
PAGE = "internship-tracker.html"
# The page's own files only: web/*.js|css|svg|png|ico|webmanifest, web/app/*.js and web/studio/*.js. Nothing else under the repository is served.
STATIC_PATH = re.compile(r"^/((?:app/|studio/)?[a-z0-9][a-z0-9.-]*\.(js|css|svg|png|ico|webmanifest))$")
CTYPES = {"js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "svg": "image/svg+xml", "png": "image/png", "ico": "image/x-icon", "webmanifest": "application/manifest+json"}
LOCAL_HOSTS = ("127.0.0.1", "localhost", "[::1]")
BACKUP_EVERY = dt.timedelta(minutes=30)
KEEP_ALL_DAYS = 3
KEEP_MAX_DAYS = 60
MAX_BODY = 20 * 1024 * 1024  # 20 MB
# The page runs only its own scripts and talks only to this server: no inline scripts, no third-party code,
# and no other site may frame it (clickjacking). Inline styles stay allowed for the views' computed widths.
PAGE_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; "
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}
BACKUP_NAME = re.compile(r"^tracker-\d{4}-\d{2}-\d{2}(-\d{6})?\.json$")
LOCK = threading.Lock()           # tracker.json
PROFILE_LOCK = threading.Lock()   # profile.json
LISTINGS_LOCK = threading.Lock()  # listings.json
FETCH_LOCK = threading.Lock()     # one refresh at a time

DATA_DIR = STATE = LISTINGS = BACKUPS = PROFILE = ""


def configure(data_dir):
    """Point the server (and the fetcher's cache and the AI module) at a data folder."""
    global DATA_DIR, STATE, LISTINGS, BACKUPS, PROFILE
    DATA_DIR = os.path.abspath(data_dir)
    STATE = os.path.join(DATA_DIR, "tracker.json")
    LISTINGS = os.path.join(DATA_DIR, "listings.json")
    BACKUPS = os.path.join(DATA_DIR, "backups")
    PROFILE = os.path.join(DATA_DIR, "profile.json")
    fetcher.CACHE = os.path.join(DATA_DIR, "cache")
    ai.configure(DATA_DIR)
    clips.configure(DATA_DIR)


configure(os.environ.get("IAT_DATA_DIR") or os.path.join(ROOT, "data"))


# ---------------------------------------------------------------- files
def _read(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _write(path, data):
    safeio.write_json(path, data, indent=2)


def load_state():
    return _read(STATE)


LISTINGS_NOTICE = {"text": ""}


def load_listings():
    """listings.json can always be rebuilt by a refresh. An unreadable file is copied aside once and reported."""
    try:
        d = _read(LISTINGS) or {}
        LISTINGS_NOTICE["text"] = ""
        return d
    except (OSError, ValueError) as e:
        if os.path.exists(LISTINGS):
            if not LISTINGS_NOTICE["text"]:
                quarantine(LISTINGS)
                print(f"listings.json could not be read ({e}); copied to backups/corrupt/", flush=True)
            LISTINGS_NOTICE["text"] = "The listings file could not be read. A copy was put in data/backups/corrupt/, and the next refresh rebuilds it."
        return {}


def write_state(data):
    _write(STATE, data)


def migrate_files():
    """Older versions kept listings inside tracker.json. Move them to listings.json once."""
    with LOCK, LISTINGS_LOCK:
        try:
            state = load_state()
        except (OSError, ValueError):
            return
        if not state or ("listings" not in state and "fetch" not in state):
            return
        backup(force=True)
        old = state.pop("listings", None) or []
        feed = [fetcher.upgrade_listing(l) for l in old if l.get("source") == "simplify"]
        manual = [l for l in old if l.get("source") != "simplify"]
        state["manualListings"] = (state.get("manualListings") or []) + manual
        listings = load_listings()
        listings.setdefault("listings", feed)
        listings.setdefault("fetch", state.pop("fetch", None))
        state.pop("fetch", None)
        listings.setdefault("closures", [])
        listings["liveChecked"] = {a["id"]: a["liveAt"] for a in state.get("apps") or [] if a.get("id") and a.get("liveAt")}
        listings["lrev"] = int(listings.get("lrev", 0) or 0) + 1
        settings = state.setdefault("settings", {})
        if state.get("apps"):
            settings["onboarded"] = True
        state["rev"] = int(state.get("rev", 0) or 0) + 1
        _write(LISTINGS, listings)
        write_state(state)
        print(f"Moved {len(feed)} listings to {LISTINGS}", flush=True)


# ---------------------------------------------------------------- backups
def _backup_time(name):
    stem = name[len("tracker-"):-len(".json")]
    fmt = "%Y-%m-%d-%H%M%S" if len(stem) > 10 else "%Y-%m-%d"
    return dt.datetime.strptime(stem, fmt)


def list_backups():
    if not os.path.isdir(BACKUPS):
        return []
    names = [n for n in os.listdir(BACKUPS) if BACKUP_NAME.match(n)]
    return sorted(names, key=_backup_time, reverse=True)


def prune_backups(now=None):
    now = now or dt.datetime.now()
    seen_days = set()
    for name in list_backups():  # newest first
        t = _backup_time(name)
        age = now - t
        day = t.date()
        keep = age <= dt.timedelta(days=KEEP_ALL_DAYS) or (age <= dt.timedelta(days=KEEP_MAX_DAYS) and day not in seen_days)
        seen_days.add(day)
        if not keep:
            os.remove(os.path.join(BACKUPS, name))


def copy_whole(src, dst):
    """A copy that is there completely or not at all, also when the computer stops halfway."""
    with open(src, "rb") as f:
        safeio.write_bytes(dst, f.read())


def readable_backup(name):
    """A copy cut short by a crash of an older version is not offered for a restore."""
    try:
        with open(os.path.join(BACKUPS, name), "rb") as f:
            f.seek(0, os.SEEK_END)
            f.seek(max(0, f.tell() - 16))
            return f.read().rstrip().endswith(b"}")
    except OSError:
        return False


def backup(force=False):
    """Copy the current state into backups/ if forced or the last backup is old enough."""
    if not os.path.exists(STATE):
        return
    os.makedirs(BACKUPS, exist_ok=True)
    existing = list_backups()
    now = dt.datetime.now()
    if not force and existing and now - _backup_time(existing[0]) < BACKUP_EVERY:
        return
    target = os.path.join(BACKUPS, f"tracker-{now:%Y-%m-%d-%H%M%S}.json")
    if not os.path.exists(target):
        copy_whole(STATE, target)
    prune_backups(now)


def web_build():
    """Changes whenever a file of the page does, so a page left open across an update can say so."""
    m = 0.0
    for d, _, fs in os.walk(WEB):
        for f in fs:
            if f.endswith((".js", ".css", ".html")):
                try:
                    m = max(m, os.path.getmtime(os.path.join(d, f)))
                except OSError:
                    pass
    return str(int(m))


# ---------------------------------------------------------------- refresh
def profile_skills(prof):
    """Skills the Profile names: its skills lines, and the tools of each job, project and course."""
    prof = prof or {}
    text = [str(x.get("value") or "") for x in prof.get("skills") or [] if isinstance(x, dict)]
    for sec in ("experience", "projects", "leadership", "education"):
        text += [str(e.get(k) or "") for e in prof.get(sec) or [] if isinstance(e, dict) and not e.get("hidden") for k in ("tech", "coursework")]
    return fetcher.skills_in("\n".join(text)) if any(t.strip() for t in text) else []


def with_profile_filters(user):
    """The refresh gates follow Profile → What you are looking for (term, regions, degree levels) when set."""
    try:
        prof = load_profile() or {}
    except Exception:
        prof = {}
    pref = prof.get("preferences") or {}
    settings = dict((user or {}).get("settings") or {})
    if pref.get("terms") and not settings.get("terms"):
        settings["terms"] = [t.strip() for t in str(pref["terms"]).split(",") if t.strip()]
    if pref.get("regions") and not settings.get("regions"):
        settings["regions"] = list(pref["regions"])
    deg = {"Bachelor": "Bachelor's", "Master": "Master's", "PhD": "PhD", "MBA": "MBA"}
    if pref.get("usCitizen") is True:
        settings["usCitizen"] = True  # citizenship-only roles are open to you, so they stay in the list
    if pref.get("degreePursuing") and not settings.get("degreeLevels"):
        # Only the degree you are pursuing: an internship for Bachelor's students only is not open to a Master's
        # student, even one who holds a Bachelor's. Listings that name no degree stay.
        settings["degreeLevels"] = [deg.get(pref["degreePursuing"], pref["degreePursuing"])]
    if pref.get("workCountries"):
        settings["workCountries"] = pref["workCountries"]  # jobs abroad you can already work in need no permit
    mine = profile_skills(prof)
    if mine:
        settings["mySkills"] = mine  # the Profile's skills, as the page uses them; the ones ticked at setup stand in until then
    return dict(user or {}, settings=settings)


FETCH_STATE = {"running": False, "startedAt": None, "step": "", "done": 0, "total": 0}


def _progress(step, done=0, total=0):
    FETCH_STATE.update(step=step, done=done, total=total)


def fetch_status():
    """What the page shows in the New listings status line, for scheduled refreshes too."""
    f = load_listings().get("fetch") or {}
    try:
        hours = float(((load_state() or {}).get("settings") or {}).get("fetchHours") or 2)
    except (OSError, ValueError, TypeError):
        hours = 2.0
    nxt = None
    if f.get("at"):
        try:
            nxt = (dt.datetime.fromisoformat(f["at"]) + dt.timedelta(hours=max(0.5, hours))).isoformat(timespec="seconds")
        except ValueError:
            pass
    return dict(FETCH_STATE, lastAt=f.get("at"), lastError=f.get("error"), usingCache=bool(f.get("usingCache")), nextAt=nxt)


def run_fetch():
    """Download and describe listings, then write listings.json. Never writes tracker.json.
    One refresh at a time in this process (FETCH_LOCK) and across processes (a file lock in the data folder),
    so `python3 fetcher.py` in Terminal cannot race the scheduled refresh."""
    if not FETCH_LOCK.acquire(blocking=False):
        return {"busy": True}
    try:
        with fetcher.refresh_lock(DATA_DIR) as got:
            if not got:
                return {"busy": True}
            FETCH_STATE.update(running=True, startedAt=dt.datetime.now().astimezone().isoformat(timespec="seconds"), step="Starting", done=0, total=0)
            try:
                user = load_state() or {}
            except (OSError, ValueError):
                user = {}
            before = load_listings()
            try:
                result = fetcher.refresh(with_profile_filters(user), before, log=lambda m: print(m, flush=True), progress=_progress)
                error = None
            except Exception as e:
                print(traceback.format_exc(), flush=True)
                result, error = None, e
            _progress("Saving")
            with LISTINGS_LOCK:
                current = load_listings()
                try:
                    user = load_state() or {}  # latest tracked and dismissed, read only
                except (OSError, ValueError):
                    pass
                out = fetcher.apply(user, current, result) if result else fetcher.failed(current, error)
                _write(LISTINGS, out)
                LISTINGS_NOTICE["text"] = ""
            if result:
                notify_strong(out.get("listings"), with_profile_filters(user))
            return out["fetch"]
    finally:
        FETCH_STATE.update(running=False, step="", done=0, total=0)
        FETCH_LOCK.release()


def strong_new(listings, user):
    """New listings from this refresh worth a heads-up: a field you want, at least 3 skills named and two thirds of them in
    your Profile, nothing that rules you out. Counts, not a score: the match is worked out in one place, by the page."""
    st = (user or {}).get("settings") or {}
    out = []
    for l in listings or []:
        if not l.get("isNew"):
            continue
        c = fetcher.signals(l, st)
        have, n = len(c["matched"]), len(c["matched"]) + len(c["missing"])
        if n >= 3 and have * 3 >= n * 2 and c["track"] in fetcher.settings_of(st)["targets"] and not c["hard"] and not c["permit"]:
            out.append((have / n, n, l))
    out.sort(key=lambda x: (-x[0], -x[1]))
    return [l for _, _, l in out]


def notify_strong(listings, user):
    """A Mac notification for new strong matches (Settings › Notifications). Silent elsewhere and in tests."""
    st = (user or {}).get("settings") or {}
    if st.get("notifyNew") is False or sys.platform != "darwin" or os.environ.get("IAT_NO_NOTIFY"):
        return None
    hits = strong_new(listings, user)
    if not hits:
        return None
    names = ", ".join(dict.fromkeys(l.get("company") or "" for l in hits[:3]))
    msg = (f"{len(hits)} new listing{'s' if len(hits) > 1 else ''} asking mostly for skills you have: {names}" + (" and more" if len(hits) > 3 else "")).replace("\\", "").replace('"', "'")
    try:
        subprocess.run(["osascript", "-e", f'display notification "{msg}" with title "Internship Tracker" subtitle "New listings"'], timeout=5, check=False,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:  # a notification must never break a refresh
        pass
    return msg


CLOSED_STAGES = ("rejected", "withdrawn", "missed", "ghosted", "expired")
REMIND_HOUR = 8  # the morning reminder goes out on the first check at or after 8:00 local time


def _days(iso_date, today):
    try:
        return (dt.date.fromisoformat(str(iso_date)[:10]) - today).days
    except ValueError:
        return None


def reminder_lines(user, today):
    """What the morning reminder says: the same items the page's Dashboard counts, for today and tomorrow.
    Deadlines of jobs not sent yet, next steps due today, interviews today or tomorrow, and follow-ups due."""
    st = (user or {}).get("settings") or {}
    fu_days, stale_days = int(st.get("followUpDays") or 14), int(st.get("staleDays") or 45)
    lines, follow = [], []
    for a in (user or {}).get("apps") or []:
        if not isinstance(a, dict) or a.get("status") in CLOSED_STAGES:
            continue
        co = (a.get("company") or "an application").strip()
        if a.get("status") == "saved" and a.get("deadline"):
            n = _days(a["deadline"], today)
            if n in (0, 1):
                lines.append((n, f"Apply by {'today' if n == 0 else 'tomorrow'}: {co}"))
        if a.get("nextText") and a.get("nextDate") and _days(a["nextDate"], today) == 0:
            lines.append((0, f"{co}: {a['nextText']}"))
        for r in a.get("rounds") or []:
            n = _days((r or {}).get("date") or "", today)
            if n in (0, 1):
                at = f" at {r['time']}" if r.get("time") else ""
                lines.append((n, f"Interview {'today' if n == 0 else 'tomorrow'}{at}: {co}"))
        if a.get("status") == "applied":
            snooze = _days(a.get("snoozeUntil") or "", today)
            if snooze is not None and snooze > 0:
                continue
            hist = a.get("history") or []
            last = max([d for d in ((hist[-1] or {}).get("d") if hist else a.get("applied"), a.get("followedUp")) if d] or [""])
            q = _days(last, today) if last else None
            if q is not None and fu_days <= -q < stale_days:
                follow.append(co)
    lines.sort(key=lambda x: x[0])
    out = [t for _, t in lines]
    if follow:
        out.append(f"{len(follow)} follow-up{'s' if len(follow) > 1 else ''} due: {', '.join(follow[:3])}{' and more' if len(follow) > 3 else ''}")
    return out


def daily_reminder(user, now):
    """Once a day after REMIND_HOUR, one Mac notification with what is due (Settings › Notifications).
    Works with the window closed, since the server sends it. Silent elsewhere, in tests and when there is nothing."""
    st = (user or {}).get("settings") or {}
    if st.get("remindDue") is False or sys.platform != "darwin" or os.environ.get("IAT_NO_NOTIFY") or now.hour < REMIND_HOUR:
        return None
    mark = os.path.join(DATA_DIR, "reminded.json")
    today = now.date()
    if (_read(mark) or {}).get("day") == today.isoformat():
        return None
    _write(mark, {"day": today.isoformat()})
    lines = reminder_lines(user, today)
    if not lines:
        return None
    body = (" · ".join(lines[:3]) + (f" · {len(lines) - 3} more" if len(lines) > 3 else "")).replace("\\", "").replace('"', "'")
    title = f"{len(lines)} thing{'s' if len(lines) > 1 else ''} due"
    try:
        subprocess.run(["osascript", "-e", f'display notification "{body}" with title "Internship Tracker" subtitle "{title}"'], timeout=5, check=False,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:  # a reminder must never break the scheduler
        pass
    return body


def refresh_due(now, last_iso, hours):
    """Is a scheduled refresh due? `now` is an aware datetime; `last_iso` the last refresh time (ISO) or None."""
    if not last_iso:
        return True
    try:
        last = dt.datetime.fromisoformat(last_iso)
    except ValueError:
        return True
    if last.tzinfo is None:
        last = last.astimezone()
    try:
        hours = float(hours or 2)
    except (TypeError, ValueError):
        hours = 2.0
    return now - last >= dt.timedelta(hours=max(0.5, hours)) or last > now + dt.timedelta(minutes=5)  # clock moved back: refresh


TICK = 30  # seconds
def scheduler():
    """Checks every 30 seconds against the wall clock, so after the Mac wakes a due refresh starts within about 30 s.
    Posting change checks run at most every 5 minutes (they decide themselves whether a day has passed)."""
    time.sleep(5)
    last_wall, last_changes = time.time(), 0.0
    while True:
        try:
            now_wall = time.time()
            if now_wall - last_wall > TICK + 120:
                print(f"Woke up after {int((now_wall - last_wall) / 60)} min; checking whether a refresh is due.", flush=True)
            last_wall = now_wall
            state = load_state() or {}
            last = (load_listings().get("fetch") or {}).get("at")
            if refresh_due(dt.datetime.now().astimezone(), last, (state.get("settings") or {}).get("fetchHours")):
                run_fetch()
            daily_reminder(state, dt.datetime.now().astimezone())
            if now_wall - last_changes >= 300:
                last_changes = now_wall
                ai.check_changes(log=lambda m: print(m, flush=True))  # once a day: did analyzed postings change or close? (no AI calls)
        except Exception:
            print(traceback.format_exc(), flush=True)
        time.sleep(TICK)


def import_h1b(data, filename):
    """Load a USCIS H-1B Employer Data Hub file and update every listing's H-1B count right away."""
    meta = fetcher.import_h1b(data, filename)
    h1b = fetcher.H1B(lambda m: None)
    with LISTINGS_LOCK:
        cur = load_listings()
        for l in cur.get("listings") or []:
            l["h1b"] = h1b.lookup(l.get("company"))
        if cur.get("fetch"):
            cur["fetch"]["h1b"] = meta["label"]
        cur["lrev"] = int(cur.get("lrev", 0) or 0) + 1
        _write(LISTINGS, cur)
    return meta


def import_lca(data, filename):
    """Add a quarterly DOL LCA disclosure file and update every listing's recent-filings count right away."""
    meta = fetcher.import_lca(data, filename)
    lca = fetcher.LCA()
    with LISTINGS_LOCK:
        cur = load_listings()
        for l in cur.get("listings") or []:
            l["lca"], l["lcaAll"] = lca.lookup_both(l.get("company"))
            l["lcaLevels"] = lca.lookup_levels(l.get("company"))
            if l["lca"] is not None and lca.last_how == "approx":
                l["lcaApprox"] = True
            else:
                l.pop("lcaApprox", None)
        if cur.get("fetch"):
            cur["fetch"]["lca"] = meta["label"]
        cur["lrev"] = int(cur.get("lrev", 0) or 0) + 1
        _write(LISTINGS, cur)
    return meta


# ---------------------------------------------------------------- sponsorship records for a name you give
_SPONSOR_IDX = {"key": None, "h1b": None, "lca": None}


def sponsor_lookup(name):
    """H-1B approvals, recent H-1B filings and their wage levels for one employer name (for example its legal name,
    when the listing uses a brand). Index files are reloaded when they change."""
    paths = [os.path.join(fetcher.CACHE, f) for f in ("h1b_index.json", "lca_index.json")]
    key = tuple(os.path.getmtime(p) if os.path.exists(p) else 0 for p in paths)
    if _SPONSOR_IDX["key"] != key:
        _SPONSOR_IDX.update(key=key, h1b=fetcher.H1B(lambda *a, **k: None), lca=fetcher.LCA())
    h1b, lca = _SPONSOR_IDX["h1b"], _SPONSOR_IDX["lca"]
    n = h1b.lookup(name)
    out = {"name": name, "h1b": n, "h1bApprox": n is not None and h1b.last_how == "approx"}
    t, a = lca.lookup_both(name)
    out.update(lca=t, lcaAll=a, lcaApprox=t is not None and lca.last_how == "approx", lcaLevels=lca.lookup_levels(name))
    return out


# ---------------------------------------------------------------- calendar
CLOSED = {"rejected", "withdrawn", "missed", "ghosted", "expired"}


def _ics_text(s):
    return (s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")


def _fold(line):
    out, b = [], line.encode("utf-8")
    while len(b) > 75:
        cut = 75 if not out else 74
        while cut > 0 and (b[cut] & 0xC0) == 0x80:  # do not split a UTF-8 character
            cut -= 1
        out.append(b[:cut].decode("utf-8"))
        b = b[cut:]
    out.append(b.decode("utf-8"))
    return "\r\n ".join(out)


def _date(s):
    try:
        return dt.date.fromisoformat(s)
    except (TypeError, ValueError):
        return None


def calendar(state, now=None):
    """iCalendar text: deadlines of saved applications, next steps and interview rounds."""
    now = now or dt.datetime.now(dt.timezone.utc)
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Internship Tracker//EN", "CALSCALE:GREGORIAN",
             "METHOD:PUBLISH", "X-WR-CALNAME:Internship Tracker", "REFRESH-INTERVAL;VALUE=DURATION:PT1H"]

    def event(uid, summary, day, time_=None, desc="", url=""):
        lines.append("BEGIN:VEVENT")
        lines.append(f"UID:{uid}@internship-tracker.local")
        lines.append(f"DTSTAMP:{stamp}")
        m = re.match(r"^(\d{2}):(\d{2})$", time_ or "")
        if m:
            lines.append(f"DTSTART:{day:%Y%m%d}T{m.group(1)}{m.group(2)}00")
            lines.append("DURATION:PT1H")
        else:
            lines.append(f"DTSTART;VALUE=DATE:{day:%Y%m%d}")
            lines.append(f"DTEND;VALUE=DATE:{day + dt.timedelta(days=1):%Y%m%d}")
        lines.append("SUMMARY:" + _ics_text(summary))
        if desc:
            lines.append("DESCRIPTION:" + _ics_text(desc))
        if re.match(r"^https?://\S+$", url or ""):
            lines.append("URL:" + url)
        lines.append("END:VEVENT")

    for a in (state or {}).get("apps") or []:
        aid, co, role, url = a.get("id", ""), a.get("company", ""), a.get("role", ""), a.get("url", "")
        if a.get("sample"):
            continue
        is_open = a.get("status") not in CLOSED
        d = _date(a.get("deadline"))
        if d and a.get("status") == "saved":
            event(f"{aid}-deadline", f"Apply by: {co} – {role}", d, desc="Application deadline", url=url)
        d = _date(a.get("nextDate"))
        if d and is_open and a.get("nextText"):
            event(f"{aid}-next", f"{co}: {a['nextText']}", d, desc=role, url=url)
        for i, r in enumerate(a.get("rounds") or []):
            d = _date(r.get("date"))
            if d:
                who = f" with {r['with']}" if r.get("with") else ""
                event(f"{aid}-round-{r.get('id') or i}", f"Interview: {co} – {r.get('kind') or 'Interview'}", d, r.get("time"),
                      desc=f"{role}{who}\n{r.get('notes') or ''}".strip(), url=url)
    lines.append("END:VCALENDAR")
    return "\r\n".join(_fold(l) for l in lines) + "\r\n"


# ---------------------------------------------------------------- profile
STATUSES = {"saved", "applied", "oa", "interview", "offer", "rejected", "withdrawn", "missed", "ghosted", "expired"}
_STR_FIELDS = ("company", "role", "track", "location", "url", "posted", "deadline", "applied", "resume", "notes", "pay", "expectedPay", "nextText", "nextDate", "followedUp", "snoozeUntil", "contactSkip")
_LIST_FIELDS = ("history", "rounds", "contacts", "followLog", "msgs")


def validate_state(data):
    """Type checks for tracker.json: what the page relies on, nothing more. Unknown fields are allowed and kept.
    Returns a list of problems such as 'apps[3].status: "done" is not a known stage' (empty when fine)."""
    out = []
    if not isinstance(data, dict):
        return ["the data must be an object"]
    apps = data.get("apps")
    if not isinstance(apps, list):
        return ["apps: must be a list"]
    ids = set()
    for i, a in enumerate(apps):
        where = f"apps[{i}]"
        if not isinstance(a, dict):
            out.append(f"{where}: must be an object")
            continue
        if not isinstance(a.get("id"), str) or not a.get("id"):
            out.append(f"{where}.id: must be a non-empty string")
        elif a["id"] in ids:
            out.append(f"{where}.id: used twice")
        else:
            ids.add(a["id"])
        if a.get("status") not in STATUSES:
            out.append(f'{where}.status: {json.dumps(a.get("status"))} is not a known stage')
        for k in _STR_FIELDS:
            if k in a and a[k] is not None and not isinstance(a[k], str):
                out.append(f"{where}.{k}: must be text")
        for k in _LIST_FIELDS:
            if k in a and a[k] is not None and not isinstance(a[k], list):
                out.append(f"{where}.{k}: must be a list")
        if len(out) >= 20:
            out.append("…and more")
            return out
    for k in ("settings", "ui"):
        if k in data and data[k] is not None and not isinstance(data[k], dict):
            out.append(f"{k}: must be an object")
    for k in ("manualListings", "dismissed", "dismissLog", "people"):
        if k in data and data[k] is not None and not isinstance(data[k], list):
            out.append(f"{k}: must be a list")
    return out


class Corrupt(Exception):
    """A data file exists but cannot be read. It is kept (and copied aside) and never overwritten."""


def quarantine(path):
    """Copy an unreadable data file to backups/corrupt/ once, so a restore can never lose it."""
    d = os.path.join(BACKUPS, "corrupt")
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, f"{os.path.basename(path)}.{dt.datetime.now():%Y-%m-%d-%H%M%S}")
    if not any(n.startswith(os.path.basename(path) + ".") and os.path.getsize(os.path.join(d, n)) == os.path.getsize(path) for n in os.listdir(d)):
        shutil.copy2(path, dst)
    return dst


def read_checked(path):
    """None when the file does not exist; Corrupt when it exists but is not valid JSON."""
    try:
        return _read(path)
    except (OSError, ValueError) as e:
        if os.path.exists(path):
            quarantine(path)
            raise Corrupt(f"{os.path.basename(path)} could not be read ({e}). It was left untouched and copied to data/backups/corrupt/. Restore a backup in Settings → Data, or fix the file.")
        return None


def load_profile():
    try:
        return _read(PROFILE)
    except (OSError, ValueError):
        return None


def save_profile(data, base):
    """Revision-checked save; keeps a copy of the previous version in backups/profile/ (at most one per 30 minutes)."""
    with PROFILE_LOCK:
        try:
            cur = read_checked(PROFILE) or {}
        except Corrupt as e:
            raise ai.AIError(str(e), 503)
        rev = int(cur.get("rev", 0) or 0)
        try:
            base = None if base is None else int(base)
        except (TypeError, ValueError):
            raise ai.AIError("Invalid baseRev.")
        if base is None and cur:
            raise ai.AIError("Not saved: the request does not say which version it changes. Reload the page.", 428)
        if base is not None and base != rev:
            return False, cur
        if cur:
            d = os.path.join(BACKUPS, "profile")
            os.makedirs(d, exist_ok=True)
            # Only the automatic copies (profile-YYYY-MM-DD-HHMMSS.json): a hand-named copy such as
            # profile-before-claude-2026-12-08.json is kept, never parsed or rotated out.
            names = sorted(n for n in os.listdir(d) if re.fullmatch(r"profile-\d{4}-\d{2}-\d{2}-\d{6}\.json", n))
            stamp = dt.datetime.now()
            last = names[-1] if names else ""
            if not last or stamp - dt.datetime.strptime(last[8:-5], "%Y-%m-%d-%H%M%S") >= BACKUP_EVERY:
                copy_whole(PROFILE, os.path.join(d, f"profile-{stamp:%Y-%m-%d-%H%M%S}.json"))
                for old in names[:-59]:  # keep 60
                    os.remove(os.path.join(d, old))
        data["rev"] = rev + 1
        data["updatedAt"] = dt.datetime.now().isoformat(timespec="seconds")
        _write(PROFILE, data)
        return True, data


def job_meta(body):
    m = {k: str(body.get(k) or "")[:500] for k in ("key", "company", "role", "url", "location")}
    if not m["key"]:
        raise ai.AIError("Missing job key.")
    return m


# ---------------------------------------------------------------- HTTP
# What a request may send under each name: a wrong type is the sender's mistake (400), not a server error.
BODY_TYPES = ((("key", "url", "text", "company", "role", "track", "format", "instructions", "label", "location", "description"), str, "text"),
              (("resume", "letter", "profile", "notes", "models", "providers"), dict, "an object"),
              (("added", "skipped", "ids"), list, "a list"))


def parse_json(raw):
    """JSON as browsers read it. Python alone would accept NaN and Infinity, save them, and no browser could open the
    file again; and it gives up on data nested thousands of levels deep with an error of its own."""
    def no(x):
        raise ValueError(f"{x} is not allowed in JSON")
    try:
        return json.loads(raw.decode("utf-8"), parse_constant=no)
    except RecursionError:
        raise ValueError("the data is nested too deeply")


def home_short(p):
    """~/internship-tracker/data: how people write it, and without the user name in a screenshot."""
    home = os.path.expanduser("~")
    return "~" + p[len(home):] if p.startswith(home + os.sep) else p


def newer(a, b):
    """Is version a newer than b? "1.10" is newer than "1.9"; anything unreadable is not."""
    n = lambda v: [int(x) for x in re.findall(r"\d+", str(v or ""))[:3]]
    x, y = n(a), n(b)
    size = max(len(x), len(y))
    return bool(x) and x + [0] * (size - len(x)) > y + [0] * (size - len(y))


def check_update():
    """Only when you press the button in Settings › About: asks GitHub for the newest release. Nothing about you is sent."""
    try:
        d = json.loads(fetcher.http_get(f"https://api.github.com/repos/{REPO}/releases/latest", timeout=10)[2])
        tag = str(d.get("tag_name") or "").lstrip("v")
    except Exception as e:
        print(f"Update check: {e}", flush=True)
        return {"error": "GitHub did not answer. Check your connection and try again."}
    return {"latest": tag[:20], "newer": newer(tag, VERSION), "url": f"https://github.com/{REPO}/releases/latest", "git": os.path.isdir(os.path.join(ROOT, ".git"))}


class Stalled(Exception):
    """The sender stopped in the middle of an upload."""


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "InternshipTracker"
    sys_version = ""
    timeout = 30  # seconds without a byte: a stalled upload must not hold a thread for good (Claude's own calls are not affected)
    taken = 0     # bytes of this request's body already read

    def _take(self, n):
        self.taken = n
        try:
            return self.rfile.read(n)
        except socket.timeout:  # its own class before Python 3.10, then a name for TimeoutError
            raise Stalled()

    def _drain(self):
        """Read what is left of a refused upload. Closing on a sender mid-way drops the connection, and the page would
        show "could not reach the tracker" instead of the reason."""
        left = min(max(self._length() - self.taken, 0), 32 * 1024 * 1024)
        try:
            while left > 0:
                got = len(self.rfile.read(min(left, 65536)))
                if not got:
                    break
                left -= got
        except OSError:
            pass
        self.taken = self._length()

    def send_error(self, code, message=None, explain=None):
        """The base class answers in HTML; every answer here is JSON."""
        try:
            self._json(code, {"error": message or "Not supported."})
        except (OSError, AttributeError):  # AttributeError: the request was so broken that it has no headers yet
            self.close_connection = True

    def _send(self, code, body, ctype, extra=None):
        if code >= 400 and self.command in ("POST", "PUT"):
            self._drain()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self._cors()
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _file(self, path, ctype, cache=False, headers=None):
        try:
            with open(path, "rb") as f:
                body = f.read()
        except OSError:
            return self._json(404, {"error": "Not found."})
        extra = dict(headers or {})
        if cache:
            extra["Cache-Control"] = "max-age=31536000, immutable"
        self._send(200, body, ctype, extra or None)

    def _path(self):
        return self.path.split("?", 1)[0].split("#", 1)[0]

    def _host_ok(self):
        """Answer only requests addressed to this machine by name. Blocks DNS rebinding: a website whose domain
        re-resolves to 127.0.0.1 would otherwise be "same origin" and could read your profile or spend API credit."""
        port = self.server.server_address[1]
        return (self.headers.get("Host") or "").lower() in {f"{h}:{port}" for h in LOCAL_HOSTS}

    def _blocked(self):
        if self._host_ok():
            return False
        body = b'{"error": "Unknown host. Open the tracker at http://127.0.0.1 or http://localhost."}'
        self.send_response(421)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)
        return True

    def _length(self):
        try:
            return int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return -1

    def _same_origin(self):
        return self.headers.get("Origin") in (None, f"http://{self.headers.get('Host')}")

    def _own_read(self):
        """Your data is read by the tracker's own page only. Browsers say who asks: another site or an extension that can
        reach 127.0.0.1 sends a different Sec-Fetch-Site. Programs and old browsers send none and are answered."""
        return self.headers.get("Sec-Fetch-Site") in (None, "same-origin")

    # ---- Chrome extension ("clips"): the tracker page or an installed extension may call these; other websites may not.
    def _ext_origin(self):
        o = self.headers.get("Origin")
        return o is None or o == f"http://{self.headers.get('Host')}" or bool(re.match(r"^chrome-extension://[a-p]{32}$", o or ""))

    def _cors(self):
        o = self.headers.get("Origin") or ""
        if o.startswith("chrome-extension://"):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")

    def do_OPTIONS(self):
        if self._blocked():
            return
        if self._path().startswith("/api/clip") and self._ext_origin():
            self.send_response(204); self._cors()
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-IAT-Client")
            self.send_header("Content-Length", "0"); self.end_headers()
            return
        self.send_response(403); self.send_header("Content-Length", "0"); self.end_headers()

    def _clip(self, method, path):
        """Returns True when handled."""
        ext = {("GET", "/api/clip/ping"), ("POST", "/api/clip/check"), ("POST", "/api/clip"), ("POST", "/api/clip/extract"), ("POST", "/api/clip/submitted"),
               ("POST", "/api/clip/email"), ("POST", "/api/clip/stage"), ("POST", "/api/clip/unstage"), ("POST", "/api/clip/hello"), ("POST", "/api/clip/answers"), ("POST", "/api/clip/read")}
        page = {("GET", "/api/clips"), ("POST", "/api/clips/ack"), ("POST", "/api/clips/sent"), ("POST", "/api/clip/opened"), ("GET", "/api/clip/extensions"), ("POST", "/api/clip/extensions")}
        if (method, path) not in ext | page:
            return False
        if not (self._ext_origin() if (method, path) in ext else self._same_origin()):
            self._json(403, {"error": "Not allowed from this origin."})
            return True
        m = clips.EXT_ORIGIN.match(self.headers.get("Origin") or "")
        if method == "POST" and m and (method, path) in ext and not clips.ext_ok(m[1]):
            self._json(403, {"error": "Open the tracker page and press Allow to connect this extension, then try again.", "needsApproval": True})
            return True
        try:
            if path == "/api/clip/extensions" and method == "GET":
                return self._json(200, {"allowed": clips.allowed()}) or True
            if path == "/api/clip/ping":
                st = ai.status()
                return self._json(200, {"ok": True, "app": "Internship Tracker", "claude": bool(st.get("configured")), "look": clips.LOOK["v"], "tracks": ["SWE", "DE", "DA", "DS", "BIE"]}) or True
            if path == "/api/clips":
                look = re.search(r"[?&]look=(light|dark|system)\b", self.path)
                if look:
                    clips.LOOK["v"] = look[1]
                return self._json(200, {"pending": clips.pending(), "asking": clips.asking(), "unsure": clips.unsure(), "build": web_build()}) or True
            b = self._body(200 * 1024)
            if path == "/api/clip/opened":  # you opened this job's posting from the tracker
                clips.opened(str(b.get("id") or "")[:40])
                return self._json(200, {"ok": True}) or True
            if path == "/api/clip/hello":
                return self._json(200, {"ok": True, "allowed": True}) or True
            if path == "/api/clip/answers":  # what the work-authorization answers need, and nothing else of the Profile
                try:
                    pr = (read_checked(PROFILE) or {}).get("preferences") or {}
                    wa = ((load_state() or {}).get("settings") or {}).get("workAuth") or {}
                except Corrupt as e:
                    return self._json(503, {"error": str(e)}) or True
                return self._json(200, {"prefs": {k: pr[k] for k in ("usCitizen", "needsSponsorship", "cptOpt", "needsCptOpt", "stemOpt", "authStatement") if k in pr},
                                        "workAuth": {k: wa[k] for k in ("status", "programEnd", "stem") if k in wa}}) or True
            if path == "/api/clip/extensions":
                try:
                    return self._json(200, {"allowed": clips.decide(b.get("id"), bool(b.get("allow")))}) or True
                except ValueError as e:
                    return self._json(400, {"error": str(e)}) or True
            if path == "/api/clips/sent":  # "which job did you send?" answered on the Dashboard
                try:
                    clips.settle(str(b.get("id") or ""), str(b.get("appId") or "")[:40], load_state() or {})
                except ValueError as e:
                    return self._json(409, {"error": str(e)}) or True
                return self._json(200, {"ok": True}) or True
            if path == "/api/clips/ack":
                # "added": clips the page turned into applications; removed only once tracker.json has them.
                # "skipped": duplicates the page chose not to add.
                try:
                    saved = {a.get("id") for a in (read_checked(STATE) or {}).get("apps") or []}
                except Corrupt as e:
                    return self._json(503, {"error": str(e)}) or True
                n = clips.ack(b.get("added") or [], saved) + clips.ack(b.get("skipped") or [])
                n += clips.ack(b.get("ids") or [], saved)  # older pages
                return self._json(200, {"removed": n}) or True
            if path == "/api/clip/extract":
                # The extension sends the page's readable text when its own rules are unsure; Claude fills the form.
                if not ai.status().get("configured"):
                    return self._json(412, {"error": "Claude is not set up in the tracker."}) or True
                fields, row = ai.extract_page(str(b.get("url") or "")[:2000], str(b.get("text") or "")[:20000])
                return self._json(200, {"fields": fields, "cost": row.get("cost", 0)}) or True
            state = load_state() or {}
            if path == "/api/clip/check":
                url = clips.canonical_url(b.get("url") or "")
                tr = fetcher.infer_track(str(b.get("role") or ""))
                abroad = fetcher.foreign_only([x.strip() for x in str(b.get("location") or "")[:300].split(";")])
                # A job abroad needs that country's permit, unless your Profile lists it as a place you can already work.
                mine = fetcher.work_countries_of((with_profile_filters(state).get("settings") or {}).get("workCountries")) if abroad else []
                h1b, lca = clips.employer_counts(str(b.get("company") or "")[:120])
                m, guess = clips.find(state, url, str(b.get("company") or ""), str(b.get("role") or "")), False
                if not m and not str(b.get("company") or "").strip():  # the page names no employer: the saved job with this title
                    m = clips.by_role(state, clips.real_role(str(b.get("role") or "")))[0]
                    guess = bool(m)
                row = None if m else clips.listing(load_listings(), url, str(b.get("company") or ""), str(b.get("role") or ""))
                rec = (ai.load_job(clips.listing_key(row.get("url"), row.get("company"), row.get("role"))) or {}) if row else {}
                return self._json(200, {"match": m, "guess": guess, "url": url, "h1b": h1b, "lca": lca,
                                        "listing": {"id": row.get("id"), "company": row.get("company"), "role": row.get("role"), "analyzed": bool(rec.get("analysis")),
                                                    "read": bool(row.get("textRead") or rec.get("text"))} if row else None,
                                        "abroad": abroad, "permit": bool(abroad) and not any(c.lower() in mine for c in abroad),
                                        "track": tr if tr in ("SWE", "DE", "DA", "DS", "BIE") else ""}) or True
            if path == "/api/clip/read":
                # A posting from New listings whose site shows it only in a browser: you opened it, and the extension passes on
                # the description you see. It stays a listing; nothing is added to your applications.
                row = clips.listing(load_listings(), clips.canonical_url(b.get("url") or ""), str(b.get("company") or ""), str(b.get("role") or ""))
                if not row:
                    return self._json(404, {"error": "This posting is not in New listings any more. Add it to the tracker instead."}) or True
                desc = str(b.get("description") or "")
                why = fetcher.posting_junk(desc)
                if why:
                    return self._json(422, {"error": "The job description was not found on this page. Scroll to it, or select it, and try again."}) or True
                meta = {"key": clips.listing_key(row.get("url"), row.get("company"), row.get("role")), "company": row.get("company") or "", "role": row.get("role") or "", "url": row.get("url") or ""}
                rec = ai.ensure_text(meta, pasted=desc)
                rec["textSource"] = "extension"; ai.save_job(meta["key"], rec)
                run = bool(b.get("analyze")) and bool(ai.status().get("configured"))
                if run:
                    threading.Thread(target=self._analyze_clip, args=(meta,), daemon=True).start()
                host = self.headers.get("Host") or "127.0.0.1:8765"
                return self._json(200, {"ok": True, "analyzing": run, "id": row.get("id"), "company": meta["company"], "role": meta["role"], "open": f"http://{host}/#job/{row.get('id')}"}) or True
            if path == "/api/clip/email":
                # The email you have open, read by rules on this computer. Not stored, never sent to Claude.
                return self._json(200, mailread.read(state, b)) or True
            if path == "/api/clip/stage":
                try:
                    c = clips.stage(b, state)
                except ValueError as e:
                    return self._json(400, {"error": str(e)}) or True
                host = self.headers.get("Host") or "127.0.0.1:8765"
                return self._json(200, {"ok": True, "clip": c, "open": f"http://{host}/#job/{c['appId']}"}) or True
            if path == "/api/clip/unstage":
                try:
                    return self._json(200, dict({"ok": True}, **clips.unstage(b, state))) or True
                except ValueError as e:
                    return self._json(400, {"error": str(e)}) or True
            if path == "/api/clip/submitted":
                # The extension saw an application go out (a submit button, then a confirmation page). A saved job
                # becomes Applied today; a job not in the tracker is added as Applied and its posting read in the background.
                b = dict(b, role=clips.real_role(str(b.get("role") or "")))
                res, m = clips.submitted(b, state)
                if res in ("confirm", "ambiguous"):
                    clips.wait_for_answer(b, m)
                if res != "new":
                    return self._json(200, {"result": res, "match": m}) or True
                if not str(b.get("company") or "").strip() or not str(b.get("role") or "").strip():
                    clips.wait_for_answer(b)
                    return self._json(422, {"result": "needs", "error": "The page did not say which job this was."}) or True
                b = dict(b, status="applied", fetchText=True, description="",
                         notes="Recorded as applied by the Chrome extension when you submitted the application.")
            try:
                c, dup = clips.add(b, state)
            except ValueError as e:
                return self._json(400, {"error": str(e)}) or True
            if dup:
                return self._json(409, {"error": "Already in your tracker.", "match": dup}) or True
            desc = str(b.get("description") or "")
            if c["hasText"]:
                meta = {"key": c["key"], "company": c["company"], "role": c["role"], "url": c["url"]}
                try:
                    rec = ai.ensure_text(meta, pasted=desc)
                    rec["textSource"] = "extension"; ai.save_job(c["key"], rec)
                except Exception as e:  # the clip still counts; analysis can fetch or take pasted text later
                    print("clip text not stored:", e)
                if b.get("analyze") and ai.status().get("configured"):
                    threading.Thread(target=self._analyze_clip, args=(meta,), daemon=True).start()
            elif b.get("fetchText") and c["url"]:
                # Added from a link (right-click menu): read the posting from its address in the background, then
                # analyze it if asked. A page behind a sign-in (LinkedIn) may not be readable; the job is saved anyway.
                meta = {"key": c["key"], "company": c["company"], "role": c["role"], "url": c["url"]}
                threading.Thread(target=self._fetch_clip, args=(meta, bool(b.get("analyze")) and bool(ai.status().get("configured"))), daemon=True).start()
            host = self.headers.get("Host") or "127.0.0.1:8765"
            return self._json(200, {"ok": True, "clip": {k: c[k] for k in ("id", "company", "role", "track", "status", "sponsor", "url")}, "open": f"http://{host}/#job/{c['id']}"}) or True
        except ai.AIError as e:
            return self._json(e.code, {"error": str(e)}) or True

    @staticmethod
    def _fetch_clip(meta, analyze):
        try:
            ai.ensure_text(meta)
            if analyze:
                ai.analyze(meta)
        except Exception as e:
            print("clip text from link not read:", e)

    @staticmethod
    def _analyze_clip(meta):
        try:
            ai.analyze(meta)
        except Exception as e:
            print("clip analysis failed:", e)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if self._blocked():
            return
        path = self._path()
        if self._clip("GET", path):
            return
        if path.startswith("/api/") and not self._own_read():
            return self._json(403, {"error": "Open the tracker page to see your data."})
        try:
            if path == "/api/backup/full":
                with LOCK, PROFILE_LOCK:
                    body = fullbackup.make(DATA_DIR)
                name = f"internship-tracker-backup-{dt.date.today().isoformat()}.zip"
                return self._send(200, body, "application/zip", {"Content-Disposition": f'attachment; filename="{name}"'})
            if path == "/api/state":
                try:
                    return self._json(200, read_checked(STATE))
                except Corrupt as e:
                    return self._json(503, {"error": str(e), "corrupt": True})
            if path == "/api/listings":
                d = load_listings()
                if LISTINGS_NOTICE["text"]:
                    d = dict(d, notice=LISTINGS_NOTICE["text"])
                return self._json(200, d)
            if path == "/api/about":
                return self._json(200, {"version": VERSION, "repo": REPO, "python": sys.version.split()[0],
                                        "system": f"macOS {platform.mac_ver()[0]}" if platform.mac_ver()[0] else platform.system(), "data": home_short(DATA_DIR)})
            if path == "/api/fetch/status":
                return self._json(200, fetch_status())
            if path == "/api/profile":
                try:
                    return self._json(200, read_checked(PROFILE))
                except Corrupt as e:
                    return self._json(503, {"error": str(e), "corrupt": True})
            if path == "/api/ai/status":
                return self._json(200, ai.status())
            if path == "/api/studio/index":
                return self._json(200, ai.studio_index())
            if path == "/api/studio/docs":
                return self._json(200, ai.studio_docs())
            if path == "/api/reach":
                return self._json(200, {"found": reach.listing()})
            if path == "/api/search":
                q = urllib.parse.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
                scope = (q.get("scope") or ["hidden"])[0]
                if scope != "hidden":
                    return self._json(400, {"error": "Only scope=hidden is searched on the server; the page searches everything else itself."})
                text = (q.get("q") or [""])[0][:200]
                try:
                    limit = max(1, min(100, int((q.get("limit") or ["30"])[0])))
                except ValueError:
                    return self._json(400, {"error": "limit must be a number from 1 to 100."})
                settings = ((load_state() or {}).get("settings") or {})
                feed_path = os.path.join(fetcher.CACHE, "simplify.json")
                if not os.path.exists(feed_path):
                    return self._json(200, {"groups": [{"group": "Hidden listings", "items": []}], "note": "No feed downloaded yet."})
                rows = search.HIDDEN.rows(feed_path, LISTINGS, settings,
                                          lambda: (_read(feed_path), (load_listings() or {}).get("listings") or []))
                return self._json(200, {"groups": [{"group": "Hidden listings", "items": search.HiddenIndex.search(rows, text, limit), "total": len(rows)}]})
            if path == "/api/sponsor":
                q = urllib.parse.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
                name = (q.get("name") or [""])[0].strip()[:200]
                if not name:
                    return self._json(400, {"error": "Missing name."})
                return self._json(200, sponsor_lookup(name))
            if path == "/api/bases":
                return self._json(200, {"bases": ai.load_bases(list(ai.TRACK_BRIEF))})
            if path == "/api/job":
                q = urllib.parse.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
                key = (q.get("key") or [""])[0]
                if not key:
                    return self._json(400, {"error": "Missing key."})
                return self._json(200, {"job": ai.load_job(key), "resume": ai.load_resume(key), "letter": ai.load_resume(key, "letter")})
            if path == "/api/backups":
                out = []
                for name in filter(readable_backup, list_backups()):
                    t = _backup_time(name)
                    label = t.strftime("%b %d, %Y %H:%M:%S") if len(name) > len("tracker-YYYY-MM-DD.json") else t.strftime("%b %d, %Y")
                    out.append({"name": name, "label": label, "size": os.path.getsize(os.path.join(BACKUPS, name))})
                return self._json(200, out)
            if path.startswith("/api/backups/"):
                name = path.rsplit("/", 1)[1]
                if not BACKUP_NAME.match(name) or not os.path.exists(os.path.join(BACKUPS, name)):
                    return self._json(404, {"error": "No such backup."})
                return self._json(200, _read(os.path.join(BACKUPS, name)))
            if path == "/calendar.ics":
                body = calendar(load_state() or {}).encode("utf-8")
                extra = {"Content-Disposition": 'attachment; filename="internship-tracker.ics"'} if "download=1" in self.path else None
                return self._send(200, body, "text/calendar; charset=utf-8", extra)
        except (OSError, ValueError) as e:
            return self._json(500, {"error": f"Could not read data: {e}", "hint": "Check that the data folder is readable, then reload."})
        if path in ("/", "", "/" + PAGE):
            return self._file(os.path.join(WEB, PAGE), "text/html; charset=utf-8", headers=PAGE_HEADERS)
        m = STATIC_PATH.match(path)
        if m and ".." not in m.group(1) and os.path.isfile(os.path.join(WEB, m.group(1))):
            return self._file(os.path.join(WEB, m.group(1)), CTYPES[m.group(2)])
        return self._json(404, {"error": "Not found."})  # never data/, scripts or anything else

    def _body(self, limit=MAX_BODY):
        length = self._length()
        if length <= 0 or length > limit:
            raise ai.AIError("Body is empty or too large.", 413)
        try:
            data = parse_json(self._take(length))
        except ValueError as e:
            raise ai.AIError(f"Invalid JSON: {e}")
        if not isinstance(data, dict):
            raise ai.AIError("Expected a JSON object.")
        for names, kind, word in BODY_TYPES:
            for k in names:
                if k == "notes" and self._path().startswith("/api/clip"):
                    want, say = str, "text"  # a clip's notes are your words; elsewhere "notes" is Claude's report on a draft
                else:
                    want, say = kind, word
                if data.get(k) is not None and not isinstance(data[k], want):
                    raise ai.AIError(f"“{k}” must be {say}.")
        return data

    def _studio(self, method, path):
        """Profile, Claude API and resume endpoints. Returns True when handled."""
        routes = {("PUT", "/api/profile"), ("PUT", "/api/resume"), ("PUT", "/api/base"), ("POST", "/api/ai/base"), ("POST", "/api/ai/key"), ("POST", "/api/ai/config"), ("POST", "/api/ai/verify"),
                  ("POST", "/api/job/text"), ("POST", "/api/ai/analyze"), ("POST", "/api/ai/reach"), ("POST", "/api/ai/tailor"), ("POST", "/api/ai/rewrite"), ("POST", "/api/ai/cover"), ("POST", "/api/ai/why"), ("PUT", "/api/letter"), ("POST", "/api/ai/claude-check"), ("POST", "/api/h1b"), ("POST", "/api/lca"),
                  ("POST", "/api/resume/fit"), ("POST", "/api/export"), ("POST", "/api/submitted")}
        if (method, path) not in routes:
            return False
        if not self._same_origin():
            self._json(403, {"error": "Cross-origin requests are not allowed."})
            return True
        try:
            if path == "/api/lca":  # raw file upload: one quarter is 50-250 MB
                length = self._length()
                if length <= 0 or length > 600 * 1024 * 1024:
                    raise ai.AIError("The file is empty or larger than 600 MB.", 413)
                try:
                    meta = import_lca(self._take(length), urllib.parse.unquote(self.headers.get("X-Filename") or ""))
                except (ValueError, KeyError, OSError) as e:
                    raise ai.AIError(f"Could not read that file: {e}.")
                except Exception as e:  # a corrupt .xlsx (zipfile.BadZipFile, ParseError)
                    raise ai.AIError(f"Could not read that file as a DOL LCA disclosure spreadsheet ({type(e).__name__}).")
                return self._json(200, {"ok": True, "lca": meta, "status": ai.status()}) or True
            if path == "/api/h1b":  # raw file upload
                length = self._length()
                if length <= 0 or length > 80 * 1024 * 1024:
                    raise ai.AIError("The file is empty or larger than 80 MB.", 413)
                try:
                    meta = import_h1b(self._take(length), urllib.parse.unquote(self.headers.get("X-Filename") or ""))
                except ValueError as e:
                    raise ai.AIError(f"Could not read that file: {e}.")
                return self._json(200, {"ok": True, "h1b": meta, "status": ai.status()}) or True
            b = self._body()
            if path == "/api/ai/claude-check":
                ai.claude_code(refresh=True)
                return self._json(200, ai.status()) or True
            if path == "/api/profile":
                p = b.get("profile")
                if not isinstance(p, dict):
                    raise ai.AIError("Expected a profile object.")
                ok, out = save_profile(p, b.get("baseRev"))
                return self._json(200 if ok else 409, {"ok": ok, "rev": out.get("rev"), "updatedAt": out.get("updatedAt"), "profile": None if ok else out}) or True
            if path == "/api/ai/key":
                ai.set_key(b.get("key") or "")
                return self._json(200, ai.status()) or True
            if path == "/api/ai/config":
                ai.set_config(b)
                return self._json(200, ai.status()) or True
            if path == "/api/ai/verify":
                ids = ai.verify_key()
                return self._json(200, {"ok": True, "models": ids}) or True
            if path == "/api/job/text":
                rec = ai.ensure_text(job_meta(b), b.get("text"), bool(b.get("refetch")))
                return self._json(200, {"job": rec}) or True
            if path == "/api/ai/analyze":
                rec, row = ai.analyze(job_meta(b), b.get("text"), bool(b.get("refetch")))
                return self._json(200, {"job": rec, "usage": row, "status": ai.status()}) or True
            if path == "/api/ai/reach":
                who, row = reach.find(str(b.get("company") or ""), bool(b.get("again")))
                return self._json(200, {"reach": who, "found": reach.listing(), "usage": row, "status": ai.status()}) or True
            if path == "/api/ai/tailor":
                profile = load_profile()
                if not profile:
                    raise ai.AIError("Fill in your Profile first: it is the only source of facts for the resume.", 409)
                track = str(b.get("track") or "SWE")
                lead = ((profile.get("tracks") or {}).get(track) or {}).get("leadWith", "")
                result, row = ai.tailor(job_meta(b), profile, track, lead, str(b.get("instructions") or ""), profile.get("resumeRules") or [],
                                        str(profile.get("resumeActivities") or "auto"), str(b.get("baseline") or "")[:9000], bool(b.get("revise")),
                                        bool(b.get("update")))
                job = result.pop("_job", None)
                return self._json(200, {"result": result, "job": job, "usage": row, "status": ai.status()}) or True
            if path == "/api/ai/rewrite":
                result, row = ai.rewrite(job_meta(b), str(b.get("bullet") or ""), [str(x) for x in b.get("sources") or []][:8],
                                         [str(x) for x in b.get("keywords") or []], str(b.get("instruction") or ""), str(b.get("context") or ""),
                                         "paragraph" if b.get("kind") == "paragraph" else "bullet")
                return self._json(200, {"result": result, "usage": row, "status": ai.status()}) or True
            if path == "/api/ai/cover":
                profile = load_profile()
                if not profile:
                    raise ai.AIError("Fill in your Profile first: it is the only source of facts for the letter.", 409)
                g = lambda k: str(b.get(k) or "")
                result, row = ai.cover(job_meta(b), profile, g("track") or "SWE", g("resumeText"), g("recipient"), g("why"), g("emphasis"), g("availability"), g("instructions"))
                job = result.pop("_job", None)
                return self._json(200, {"result": result, "job": job, "usage": row, "status": ai.status()}) or True
            if path == "/api/ai/why":
                profile = load_profile()
                if not profile:
                    raise ai.AIError("Fill in your Profile first: it is the only source of facts about you.", 409)
                g = lambda k: str(b.get(k) or "")
                try:
                    words = int(b.get("words") or 150)
                except (TypeError, ValueError):
                    words = 150
                result, row = ai.why_answer(job_meta(b), profile, g("track") or "SWE", g("resumeText"), g("reason"), words, g("question"))
                return self._json(200, {"result": result, "usage": row, "status": ai.status()}) or True
            if path == "/api/base":
                track = str(b.get("track") or "")
                if track not in ai.TRACK_BRIEF or not isinstance(b.get("resume"), dict):
                    raise ai.AIError("Expected a track and a resume.")
                try:
                    doc = ai.save_resume({"key": ai.base_key(track), "company": "Base resume", "role": track}, b["resume"], str(b.get("label") or ""),
                                         str(b.get("by") or "you"), b.get("notes"), kind="base", base=b.get("baseUpdatedAt"))
                except ai.DocConflict as e:
                    return self._json(409, {"error": str(e), "resume": e.doc}) or True
                return self._json(200, {"ok": True, "resume": dict(doc, state=ai.doc_state(doc))}) or True
            if path == "/api/ai/base":
                profile = load_profile()
                if not profile:
                    raise ai.AIError("Fill in your Profile first: it is the only source of facts for the resume.", 409)
                track = str(b.get("track") or "")
                lead = ((profile.get("tracks") or {}).get(track) or {}).get("leadWith", "")
                result, row = ai.base_tailor(profile, track, lead, str(b.get("instructions") or ""), profile.get("resumeRules") or [],
                                             str(profile.get("resumeActivities") or "auto"), str(b.get("baseline") or "")[:9000], bool(b.get("revise")),
                                        bool(b.get("update")))
                job = result.pop("_job", None)
                return self._json(200, {"result": result, "job": job, "usage": row, "status": ai.status()}) or True
            if path in ("/api/resume", "/api/letter"):
                if not isinstance(b.get("resume"), dict):
                    raise ai.AIError("Expected a document object.")
                kind = "letter" if path == "/api/letter" else "resume"
                try:
                    doc = ai.save_resume(job_meta(b), b["resume"], str(b.get("label") or ""), str(b.get("by") or "you"), b.get("notes"), kind=kind,
                                         base=b.get("baseUpdatedAt"), keep_current=bool(b.get("keepCurrent")),
                                         reviewed=b.get("reviewed") if isinstance(b.get("reviewed"), bool) else None)
                except ai.DocConflict as e:
                    return self._json(409, {"error": str(e), "resume": e.doc}) or True
                return self._json(200, {"ok": True, "resume": doc}) or True
            if path == "/api/submitted":
                return self._json(200, {"ok": True, "versions": ai.mark_submitted(job_meta(b))}) or True
            if path == "/api/resume/fit":
                return self._json(200, resume_export.render(b.get("resume") or {})) or True
            if path == "/api/export":
                model, fmt = b.get("resume") or {}, b.get("format")
                if fmt not in ("docx", "pdf"):
                    raise ai.AIError("Format must be docx or pdf.")
                if fmt == "pdf":
                    bad = resume_export.unsupported_chars(model)
                    if bad:
                        raise ai.AIError("The PDF export uses the standard Times/Helvetica fonts, which cannot show "
                                         + " ".join(bad[:12]) + (" …" if len(bad) > 12 else "")
                                         + ". Export .docx (it keeps every character), or write those words in Latin letters.", 422)
                data = resume_export.to_docx(model) if fmt == "docx" else resume_export.to_pdf(model)
                # ATS check on the file itself (PDF): read its text layer back and count checks that do not pass.
                ats_bad = sum(1 for c in resume_export.ats_check(model, pdf=data) if not c["ok"]) if fmt == "pdf" and model.get("kind") != "letter" else -1
                name = resume_export.safe_name(b.get("filename") or "Resume")
                kind = "letter" if b.get("kind") == "letter" else "resume"
                key = str(b.get("key") or "")
                # The download keeps your chosen name; the copy kept in data/exports is unique per job, kind and content,
                # so two jobs at one company (or two versions) never overwrite each other.
                tag = "-".join(x for x in (ai.job_hash(key)[:6] if key else "", kind, hashlib.sha1(data).hexdigest()[:6]) if x)
                rel = f"{name}__{tag}.{fmt}"
                out = os.path.join(DATA_DIR, "exports", rel)
                os.makedirs(os.path.dirname(out), exist_ok=True)
                with open(out, "wb") as f:
                    f.write(data)
                if key:
                    ai.record_export(key, kind, fmt, rel)
                ctype = "application/pdf" if fmt == "pdf" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                self._send(200, data, ctype, {"Content-Disposition": f'attachment; filename="{name}.{fmt}"; filename*=UTF-8\'\'{urllib.parse.quote(name + "." + fmt)}',
                                              "X-Saved-To": "data/exports/" + urllib.parse.quote(rel), "X-ATS-Issues": str(ats_bad)})
                return True
        except ai.AIError as e:
            self._json(e.code, {"error": str(e)})
        except Exception as e:  # never leave the page hanging
            print(traceback.format_exc(), flush=True)
            self._json(500, {"error": f"Something went wrong on the local server ({type(e).__name__}).", "hint": "Try again. The details are in server.log."})
        return True

    def do_POST(self):
        if self._blocked():
            return
        if self._clip("POST", self._path()) or self._studio("POST", self._path()):
            return
        if self._path() == "/api/backup/full":
            if not self._same_origin():
                return self._json(403, {"error": "Cross-origin requests are not allowed."})
            length = self._length()
            if length <= 0 or length > fullbackup.MAX_ZIP:
                return self._json(413, {"error": "The file is empty or larger than 200 MB."})
            try:
                content = fullbackup.read(self._take(length))
                bad = validate_state(content["tracker.json"])
                if bad or not isinstance(content.get("profile.json", {}), dict):
                    raise fullbackup.BadBackup("The applications in this backup have the wrong shape. Nothing was changed.")
            except fullbackup.BadBackup as e:
                return self._json(400, {"error": str(e)})
            with LOCK, PROFILE_LOCK:
                aside = fullbackup.restore(DATA_DIR, content)
            return self._json(200, {"ok": True, "aside": aside, "apps": len(content["tracker.json"].get("apps") or []), "files": len(content)})
        if self._path() == "/api/facts":
            # Jobs added from Chrome or by hand: the same raw facts a feed listing carries (skills found in the saved
            # posting text, degree levels, H-1B record, sponsorship wording), so the page can give them a priority.
            if not self._same_origin():
                return self._json(403, {"error": "Cross-origin requests are not allowed."})
            b = self._body(512 * 1024)
            out = {}
            for it in (b.get("items") or [])[:300]:
                key = str((it or {}).get("key") or "")
                rec = ai.load_job(key) if key else None
                if rec and len(rec.get("text") or "") >= 200:
                    out[key] = clips.facts(str(it.get("company") or rec.get("company") or ""), rec.get("text"), rec.get("analysis"))
                    if b.get("withJob"):  # analyzed jobs no longer in the feed: who and what, for the Insights check
                        out[key].update(company=str(rec.get("company") or "")[:120], role=str(rec.get("role") or "")[:200])
            return self._json(200, {"facts": out})
        if self._path() == "/api/skills":
            # First-run setup: which catalog skills a pasted resume names. Read here, never stored or sent anywhere.
            if not self._same_origin():
                return self._json(403, {"error": "Cross-origin requests are not allowed."})
            text = str((self._body(256 * 1024) or {}).get("text") or "")
            return self._json(200, {"skills": sorted(k for k, r in fetcher.SKILL_RE.items() if r.search(text))})
        if self._path() == "/api/update-check":
            if not self._same_origin():
                return self._json(403, {"error": "Cross-origin requests are not allowed."})
            return self._json(200, check_update())
        if self._path() != "/api/fetch":
            return self._json(404, {"error": "Not found."})
        if not self._same_origin():
            return self._json(403, {"error": "Cross-origin requests are not allowed."})
        if "wait=1" in self.path:
            return self._json(200, run_fetch())
        if FETCH_LOCK.locked():
            return self._json(202, {"started": False, "busy": True})
        threading.Thread(target=run_fetch, daemon=True).start()
        return self._json(202, {"started": True})

    def do_PUT(self):
        if self._blocked():
            return
        if self._studio("PUT", self._path()):
            return
        if self._path() != "/api/state":
            return self._json(404, {"error": "Not found."})
        if not self._same_origin():
            return self._json(403, {"error": "Cross-origin writes are not allowed."})
        length = self._length()
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "Not saved: the data is empty or larger than 20 MB.", "hint": "Download your unsaved changes and remove large notes or attachments."})
        try:
            data = parse_json(self._take(length))
        except ValueError as e:
            return self._json(400, {"error": f"Invalid data: {e}", "hint": "The page sent something that is not JSON. Reload the page; your last saved version is unchanged."})
        problems = validate_state(data)
        if problems:
            return self._json(400, {"error": "Not saved: the data has the wrong shape.", "problems": problems,
                                    "hint": "Your last saved version is unchanged. Download your unsaved changes, then reload the page."})
        base = data.pop("baseRev", None)
        try:
            base = None if base is None else int(base)
        except (TypeError, ValueError):
            return self._json(400, {"error": "Invalid baseRev."})
        data.pop("listings", None)  # listings live in listings.json
        data.pop("fetch", None)
        with LOCK:
            try:
                current = read_checked(STATE) or {}
            except Corrupt as e:
                return self._json(503, {"error": str(e)})
            rev = int(current.get("rev", 0) or 0)
            if base is None and current:
                return self._json(428, {"error": "Not saved: the request does not say which version it changes.", "hint": "Reload the page. Your last saved version is unchanged."})
            if base is not None and int(base) != rev:
                return self._json(409, {"error": "Changed in another tab.", "rev": rev, "state": current})
            had, has = len(current.get("apps") or []), len(data["apps"])  # losing many at once is always copied first, whoever asks
            backup(force=self.headers.get("X-Backup") == "1" or had - has >= 5)
            data["rev"] = rev + 1
            data["savedAt"] = dt.datetime.now().isoformat(timespec="seconds")
            write_state(data)
        return self._json(200, {"ok": True, "rev": data["rev"], "savedAt": data["savedAt"]})

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass


def _guarded(method):
    """A bug in one request answers with a readable 500 instead of a dropped connection; the traceback goes to the terminal."""
    def run(self):
        try:
            return method(self)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the browser went away
        except Stalled:
            self.close_connection = True
        except ai.AIError as e:
            self._json(e.code, {"error": str(e)})
        except OSError as e:
            traceback.print_exc()
            full = e.errno in (errno.ENOSPC, errno.EDQUOT)
            try:
                self._json(507 if full else 500, {"error": "Not saved: the disk is full." if full else f"Not saved: the data folder could not be written ({e.strerror or e}).",
                                                  "hint": "Free some space, then try again. Your last saved version is unchanged." if full else "Check that the data folder still exists and can be written."})
            except Exception:
                pass
        except Exception:
            traceback.print_exc()
            try:
                self._json(500, {"error": "Something went wrong on the server.",
                                 "hint": "Try again. If it keeps happening, the terminal running server.py shows the details."})
            except Exception:
                pass
    run.__name__ = method.__name__
    return run


for _name in ("do_GET", "do_HEAD", "do_POST", "do_PUT", "do_OPTIONS"):
    setattr(Handler, _name, _guarded(getattr(Handler, _name)))


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 128  # the default of 5 turned callers away when a page, its tabs and the extension asked at once
    daemon_threads = True
    allow_reuse_address = True


CODE = ("server.py", "ai.py", "clips.py", "mailread.py", "fullbackup.py", "fetcher.py", "resume_export.py", "fontmetrics.py", "search.py", "safeio.py")


def trim_log(path=None, limit=2 * 1024 * 1024, keep=256 * 1024):
    """launchd appends to one log for ever. At each start, a log over 2 MB is cut to its last 256 KB, in place."""
    for p in [path] if path else [os.path.join(ROOT, "server.log"), os.path.join(DATA_DIR, "server.log")]:
        try:
            if os.path.getsize(p) > limit:
                with open(p, "r+b") as f:
                    f.seek(-keep, os.SEEK_END)
                    f.readline()
                    tail = f.read()
                    f.seek(0)
                    f.write(tail)
                    f.truncate()
        except OSError:
            pass


def code_watcher():
    """Under launchd (KeepAlive), exit when the server's own code changes so launchd restarts it with the new code."""
    stamp = lambda: tuple(os.path.getmtime(os.path.join(ROOT, f)) for f in CODE if os.path.exists(os.path.join(ROOT, f)))
    first = stamp()
    while True:
        time.sleep(5)
        try:
            if stamp() != first:
                time.sleep(2)  # let a multi-file update finish
                for _ in range(300):  # and let Claude finish what is being written: a call that is cut off is paid for and lost
                    if not ai.busy():
                        break
                    time.sleep(1)
                print("Code changed; exiting so launchd restarts the server with it.", flush=True)
                os._exit(0)
        except OSError:
            pass


def main():
    ap = argparse.ArgumentParser(description="Internship Application Tracker (local)")
    ap.add_argument("--port", type=int, default=None, help="default 8765 (8766 with --demo)")
    ap.add_argument("--data", help="data folder (default: ./data)")
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--no-fetch", action="store_true", help="do not refresh listings in the background")
    ap.add_argument("--demo", action="store_true",
                    help="try it with synthetic data: a fresh temporary data folder, Claude answers stubbed (no key, no cost), no refresh")
    args = ap.parse_args()
    if args.demo:
        import importlib.util
        import tempfile
        spec = importlib.util.spec_from_file_location("make_demo_data", os.path.join(ROOT, "scripts", "make_demo_data.py"))
        demo = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(demo)
        args.data = args.data or tempfile.mkdtemp(prefix="internship-tracker-demo-")
        if not os.path.exists(os.path.join(args.data, "tracker.json")):
            demo.main(args.data)
        os.environ["IAT_AI_STUB"] = "1"
        args.no_fetch = True
    args.port = args.port or (8766 if args.demo else 8765)
    if args.data:
        configure(args.data)
    if not os.path.exists(os.path.join(WEB, PAGE)):
        sys.exit(f"web/{PAGE} is missing: run server.py from a full copy of the repository")
    trim_log()
    url = f"http://127.0.0.1:{args.port}/"
    try:
        httpd = Server(("127.0.0.1", args.port), Handler)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        if os.getppid() == 1:
            time.sleep(30)  # launchd starts it again; no need to try every ten seconds
        sys.exit(f"Port {args.port} is already in use. If the tracker is already running, open {url}\nOtherwise choose another port: python3 server.py --port {args.port + 10}")
    migrate_files()
    backup(force=False)
    with httpd:
        print(f"Internship Tracker running at {url}  (Ctrl+C to stop)", flush=True)
        print(f"Data folder: {DATA_DIR}", flush=True)
        if not args.no_browser:
            threading.Timer(0.6, lambda: webbrowser.open(url)).start()
        if not args.no_fetch:
            threading.Thread(target=scheduler, daemon=True).start()
        if os.getppid() == 1 or os.environ.get("IAT_RELOAD") == "1":  # started by launchd
            threading.Thread(target=code_watcher, daemon=True).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
