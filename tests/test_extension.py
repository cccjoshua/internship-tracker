"""Chrome extension: the manifest is valid and complete, and the page reader passes its site fixtures (when Node + Playwright exist)."""
import json
import os
import shutil
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension")


class ExtensionTest(unittest.TestCase):
    def test_manifest_is_mv3_least_privilege_and_complete(self):
        m = json.load(open(os.path.join(EXT, "manifest.json")))
        self.assertEqual(m["manifest_version"], 3)
        self.assertEqual(sorted(m["permissions"]), ["activeTab", "contextMenus", "scripting", "storage"])  # no "tabs", no access to every site
        self.assertTrue(all(h.startswith(("http://127.0.0.1", "http://localhost")) for h in m["host_permissions"]))
        # sites beyond the tracker are only optional: asked per site, for an embedded job board
        self.assertEqual(m.get("optional_host_permissions"), ["https://*/*"])
        self.assertEqual(m["background"], {"service_worker": "background.js", "type": "module"})
        files = [m["action"]["default_popup"], *m["icons"].values(), *m["action"]["default_icon"].values(), "popup.js", "popup.css", "extract.js", "email.js", "background.js", "submitted.js", "watch.js", "clip.js", "look.js"]
        for f in files:
            self.assertTrue(os.path.exists(os.path.join(EXT, f)), f)
        # The two automatic features: their sites are asked for at run time (optional), never declared up front
        bg = open(os.path.join(EXT, "background.js"), encoding="utf-8").read()
        self.assertIn("registerContentScripts", bg)
        self.assertNotIn("content_scripts", m)

    @unittest.skipUnless(shutil.which("node"), "node not installed")
    def test_page_reader_fixtures(self):
        env = dict(os.environ)
        try:
            env["NODE_PATH"] = subprocess.run(["npm", "root", "-g"], capture_output=True, text=True, timeout=20).stdout.strip()
        except Exception:
            pass
        probe = subprocess.run(["node", "-e", "require('playwright')"], capture_output=True, env=env)
        if probe.returncode:
            self.skipTest("Playwright not installed for Node")
        for t in ("extract.test.js", "card.test.js"):
            r = subprocess.run(["node", os.path.join(ROOT, "tests", "ext", t)], capture_output=True, text=True, env=env, timeout=120)
            if r.returncode and "Executable doesn't exist" in r.stdout + r.stderr:
                self.skipTest("Playwright's browser is not installed: run `npx playwright install chromium-headless-shell`")
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
