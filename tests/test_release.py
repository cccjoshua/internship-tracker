"""What a published app must survive: broken files, hostile and oversized requests, a full disk, a busy port.
Each case failed (or was not covered) in the check of December 30, 2026."""
import errno
import gzip
import http.client
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import ai  # noqa: E402
import fetcher  # noqa: E402
import server  # noqa: E402


def app(i, **k):
    return dict({"id": f"a{i}", "company": "Acme", "role": "Intern", "status": "saved", "history": []}, **k)


class Release(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        server.configure(self.dir)
        self.httpd = server.Server(("127.0.0.1", 0), server.Handler)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def req(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        c.request(method, path, body if isinstance(body, (bytes, type(None))) else json.dumps(body), headers or {})
        r = c.getresponse()
        raw = r.read()
        c.close()
        return r.status, json.loads(raw) if raw[:1] in b"{[" and raw else raw

    def test_a_save_must_say_which_version_it_changes(self):
        self.assertEqual(self.req("PUT", "/api/state", {"apps": [app(1)]})[0], 200)  # nothing there yet
        code, r = self.req("PUT", "/api/state", {"apps": []})
        self.assertEqual(code, 428, r)
        self.assertEqual(len(server.load_state()["apps"]), 1)
        self.assertEqual(self.req("PUT", "/api/profile", {"profile": {"basics": {"name": "A"}}, "baseRev": 0})[0], 200)
        self.assertEqual(self.req("PUT", "/api/profile", {"profile": {}})[0], 428)
        self.assertEqual(server.load_profile()["basics"]["name"], "A")

    def test_nothing_a_browser_cannot_read_is_saved(self):
        for bad in (b'{"apps":[],"x":NaN}', b'{"apps":[],"x":-Infinity}', b"[" * 200000, b'{"apps":'):
            code, r = self.req("PUT", "/api/state", bad)
            self.assertEqual(code, 400, bad[:30])
            self.assertIn("error", r)
        self.assertFalse(os.path.exists(server.STATE))
        code, r = self.req("PUT", "/api/state", {"apps": [app(1), app(1)]})
        self.assertEqual((code, r["problems"]), (400, ["apps[1].id: used twice"]))

    def test_a_refused_upload_still_gets_its_answer(self):
        code, r = self.req("POST", "/api/facts", b"x" * (3 * 1024 * 1024))  # over this call's limit, more than a socket holds
        self.assertEqual(code, 413, r)
        code, r = self.req("PUT", "/api/nope", b"x" * (3 * 1024 * 1024))
        self.assertEqual((code, r["error"]), (404, "Not found."))
        for m in ("DELETE", "PATCH"):
            self.assertEqual(self.req(m, "/api/state")[1]["error"][:11], "Unsupported")

    def test_a_stalled_upload_lets_go(self):
        with mock.patch.object(server.Handler, "timeout", 1):
            s = socket.create_connection(("127.0.0.1", self.port))
            s.sendall(f"PUT /api/state HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nContent-Length: 1000\r\n\r\n{{".encode())
            s.settimeout(8)
            self.assertEqual(s.recv(100), b"")
            s.close()
            s = socket.create_connection(("127.0.0.1", self.port))
            s.sendall(b"\x00\x01 nonsense\r\n\r\n")
            s.settimeout(8)
            s.recv(200)
            s.close()
        self.assertEqual(self.req("GET", "/api/about")[0], 200)

    def test_losing_many_applications_is_copied_first(self):
        self.req("PUT", "/api/state", {"apps": [app(i) for i in range(9)]})
        self.req("PUT", "/api/state", {"apps": [app(i) for i in range(9)], "baseRev": 1})
        n = len(server.list_backups())
        time.sleep(1.1)  # copies are named by the second
        self.assertEqual(self.req("PUT", "/api/state", {"apps": [], "baseRev": 2})[0], 200)
        L = server.list_backups()
        self.assertEqual(len(L), n + 1)
        self.assertEqual(len(server._read(os.path.join(server.BACKUPS, L[0]))["apps"]), 9)
        with open(os.path.join(server.BACKUPS, "tracker-2020-01-01-010101.json"), "w") as f:
            f.write('{"apps": [')
        self.assertNotIn("tracker-2020-01-01-010101.json", [b["name"] for b in self.req("GET", "/api/backups")[1]])

    def test_twenty_tabs_saving_at_once_lose_nothing(self):
        self.req("PUT", "/api/state", {"apps": [app(0)]})
        errs = []

        def add(i):
            try:
                while True:
                    s = self.req("GET", "/api/state")[1]
                    code = self.req("PUT", "/api/state", {"apps": s["apps"] + [app(i)], "baseRev": s["rev"]})[0]
                    if code == 200:
                        return
                    if code != 409:
                        raise AssertionError(code)
            except Exception as e:  # a dropped connection
                errs.append(e)
        T = [threading.Thread(target=add, args=(i,)) for i in range(1, 21)]
        [t.start() for t in T]
        [t.join() for t in T]
        self.assertEqual(errs, [])
        s = server.load_state()
        self.assertEqual((len({a["id"] for a in s["apps"]}), s["rev"]), (21, 21))

    def test_a_full_disk_says_so(self):
        self.req("PUT", "/api/state", {"apps": [app(1)]})
        with mock.patch.object(server.safeio, "write_bytes", side_effect=OSError(errno.ENOSPC, "No space left on device")), mock.patch.object(server.traceback, "print_exc"):
            code, r = self.req("PUT", "/api/state", {"apps": [app(2)], "baseRev": 1})
        self.assertEqual((code, r["error"]), (507, "Not saved: the disk is full."))
        self.assertEqual(server.load_state()["apps"][0]["id"], "a1")

    def test_a_busy_port_is_explained(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "server.py"), "--port", str(self.port), "--data", self.dir, "--no-browser", "--no-fetch"],
                           capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 1)
        self.assertIn(f"Port {self.port} is already in use", r.stderr)
        self.assertNotIn("Traceback", r.stderr)

    def test_the_log_is_cut_and_an_update_waits_for_claude(self):
        p = os.path.join(self.dir, "x.log")
        with open(p, "w") as f:
            f.writelines(f"line {i}\n" for i in range(5000))
        server.trim_log(p, limit=10000, keep=1000)
        with open(p) as f:
            L = f.read().splitlines()
        self.assertEqual(L[-1], "line 4999")
        self.assertRegex(L[0], r"^line \d+$")
        self.assertLess(os.path.getsize(p), 1001)
        seen = []
        ai._counted(lambda: seen.append(ai.busy()))()
        self.assertEqual((seen, ai.busy()), ([True], False))

    def test_about_and_the_update_check(self):
        with open(os.path.join(ROOT, "CHANGELOG.md"), encoding="utf-8") as f:
            top = re.search(r"^## (\d+\.\d+(?:\.\d+)?) ", f.read(), re.M)[1]
        self.assertFalse(server.newer(top, server.VERSION) or server.newer(server.VERSION, top), "VERSION in server.py is the newest heading in CHANGELOG.md")
        self.assertEqual(self.req("GET", "/api/about")[1]["version"], server.VERSION)
        with open(os.path.join(ROOT, "web", "app", "settings.js"), encoding="utf-8") as f:
            self.assertEqual(re.search(r"NEWS = \{ v: '([\d.]+)'", f.read())[1], ".".join(server.VERSION.split(".")[:2]), "What's new in Settings › About describes this version")
        self.assertEqual(self.req("POST", "/api/update-check", b"", {"Origin": "https://evil.example"})[0], 403)
        for tag, want in (("v99.0", True), ("v1.0.0", False), ("v" + server.VERSION, False)):
            with mock.patch.object(fetcher, "http_get", return_value=(200, {}, json.dumps({"tag_name": tag}).encode())) as g:
                self.assertEqual(self.req("POST", "/api/update-check", b"")[1]["newer"], want)
                self.assertTrue(g.call_args[0][0].startswith("https://api.github.com/repos/" + server.REPO))
        with mock.patch.object(fetcher, "http_get", side_effect=OSError("offline")):
            self.assertIn("did not answer", self.req("POST", "/api/update-check", b"")[1]["error"])

    def test_a_page_without_end_is_refused(self):
        bomb = gzip.compress(b"0" * (fetcher.MAX_PAGE + 10))
        with self.assertRaises(ValueError):
            fetcher._decoded({"Content-Encoding": "gzip"}, bomb, fetcher.MAX_PAGE)
        self.assertEqual(fetcher._decoded({"Content-Encoding": "gzip"}, gzip.compress(b"ok"), fetcher.MAX_PAGE), b"ok")


if __name__ == "__main__":
    unittest.main()
