"""One .zip with everything you typed: what is in it, what is not, and that a bad file changes nothing."""
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import fullbackup as F  # noqa: E402


def put(d, name, obj):
    p = os.path.join(d, *name.split("/"))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(obj, f)


def get(d, name):
    with open(os.path.join(d, *name.split("/")), encoding="utf-8") as f:
        return json.load(f)


def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for n, t in files.items():
            z.writestr(n, t)
    return b.getvalue()


class FullBackupTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        put(self.d, "tracker.json", {"rev": 5, "apps": [{"id": "a"}]})
        put(self.d, "profile.json", {"rev": 3, "basics": {"name": "Ada"}})
        put(self.d, "resumes/r1.json", {"key": "r1"})
        put(self.d, "ai/jobs/j1.json", {"text": "posting"})
        put(self.d, "secrets.json", {"key": "KEEP-ME-HERE"})
        put(self.d, "extensions.json", {"allowed": []})
        put(self.d, "cache/simplify.json", [])

    def tearDown(self):
        shutil.rmtree(self.d)

    def test_holds_your_work_and_no_keys(self):
        raw = F.make(self.d)
        names = set(zipfile.ZipFile(io.BytesIO(raw)).namelist())
        self.assertEqual(names, {"manifest.json", "tracker.json", "profile.json", "resumes/r1.json", "ai/jobs/j1.json"})
        self.assertNotIn(b"KEEP-ME-HERE", b"".join(zipfile.ZipFile(io.BytesIO(raw)).read(n) for n in names))

    def test_round_trip_sets_the_current_data_aside(self):
        raw = F.make(self.d)
        put(self.d, "tracker.json", {"rev": 9, "apps": []})
        put(self.d, "resumes/r2.json", {"key": "made later"})
        aside = F.restore(self.d, F.read(raw))
        self.assertEqual(get(self.d, "tracker.json"), {"rev": 10, "apps": [{"id": "a"}]})  # newer than any open page
        self.assertFalse(os.path.exists(os.path.join(self.d, "resumes", "r2.json")))
        self.assertEqual(get(self.d, "backups/" + aside + "/resumes/r2.json"), {"key": "made later"})
        self.assertEqual(get(self.d, "backups/" + aside + "/tracker.json")["rev"], 9)
        self.assertEqual(get(self.d, "secrets.json"), {"key": "KEEP-ME-HERE"})

    def test_a_file_that_is_not_ours_is_refused(self):
        ok = {"manifest.json": "{}", "tracker.json": '{"apps": []}'}
        self.assertEqual(set(F.read(zipped(ok))), {"tracker.json"})
        for bad in (b"not a zip", zipped({"tracker.json": "{}"}), zipped(dict(ok, **{"../evil.json": "{}"})), zipped(dict(ok, **{"resumes/../../x.json": "{}"})),
                    zipped(dict(ok, **{"secrets.json": "{}"})), zipped(dict(ok, **{"server.py": "x"})), zipped(dict(ok, **{"resumes/r.json": "{broken"}))):
            with self.assertRaises(F.BadBackup):
                F.read(bad)


if __name__ == "__main__":
    unittest.main()
