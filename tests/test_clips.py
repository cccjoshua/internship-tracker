"""Tests for the Chrome extension endpoints (clips.py + server routes)."""
import json
import os
import shutil
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import ai  # noqa: E402
import clips  # noqa: E402
import server  # noqa: E402

EXT = {"Origin": "chrome-extension://abcdefghijklmnopabcdefghijklmnop", "X-IAT-Client": "extension"}
DESC = ("We are hiring a Software Engineer Intern to build IVR call flows in Java. "
        "Legally authorized to work in the United States now and in the future. " + "Responsibilities include testing and code review. " * 6)


class ClipTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        server.configure(self.tmp)
        self.httpd = server.Server(("127.0.0.1", 0), server.Handler)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self._an = ai.analyze
        self.analyzed = []
        ai.analyze = lambda meta, *a, **k: self.analyzed.append(meta)

    def tearDown(self):
        ai.analyze = self._an
        self.httpd.shutdown()
        self.httpd.server_close()
        shutil.rmtree(self.tmp)

    def j(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(self.base + path, data=data, method=method, headers={"Content-Type": "application/json", **(headers or {})})
        try:
            with urllib.request.urlopen(r) as res:
                return res.status, json.loads(res.read() or b"null"), res.headers
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"null"), e.headers

    def test_canonical_urls_collapse_tracking_and_job_ids(self):
        self.assertEqual(clips.canonical_url("https://www.linkedin.com/jobs/view/software-engineer-intern-at-acme-4012345678/?trk=public&refId=x"), "https://www.linkedin.com/jobs/view/4012345678/")
        self.assertEqual(clips.canonical_url("https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=intern"), "https://www.linkedin.com/jobs/view/4012345678/")
        self.assertEqual(clips.canonical_url("https://app.joinhandshake.com/stu/postings/9876543?ref=feed"), "https://app.joinhandshake.com/jobs/9876543")
        self.assertEqual(clips.canonical_url("https://boards.greenhouse.io/acme/jobs/123?gh_src=abc&utm_source=x#app"), "https://boards.greenhouse.io/acme/jobs/123")
        self.assertEqual(clips.listing_key("https://Example.com/Job/1/", "A", "B"), "https://example.com/job/1")
        self.assertEqual(clips.listing_key("", "Acme Inc", "Software Intern - Summer 2027"), "k:acmeinc|software")

    def test_extension_can_ping_check_and_add_but_other_sites_cannot(self):
        code, r, h = self.j("GET", "/api/clip/ping", headers=EXT)
        self.assertEqual((code, r["ok"]), (200, True))
        self.assertEqual(h.get("Access-Control-Allow-Origin"), EXT["Origin"])
        self.assertEqual(self.j("GET", "/api/clip/ping", headers={"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.j("POST", "/api/clip", {"company": "A", "role": "B"}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.j("GET", "/api/clips", headers=EXT)[0], 403)  # only the tracker page reads the queue
        code, r, _ = self.j("POST", "/api/clip/check", {"url": "https://www.linkedin.com/jobs/view/4012345678/?trk=x", "company": "Acme", "role": "Data Engineer Intern"}, EXT)
        self.assertEqual((code, r["match"], r["track"]), (200, None, "DE"))
        self.assertEqual(r["url"], "https://www.linkedin.com/jobs/view/4012345678/")

    def test_add_queues_the_job_stores_its_text_and_flags_sponsorship(self):
        body = {"company": "T-Mobile", "role": "Software Engineer Intern", "url": "https://www.linkedin.com/jobs/view/4012345678/?trk=x", "location": "Overland Park, KS",
                "deadline": "2026-11-04", "posted": "nonsense", "status": "applied", "source": "LinkedIn", "description": DESC, "analyze": True, "pay": "$27–$50 per hour"}
        self.assertEqual(self.j("POST", "/api/clip", {"company": "", "role": "x"}, EXT)[0], 400)
        code, r, _ = self.j("POST", "/api/clip", body, EXT)
        self.assertEqual(code, 200)
        c = r["clip"]
        self.assertEqual((c["status"], c["sponsor"], c["track"], c["url"]), ("applied", "no", "SWE", "https://www.linkedin.com/jobs/view/4012345678/"))
        self.assertTrue(r["open"].endswith("/#job/" + c["id"]))
        q = self.j("GET", "/api/clips")[1]["pending"]
        self.assertEqual([x["id"] for x in q], [c["id"]])
        self.assertEqual((q[0]["posted"], q[0]["deadline"], q[0]["pay"]), ("", "2026-11-04", "$27–$50 per hour"))
        rec = ai.load_job(q[0]["key"])
        self.assertEqual(rec["textSource"], "extension")
        self.assertIn("IVR call flows", rec["text"])
        # a second save of the same job (any tracking link) is a duplicate, also while still queued
        code, r, _ = self.j("POST", "/api/clip", dict(body, url="https://www.linkedin.com/jobs/search/?currentJobId=4012345678"), EXT)
        self.assertEqual((code, r["match"]["pending"]), (409, True))
        # The queue keeps the clip until tracker.json really contains it (a failed page save never loses it).
        self.assertEqual(self.j("POST", "/api/clips/ack", {"added": [c["id"]]})[1]["removed"], 0)
        self.assertEqual(len(self.j("GET", "/api/clips")[1]["pending"]), 1)
        server.write_state({"rev": 1, "apps": [{"id": c["id"], "company": "x", "role": "y"}]})
        self.assertEqual(self.j("POST", "/api/clips/ack", {"added": [c["id"]]})[1]["removed"], 1)
        self.assertEqual(self.j("GET", "/api/clips")[1]["pending"], [])

    def test_a_link_only_clip_reads_the_posting_in_the_background(self):
        # right-click menu: no description, so the server reads the posting from its link (then analyzes when asked)
        import threading as th
        seen, done = [], th.Event()
        orig = ai.ensure_text
        def fake(meta, pasted=None, refetch=False):
            seen.append((meta["url"], pasted)); done.set(); return {}
        ai.ensure_text = fake
        try:
            code, r, _ = self.j("POST", "/api/clip", {"company": "Gamma", "role": "Data Analyst Intern", "url": "https://boards.greenhouse.io/gamma/jobs/42", "fetchText": True, "analyze": False}, EXT)
            self.assertEqual(code, 200)
            self.assertTrue(done.wait(5))
            self.assertEqual(seen, [("https://boards.greenhouse.io/gamma/jobs/42", None)])
        finally:
            ai.ensure_text = orig

    def test_clips_and_saved_jobs_carry_the_facts_a_feed_listing_has(self):
        body = {"company": "Acme", "role": "Data Engineer Intern", "url": "https://boards.greenhouse.io/acme/jobs/7",
                "description": "Currently pursuing a Master's degree in CS. Build ETL pipelines in Python and SQL with Airflow. "
                "You will own data quality checks for the analytics warehouse, work with product teams on event tracking, document data contracts, "
                "and present results to the team every week. Must be authorized to work in the U.S. now and in the future without sponsorship."}
        code, r, _ = self.j("POST", "/api/clip", body, EXT)
        self.assertEqual(code, 200)
        f = self.j("GET", "/api/clips")[1]["pending"][0]["facts"]
        self.assertTrue({"Python", "SQL", "Airflow", "ETL"} <= set(f["skillsFound"]))
        self.assertEqual((f["degrees"], f["noSponsor"], f["textRead"]), (["Master's"], True, True))
        # the page asks for facts of jobs it already has (same key as the clip); jobs with no saved text get none
        key = self.j("GET", "/api/clips")[1]["pending"][0]["key"]
        got = self.j("POST", "/api/facts", {"items": [{"key": key, "company": "Acme"}, {"key": "nope", "company": "X"}]})[1]["facts"]
        self.assertEqual(list(got), [key])
        self.assertNotIn("role", got[key])                       # facts alone unless asked: they are stored on the job
        # Insights asks for who and what too, for analyzed jobs that are no longer in the feed
        got = self.j("POST", "/api/facts", {"withJob": True, "items": [{"key": key}]})[1]["facts"][key]
        self.assertEqual((got["company"], got["role"]), ("Acme", "Data Engineer Intern"))
        self.assertEqual(self.j("POST", "/api/facts", {"items": []}, {"Origin": "https://evil.example"})[0], 403)

    def test_check_finds_jobs_already_in_the_tracker(self):
        server.write_state({"rev": 1, "apps": [{"id": "x1", "company": "Acme", "role": "Data Analyst Intern", "status": "applied", "url": "https://jobs.lever.co/acme/123",
                                                  "history": [{"s": "saved", "d": "2026-10-20"}, {"s": "applied", "d": "2026-10-22"}]}]})
        m = self.j("POST", "/api/clip/check", {"url": "https://jobs.lever.co/acme/123?lever-source=LinkedIn", "company": "", "role": ""}, EXT)[1]["match"]
        self.assertEqual((m["id"], m["status"], m["applied"]), ("x1", "applied", "2026-10-22"))
        m = self.j("POST", "/api/clip/check", {"url": "", "company": "ACME", "role": "Data Analyst Intern (Summer 2027)"}, EXT)[1]["match"]
        self.assertEqual(m["id"], "x1")
        self.assertEqual(self.j("POST", "/api/clip", {"company": "Acme", "role": "Data Analyst Intern"}, EXT)[0], 409)

    def test_submitted_marks_a_saved_job_once_and_leaves_later_stages_alone(self):
        server.write_state({"rev": 1, "apps": [
            {"id": "s1", "company": "Acme", "role": "Data Engineer Intern", "status": "saved", "url": "https://boards.greenhouse.io/acme/jobs/77", "history": [{"s": "saved", "d": "2026-12-01"}]},
            {"id": "i1", "company": "Beta", "role": "SWE Intern", "status": "interview", "url": "https://jobs.lever.co/beta/9", "history": []}]})
        self.assertEqual(self.j("POST", "/api/clip/submitted", {"url": "https://boards.greenhouse.io/acme/jobs/77"}, {"Origin": "https://evil.example"})[0], 403)
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://boards.greenhouse.io/acme/jobs/77?gh_src=x", "company": "", "role": ""}, EXT)
        self.assertEqual((code, r["result"], r["match"]["id"]), (200, "marked", "s1"))
        self.j("POST", "/api/clip/submitted", {"url": "https://boards.greenhouse.io/acme/jobs/77"}, EXT)  # the confirmation seen twice
        q = [c for c in clips.pending() if c.get("kind") == "applied"]
        self.assertEqual([(c["appId"], c["company"]) for c in q], [("s1", "Acme")])
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://jobs.lever.co/beta/9"}, EXT)
        self.assertEqual((code, r["result"]), (200, "already"))

    def test_submitted_matches_a_saved_job_worded_differently_but_never_guesses_between_two(self):
        server.write_state({"rev": 1, "apps": [
            {"id": "a", "company": "Acme Robotics, Inc.", "role": "Software Engineering Intern", "status": "saved", "url": "https://www.linkedin.com/jobs/view/4000000001/"},
            {"id": "b", "company": "Initech", "role": "Software Engineer Intern - Backend", "status": "saved"},
            {"id": "c", "company": "Initech", "role": "Software Engineer Intern - Frontend", "status": "saved"}]})
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://boards.greenhouse.io/acmerobotics/jobs/4001", "company": "Acmerobotics", "role": "Software Engineer Intern, Summer 2027"}, EXT)
        self.assertEqual((code, r["result"], r["match"]["id"]), (200, "marked", "a"))
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://initech.wd5.myworkdayjobs.com/x", "company": "Initech", "role": "Software Engineer Intern"}, EXT)
        self.assertEqual((code, r["result"]), (200, "ambiguous"))
        self.assertEqual(sorted(o["id"] for o in r["match"]["options"]), ["b", "c"])
        self.assertEqual([c for c in clips.pending() if c.get("appId") in ("b", "c")], [])  # nothing changes until you pick
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://jobs.lever.co/hooli/1", "company": "Acme Robotics", "role": "Hardware Intern"}, EXT)
        self.assertEqual(r["clip"]["status"], "applied")  # a different role at a known company is a new application

    def test_submitted_adds_an_unknown_job_as_applied_or_asks_when_it_cannot_tell(self):
        server.write_state({"rev": 1, "apps": []})
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://jobs.ashbyhq.com/zeta/application/submitted"}, EXT)
        self.assertEqual((code, r["result"]), (422, "needs"))
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://jobs.ashbyhq.com/zeta/123", "company": "Zeta", "role": "Data Science Intern", "source": "Ashby"}, EXT)
        self.assertEqual((code, r["clip"]["status"], r["clip"]["company"]), (200, "applied", "Zeta"))
        # a clip still waiting for the page is the match the next time: no second copy
        code, r, _ = self.j("POST", "/api/clip/submitted", {"url": "https://jobs.ashbyhq.com/zeta/123", "company": "Zeta", "role": "Data Science Intern"}, EXT)
        self.assertEqual((code, r["result"]), (200, "marked"))
        self.assertEqual(len(clips.pending()), 1)


if __name__ == "__main__":
    unittest.main()


class SponsorOfClip(unittest.TestCase):
    def test_citizens_persons_clearance_count_as_no(self):
        for t in ("Applicants must be a U.S. citizen.", "Due to ITAR, candidates must be U.S. persons.",
                  "Must be able to obtain a security clearance.", "This position is not eligible for visa sponsorship."):
            self.assertEqual(clips.sponsor_of(t), "no", t)
        self.assertEqual(clips.sponsor_of("CPT and OPT students are welcome to apply."), "yes")
        self.assertEqual(clips.sponsor_of("You may opt out of emails. Build pipelines in Python."), "unknown")
