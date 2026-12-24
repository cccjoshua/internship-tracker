"""Everything you typed or approved, in one .zip: applications, Profile, resumes, letters and job analyses.

The rolling copies in data/backups/ sit on the same disk as the data, so they do not survive a lost or broken computer.
This file does, once you put it somewhere else. Left out on purpose: keys (secrets.json), exported files and downloads
the app can fetch or build again. Restoring first sets the current data aside in backups/before-restore-<time>/.
"""
import datetime as dt
import io
import json
import os
import re
import shutil
import zipfile

import safeio

FOLDERS = ("ai", "ai/jobs", "bases", "resumes", "letters")
NAME = re.compile(r"^(?:tracker\.json|profile\.json|(?:ai|ai/jobs|bases|resumes|letters)/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.json)$")
MAX_ZIP, MAX_TOTAL, MAX_FILES = 200 * 1024 * 1024, 600 * 1024 * 1024, 20000


class BadBackup(ValueError):
    pass


def files(data):
    """The files a full backup holds, as paths inside data/."""
    out = [n for n in ("tracker.json", "profile.json") if os.path.isfile(os.path.join(data, n))]
    for folder in FOLDERS:
        p = os.path.join(data, *folder.split("/"))
        if os.path.isdir(p):
            out += [f"{folder}/{n}" for n in sorted(os.listdir(p)) if os.path.isfile(os.path.join(p, n))]
    return [n for n in out if NAME.match(n)]


def make(data):
    buf, names = io.BytesIO(), files(data)
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n in names:
            z.write(os.path.join(data, *n.split("/")), n)
        z.writestr("manifest.json", json.dumps({"app": "internship-tracker", "format": 1, "files": len(names),
                                                "at": dt.datetime.now().astimezone().isoformat(timespec="seconds")}, indent=1))
    return buf.getvalue()


def read(raw):
    """{path: parsed JSON} from a backup .zip, or BadBackup with the reason. Nothing is written here."""
    try:
        z = zipfile.ZipFile(io.BytesIO(raw))
        infos = [i for i in z.infolist() if not i.is_dir()]
    except (zipfile.BadZipFile, OSError):
        raise BadBackup("This is not a .zip file.")
    names = [i.filename for i in infos]
    if "manifest.json" not in names or "tracker.json" not in names:
        raise BadBackup("This .zip was not made by “Download full backup”.")
    if len(infos) > MAX_FILES or sum(i.file_size for i in infos) > MAX_TOTAL:
        raise BadBackup("The backup is larger than expected, so it was not opened.")
    out = {}
    for i in infos:
        if i.filename == "manifest.json":
            continue
        if not NAME.match(i.filename) or ".." in i.filename:
            raise BadBackup(f"The backup holds a file that does not belong in it: {i.filename[:80]}")
        try:
            out[i.filename] = json.loads(z.read(i).decode("utf-8"))
        except (ValueError, RuntimeError, zipfile.BadZipFile, OSError):
            raise BadBackup(f"One file in the backup is damaged: {i.filename}. Nothing was changed.")
    return out


def _rev(path):
    try:
        with open(path, encoding="utf-8") as f:
            return int((json.load(f) or {}).get("rev") or 0)
    except (OSError, ValueError, TypeError, AttributeError):
        return 0


def restore(data, content):
    """Put a backup back. Returns the folder the previous data was set aside in."""
    aside = os.path.join(data, "backups", "before-restore-" + dt.datetime.now().strftime("%Y-%m-%d-%H%M%S"))
    for n in files(data):
        dst = os.path.join(aside, *n.split("/"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(data, *n.split("/")), dst)
    # An open page must see the restored files as newer than what it holds, or it would save over them.
    for n in ("tracker.json", "profile.json"):
        if isinstance(content.get(n), dict):
            content[n]["rev"] = max(_rev(os.path.join(data, n)), int(content[n].get("rev") or 0)) + 1
    for n in files(data):
        if n not in content and n not in ("tracker.json", "profile.json"):
            os.remove(os.path.join(data, *n.split("/")))  # made after the backup; kept in the folder above
    for n, v in content.items():
        safeio.write_json(os.path.join(data, *n.split("/")), v, indent=1)
    return os.path.basename(aside)
