"""Tests for the Chrome extension endpoints (clips.py + server routes)."""
import datetime as dt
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

EXT_ID = "abcdefghijklmnopabcdefghijklmnop"
EXT = {"Origin": "chrome-extension://" + EXT_ID, "X-IAT-Client": "extension"}
DESC = ("We are hiring a Software Engineer Intern to build IVR call flows in Java. "
        "Legally authorized to work in the United States now and in the future. " + "Responsibilities include testing and code review. " * 6)


class ClipTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        server.configure(self.tmp)
        self.httpd = server.Server(("127.0.0.1", 0), server.Handler)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        clips.ASKING[EXT_ID] = dt.datetime.now()
        clips.decide(EXT_ID, True)  # allowed once, as in the tracker's dialog
        self._an = ai.analyze
        self.analyzed = []
        ai.analyze = lambda meta, *a, **k: self.analyzed.append(meta)

    def tearDown(self):
        ai.analyze = self._an
        self.httpd.shutdown()
        self.httpd.server_close()
        shutil.rmtree(self.tmp)

    def test_a_posting_only_a_browser_can_show_goes_to_its_listing(self):
        with open(os.path.join(self.tmp, "listings.json"), "w", encoding="utf-8") as f:
            json.dump({"listings": [{"id": "sx-1", "source": "simplify", "company": "Globex", "role": "Software Developer Intern", "url": "https://careers.ibm.com/en_US/careers/JobDetail?jobId=128497", "textRead": False, "textTries": 3},
                                    {"id": "sx-2", "source": "simplify", "company": "Globex", "role": "Software Developer Intern", "url": "https://careers.ibm.com/en_US/careers/JobDetail?jobId=128498", "textRead": False}]}, f)
        here = {"url": "https://careers.ibm.com/careers/JobDetail?lang=en&jobId=128498", "company": "Globex", "role": "Software Developer Intern"}
        row = self.j("POST", "/api/clip/check", here, EXT)[1]["listing"]
        self.assertEqual((row["id"], row["analyzed"], row["read"]), ("sx-2", False, False), "by the employer's number, not by the title")
        jd = "What you will do: build services in Python and SQL. Requirements: pursuing a degree in Computer Science. " * 8
        code, r, _ = self.j("POST", "/api/clip/read", dict(here, description=jd, analyze=False), EXT)
        self.assertEqual((code, r["id"], r["analyzing"]), (200, "sx-2", False))
        rec = ai.load_job("https://careers.ibm.com/en_us/careers/jobdetail?jobid=128498")
        self.assertEqual((rec["textSource"], "Python" in rec["text"]), ("extension", True))
        self.assertTrue(self.j("POST", "/api/clip/check", here, EXT)[1]["listing"]["read"])
        self.assertEqual(clips.pending(), [], "nothing was added to the applications")
        self.assertEqual(self.j("POST", "/api/clip/read", dict(here, description="Sign in to continue"), EXT)[0], 422)
        self.assertEqual(self.j("POST", "/api/clip/read", {"url": "https://acme.com/jobs/9", "company": "Acme", "role": "Chef", "description": jd}, EXT)[0], 404)
        self.assertEqual(self.j("POST", "/api/clip/read", dict(here, description=jd), {"Origin": "https://evil.example"})[0], 403)

    def test_a_wrong_type_is_a_400_not_a_server_error(self):
        for path, body, h in (("/api/clip/check", {"url": 5}, EXT), ("/api/clip", {"company": ["x"], "role": "y", "url": "https://x.com"}, EXT), ("/api/clips/ack", {"added": True}, None),
                              ("/api/ai/key", {"key": {"a": 1}}, None), ("/api/resume/fit", {"resume": "x"}, None), ("/api/job/text", {"key": "k", "text": 5}, None)):
            self.assertEqual(self.j("POST", path, body, h or {"Origin": self.base})[0], 400, path)

    def test_a_clip_may_carry_notes(self):
        # Clipper 1.8 was refused on every save because "notes" was checked as an object everywhere.
        code, r, _ = self.j("POST", "/api/clip", {"company": "Umbra", "role": "Data Science Intern", "url": "https://jobs.example.com/umbra/1", "notes": "Term: Summer 2027"}, EXT)
        self.assertEqual(code, 200, r)
        self.assertEqual(clips.pending()[-1]["notes"], "Term: Summer 2027")
        self.assertEqual(self.j("POST", "/api/clip", {"company": "Umbra", "role": "Other Intern", "notes": {"a": 1}}, EXT)[0], 400)

    def test_an_email_is_sure_only_when_the_employer_wrote_about_the_one_role_that_fits(self):
        import mailread
        import datetime as dt
        st = {"apps": [{"id": "a", "company": "Globex", "role": "Data Analyst Intern", "status": "applied", "history": [{"s": "applied", "d": "2026-12-01"}]},
                       {"id": "b", "company": "Initech", "role": "Software Engineer Intern", "status": "interview", "history": []}]}
        text = "Thank you for applying for the Data Analyst Intern position at Globex. Unfortunately, we have decided to move forward with other candidates."
        sure = lambda **k: mailread.read(st, dict({"subject": "Your application", "text": text, "fromName": "Globex Careers", "from": "jobs@globex.com", "date": "2026-12-10"}, **k), dt.date(2026, 12, 23))["sure"]
        self.assertTrue(sure())
        self.assertTrue(sure(**{"from": "no-reply@us.greenhouse-mail.io"}), "a recruiting system writing in the employer's name")
        self.assertFalse(sure(**{"from": "friend@gmail.com"}), "a personal address")
        self.assertFalse(sure(**{"from": "cc1@rice.edu"}), "your own school address")
        self.assertFalse(sure(fromName="Career News", **{"from": "news@jobletter.com"}), "a newsletter that names the employer")
        self.assertFalse(sure(date="2026-11-01"), "older than the application")
        self.assertFalse(sure(text="Thank you for applying for the Hardware Research Intern position at Globex. Unfortunately, we will not be moving forward."), "another role")
        self.assertFalse(sure(text="Thank you for applying for the Data Analyst Intern position at Globex."), "no change")

    def test_undo_drops_a_waiting_change_or_asks_the_page_to_take_it_back(self):
        st = {"apps": [{"id": "a", "company": "Globex", "role": "Data Analyst Intern", "status": "applied"}]}
        clips._write({"pending": []})
        c = clips.stage({"appId": "a", "stage": "rejected", "date": "2026-12-10", "auto": True}, st)
        self.assertTrue(c["auto"])
        clips.unstage({"id": c["id"], "appId": "a", "stage": "rejected", "date": "2026-12-10"}, st)
        self.assertEqual(clips.pending(), [])
        clips.unstage({"id": c["id"], "appId": "a", "stage": "rejected", "date": "2026-12-10"}, st)
        self.assertEqual([(x["kind"], x["stage"], x["date"]) for x in clips.pending()], [("unstage", "rejected", "2026-12-10")])
        with self.assertRaises(ValueError):
            clips.unstage({"id": "x", "appId": "gone", "stage": "rejected"}, st)

    def test_the_extension_learns_the_appearance_and_the_visa_history(self):
        self.j("GET", "/api/clips?look=light", headers={"Origin": self.base})
        self.assertEqual(self.j("GET", "/api/clip/ping", headers=EXT)[1]["look"], "light")
        self.j("GET", "/api/clips?look=<script>", headers={"Origin": self.base})
        self.assertEqual(self.j("GET", "/api/clip/ping", headers=EXT)[1]["look"], "light", "anything else is ignored")
        self.assertIn("h1b", self.j("POST", "/api/clip/check", {"company": "Globex", "role": "x"}, EXT)[1])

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

    def test_an_application_nobody_placed_is_asked_about_until_it_is_answered(self):
        """The card on the job site closes with its page. Before, an unanswered one was lost."""
        server.write_state({"rev": 1, "apps": [
            {"id": "b", "company": "Initech", "role": "Software Engineer Intern - Backend", "status": "saved"},
            {"id": "c", "company": "Initech", "role": "Software Engineer Intern - Frontend", "status": "saved"}]})
        two = {"url": "https://initech.wd5.myworkdayjobs.com/x", "company": "Initech", "role": "Software Engineer Intern"}
        for _ in range(2):  # the confirmation page seen twice is one question
            self.assertEqual(self.j("POST", "/api/clip/submitted", two, EXT)[1]["result"], "ambiguous")
        self.assertEqual(self.j("POST", "/api/clip/submitted", {"url": "https://jobs.example.com/done", "company": "", "role": ""}, EXT)[0], 422)
        q = self.j("GET", "/api/clips")[1]["unsure"]
        self.assertEqual([(x["company"], sorted(o["id"] for o in x["options"])) for x in q], [("Initech", ["b", "c"]), ("", [])])
        self.assertEqual(self.j("POST", "/api/clips/sent", {"id": q[0]["id"], "appId": "b"}, EXT)[0], 403)  # the page answers, not an extension
        self.assertEqual(self.j("POST", "/api/clips/sent", {"id": q[0]["id"], "appId": "gone"})[0], 409)
        self.assertEqual(self.j("POST", "/api/clips/sent", {"id": q[0]["id"], "appId": "b"})[0], 200)
        d = self.j("GET", "/api/clips")[1]
        self.assertEqual([(c["kind"], c["appId"], c["at"]) for c in d["pending"]], [("applied", "b", q[0]["at"])])  # on the day it was sent
        self.assertEqual([x["id"] for x in d["unsure"]], [q[1]["id"]])
        self.assertEqual(self.j("POST", "/api/clips/sent", {"id": q[0]["id"], "appId": "b"})[0], 409)  # answered already
        # filled in through the extension's form: the same address answers the question
        self.assertEqual(self.j("POST", "/api/clip", {"company": "Hooli", "role": "Data Intern", "url": "https://jobs.example.com/done", "status": "applied"}, EXT)[0], 200)
        self.assertEqual(self.j("GET", "/api/clips")[1]["unsure"], [])
        self.j("POST", "/api/clip/submitted", {"url": "https://jobs.example.com/x", "company": "", "role": ""}, EXT)
        d = clips._read(); d["unsure"][0]["at"] = "2020-01-01T00:00:00+00:00"; clips._write(d)
        self.assertEqual(clips.unsure(), [])  # two weeks are enough

    AMAT = "https://amat.wd1.myworkdayjobs.com/External/job/Santa-ClaraCA/Summer-2027-AI-Machine-Learning-Engineering-Intern_R2635961"

    def test_one_requisition_is_one_job_whatever_its_address_or_the_employers_wording(self):
        """Dec 29, 2026: an application sent on Workday was added a second time as "0001 Applied Materials, Inc"."""
        server.write_state({"rev": 1, "apps": [
            {"id": "old", "company": "Applied Materials", "role": "AI Intern", "status": "withdrawn", "url": self.AMAT + "-1", "history": [{"s": "saved", "d": "2026-12-01"}, {"s": "withdrawn", "d": "2026-12-02"}]},
            {"id": "am", "company": "Applied Materials", "role": "AI/Machine Learning Engineering Intern", "status": "saved", "location": "Santa Clara, CA", "url": self.AMAT}]})
        sent = {"company": "0001 Applied Materials, Inc", "role": "Summer 2027 AI/Machine Learning Engineering Intern- Master's/PhD (Santa Clara, CA)",
                "url": "https://amat.wd1.myworkdayjobs.com/en-US/External/job/Santa-Clara%2CCA/Summer-2027-AI-Machine-Learning-Engineering-Intern_R2635961/apply/applyManually"}
        code, r, _ = self.j("POST", "/api/clip/submitted", sent, EXT)
        self.assertEqual((code, r["result"], r["match"]["id"]), (200, "marked", "am"))
        # the same words without a number in the address still find it: the city and the degree are not part of the title
        self.assertEqual(clips.near(server.load_state(), sent["company"], sent["role"], "https://amat.wd1.myworkdayjobs.com/x")["id"], "am")

    def test_two_requisitions_with_one_title_stay_two_jobs(self):
        server.write_state({"rev": 1, "apps": [{"id": "a", "company": "Acme", "role": "Data Intern", "status": "saved", "url": "https://acme.wd1.myworkdayjobs.com/x/job/Austin/Data-Intern_R-100001"}]})
        code, r, _ = self.j("POST", "/api/clip/submitted", {"company": "0012 - Acme", "role": "Data Intern", "url": "https://acme.wd1.myworkdayjobs.com/x/job/Dallas/Data-Intern_R-100002/apply"}, EXT)
        self.assertEqual((r["clip"]["company"], r["clip"]["url"]), ("Acme", "https://acme.wd1.myworkdayjobs.com/x/job/Dallas/Data-Intern_R-100002"))

    def test_a_confirmation_that_names_no_job_asks_about_the_one_you_came_from(self):
        server.write_state({"rev": 1, "apps": [{"id": "s", "company": "Sephora", "role": "Applied AI Intern", "status": "saved", "url": "https://jobs.sephora.com/USA/job/Applied-AI/1371172855/"},
                                                  {"id": "w", "company": "J. Wagner", "role": "Analytics Intern", "status": "saved", "url": "https://careers.wagner-group.com/x/job/Analytics/1467977933/"}]})
        form = {"company": "", "role": "Career Opportunities", "url": "https://career4.successfactors.com/career?company=x"}
        clips.OPENED.clear()
        self.assertEqual(self.j("POST", "/api/clip/submitted", form, EXT)[0], 422)  # nothing to go by: the person fills it in
        self.assertEqual(self.j("POST", "/api/clip/opened", {"id": "s"}, EXT)[0], 403)  # only the tracker page says what you opened
        self.assertEqual(self.j("POST", "/api/clip/opened", {"id": "s"})[0], 200)
        r = self.j("POST", "/api/clip/submitted", form, EXT)[1]
        self.assertEqual((r["result"], r["match"]["id"]), ("confirm", "s"))
        self.assertEqual([c for c in clips.pending() if c.get("appId") == "s"], [])  # asked, not recorded
        self.assertEqual(self.j("POST", "/api/clip/submitted", dict(form, company="Another Co"), EXT)[0], 422)  # the page names another employer
        r = self.j("POST", "/api/clip/submitted", dict(form, hint={"company": "J. Wagner", "role": "Analytics Intern", "url": ""}), EXT)[1]
        self.assertEqual(r["match"]["id"], "w")  # the posting read in Chrome comes before the last one opened
        # Dec 29, 2026: a SuccessFactors page that names the job but no employer was added as a second record of Chiesi
        q = {"company": "", "role": "Intern, Applied AI - Summer 2027", "url": "https://career2.successfactors.eu/portalcareer?_s.crb=x"}
        clips.OPENED.clear()
        r = self.j("POST", "/api/clip/check", q, EXT)[1]
        self.assertEqual((r["match"]["id"], r["guess"]), ("s", True))
        self.assertEqual(self.j("POST", "/api/clip/submitted", q, EXT)[1]["result"], "confirm")  # only the title agrees: asked
        clips.opened("s")
        self.assertEqual(self.j("POST", "/api/clip/submitted", q, EXT)[1]["result"], "marked")  # and you had just opened it: recorded
        clips.ack([c["id"] for c in clips.pending()])
        r = self.j("POST", "/api/clip/submitted", {"appId": "s"}, EXT)[1]
        self.assertEqual((r["result"], [c["kind"] for c in clips.pending() if c.get("appId") == "s"]), ("marked", ["applied"]))
        clips.OPENED.clear()

    def test_an_application_system_writes_for_the_employer_it_names(self):
        import mailread
        app = {"id": "af", "company": "Globex Family Insurance", "role": "Data Analyst Intern", "status": "applied", "url": "", "history": [{"s": "applied", "d": "2026-10-13"}]}
        mail = {"subject": "Summer 2027 Intern - Data Analyst at Globex Family Insurance", "from": "globex@myworkday.com", "fromName": "", "date": "2026-10-22",
                "text": "Dear Sam, Thank you for your interest in the Summer 2027 Intern - Data Analyst position at Globex Family Insurance. While you were not selected to move forward, we appreciate your interest."}
        r = mailread.read({"apps": [app]}, mail)
        self.assertEqual((r["stage"], r["pick"], r["sure"]), ("rejected", "af", True))
        self.assertFalse(mailread.read({"apps": [app]}, dict(mail, **{"from": "someone@myworkday.com.evil.example"}))["sure"])
        self.assertFalse(mailread.read({"apps": [app]}, dict(mail, **{"from": "a.friend@gmail.com"}))["sure"])
        self.assertEqual(mailread.role_in("", "Thank you for your application for Software Intern - CTJ (Job number: 200052634). We are glad."), "Software Intern - CTJ")

    def test_only_an_extension_you_allowed_is_answered(self):
        other = {"Origin": "chrome-extension://" + "b" * 32, "X-IAT-Client": "extension"}
        server.write_state({"rev": 1, "apps": [{"id": "x1", "company": "Acme", "role": "Data Intern", "status": "applied", "history": []}]})
        for p, b in (("/api/clip/hello", {"hello": 1}), ("/api/clip", {"company": "A", "role": "B"}), ("/api/clip/stage", {"appId": "x1", "stage": "rejected"}), ("/api/clip/email", {"subject": "x"}), ("/api/clip/answers", {"form": 1})):
            code, r, _ = self.j("POST", p, b, other)
            self.assertEqual((code, r.get("needsApproval")), (403, True), p)
        self.assertEqual(clips.pending(), [])
        self.assertEqual(self.j("GET", "/api/clips")[1]["asking"], ["b" * 32])
        self.assertEqual(self.j("POST", "/api/clip/extensions", {"id": "b" * 32, "allow": True}, other)[0], 403)  # it cannot allow itself
        self.assertEqual(self.j("POST", "/api/clip/extensions", {"id": "c" * 32, "allow": True})[0], 400)  # nobody asked
        self.assertEqual(self.j("POST", "/api/clip/extensions", {"id": "b" * 32, "allow": True})[0], 200)
        self.assertEqual(self.j("POST", "/api/clip/hello", {"hello": 1}, other)[0], 200)
        self.assertEqual(self.j("GET", "/api/clips")[1]["asking"], [])
        self.j("POST", "/api/clip/extensions", {"id": "b" * 32, "allow": False})
        self.assertEqual(self.j("POST", "/api/clip/hello", {"hello": 1}, other)[0], 403)
        self.assertEqual(self.j("POST", "/api/clip/hello", {"hello": 1}, EXT)[0], 200)

    def test_form_answers_carry_only_work_authorization(self):
        server.write_state({"rev": 1, "apps": [], "settings": {"workAuth": {"status": "F-1", "programEnd": "2028-05-15", "stem": True, "optStart": "2028-06-01"}, "places": ["TX"]}})
        with open(os.path.join(self.tmp, "profile.json"), "w", encoding="utf-8") as f:
            json.dump({"rev": 1, "basics": {"name": "Sam Lee", "email": "sam@example.com"}, "preferences": {"usCitizen": False, "needsSponsorship": True, "cptOpt": True, "graduation": "2028-05", "authStatement": "On F-1."}}, f)
        code, r, _ = self.j("POST", "/api/clip/answers", {"form": 1}, EXT)
        self.assertEqual(code, 200)
        self.assertEqual({k: r[k] for k in ("prefs", "workAuth")}, {"prefs": {"usCitizen": False, "needsSponsorship": True, "cptOpt": True, "authStatement": "On F-1."}, "workAuth": {"status": "F-1", "programEnd": "2028-05-15", "stem": True}})
        self.assertNotIn("Sam", json.dumps(r))
        self.assertEqual(self.j("POST", "/api/clip/answers", {"form": 1}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.j("GET", "/api/clip/answers", headers=EXT)[0], 404)

    def test_your_data_is_read_by_the_tracker_page_only(self):
        for p in ("/api/state", "/api/profile", "/api/backup/full", "/api/studio/docs"):
            for site in ("cross-site", "none", "same-site"):
                self.assertEqual(self.j("GET", p, headers={"Sec-Fetch-Site": site})[0], 403, p + " " + site)
        self.assertEqual(self.j("GET", "/api/state", headers={"Sec-Fetch-Site": "same-origin"})[0], 200)

    MAILS = [  # fictional wording modelled on common applicant-tracking emails: (subject, text, stage)
        ("Application Update: Data Intern", "Thank you for applying. Unfortunately, you haven\u2019t met the requirements for this position.", "rejected"),
        ("Your application to Acme", "After careful review, we have decided not to move forward with your application.", "rejected"),
        ("Your candidacy", "At this time we won\u2019t be moving forward with your application.", "rejected"),
        ("Update", "We are moving forward with candidates whose experience more closely matches the role.", "rejected"),
        ("Application status", "You were not selected for this position.", "rejected"),
        ("Schedule a call", "Your application is moving forward! Use this link to schedule a phone screen.", "interview"),
        ("Update", "We regret to inform you that the position has been filled.", "rejected"),
        ("Thank you for applying!", "We received your application. If you are not selected, we will let you know. Due to the volume of applications we are unable to respond to everyone.", "applied"),
        ("Thanks for applying", "Our team will review it. You may be asked to complete an online assessment.", "applied"),
        ("Next step", "Please complete the coding assessment by January 5, 2027.", "oa"),
        ("HackerRank invitation", "You have been invited to take a test within 7 days.", "oa"),
        ("Interview with Acme", "We would like to invite you to an interview. Please share your availability.", "interview"),
        ("Great news", "We are pleased to offer you the internship. Your offer letter is attached.", "offer"),
        ("Weekly newsletter", "Five tips for your job search this winter.", ""),
    ]

    def test_an_email_is_read_by_rules_and_conditional_sentences_do_not_count(self):
        import mailread
        for subject, text, want in self.MAILS:
            self.assertEqual(mailread.classify(subject, text)[0], want, subject + " / " + text)
        today = dt.date(2026, 12, 23)
        self.assertEqual(mailread.due_date("Please complete the test by January 5.", today), "2027-01-05")
        self.assertEqual(mailread.due_date("You have been invited to take a test within 7 days.", today), "2026-12-30")
        self.assertEqual(mailread.due_date("Good luck!", today), "")

    def test_an_email_picks_an_application_only_when_one_clearly_fits(self):
        import mailread
        st = {"apps": [
            {"id": "a", "company": "Acme Robotics, Inc.", "role": "Software Engineering Intern", "status": "applied"},
            {"id": "b", "company": "Acme Robotics, Inc.", "role": "Data Science Intern", "status": "applied"},
            {"id": "c", "company": "Initech", "role": "Software Engineer Intern - Core", "status": "applied", "url": "https://initech.example/job/1970393557"},
            {"id": "d", "company": "Hooli", "role": "Data Intern", "status": "interview", "url": "https://hooli.example/jobs/R0067024"}]}
        rd = lambda subject, text, name="", addr="": mailread.read(st, {"subject": subject, "text": text, "fromName": name, "from": addr, "date": "2026-12-10"}, dt.date(2026, 12, 23))
        r = rd("Your application", "Thank you for applying for the Software Engineer Intern, Summer 2027 role.", "Acme Robotics")
        self.assertEqual((r["pick"], r["date"], r["options"][0]["change"]), ("a", "2026-12-10", False))  # already Applied: nothing to change
        r = rd("Update on your application", "We have decided to move forward with other candidates.", "Acme Robotics")
        self.assertEqual((r["pick"], r["why"], len(r["options"])), ("", "no-role", 2))
        # the same employer, another requisition: never closed on a near miss
        r = rd("Application Update: Software Engineering Intern - Federal, 200052634", "Unfortunately, you haven\u2019t met the requirements for this position.", "Initech Careers")
        self.assertEqual((r["stage"], r["pick"], r["why"], r["role"]), ("rejected", "", "other-role", "Software Engineering Intern - Federal"))
        self.assertEqual(rd("Status", "Your application R0067024: we are pleased to offer you the internship.", "Talent")["pick"], "d")  # by job number
        r = rd("Tech news", "Initech traced the outage to a bug.", "Newsletter", "hi@news.example")
        self.assertEqual((r["stage"], r["pick"]), ("", ""))
        self.assertEqual(rd("Interview", "We would like to invite you to an interview.", "Globex")["why"], "not-tracked")

    def test_a_confirmed_stage_is_queued_and_the_email_is_not_kept(self):
        server.write_state({"rev": 1, "apps": [{"id": "x1", "company": "Acme", "role": "Data Intern", "status": "applied", "history": []}]})
        mail = {"subject": "Update", "from": "jobs@acme.example", "fromName": "Acme", "text": "SECRET-LINE. We have decided not to move forward with your application.", "date": "2026-12-10"}
        for p in ("/api/clip/email", "/api/clip/stage"):
            self.assertEqual(self.j("POST", p, mail, {"Origin": "https://evil.example"})[0], 403)
        code, r, _ = self.j("POST", "/api/clip/email", mail, EXT)
        self.assertEqual((code, r["stage"], r["pick"]), (200, "rejected", "x1"))
        self.assertEqual(clips.pending(), [])  # reading changes nothing
        code, r, _ = self.j("POST", "/api/clip/stage", {"appId": "x1", "stage": "rejected", "date": "2026-12-10"}, EXT)
        self.assertEqual(code, 200)
        self.j("POST", "/api/clip/stage", {"appId": "x1", "stage": "rejected", "date": "2026-12-10"}, EXT)
        self.assertEqual([(c["kind"], c["appId"], c["stage"], c["date"]) for c in clips.pending()], [("stage", "x1", "rejected", "2026-12-10")])
        self.assertEqual(self.j("POST", "/api/clip/stage", {"appId": "nope", "stage": "rejected"}, EXT)[0], 400)
        self.assertEqual(self.j("POST", "/api/clip/stage", {"appId": "x1", "stage": "hired"}, EXT)[0], 400)
        for d, _, fs in os.walk(self.tmp):
            for f in fs:
                self.assertNotIn(b"SECRET-LINE", open(os.path.join(d, f), "rb").read(), f)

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


class ClipQueueOnDisk(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.old, clips.PATH = clips.PATH, os.path.join(self.tmp, "new", "clips.json")

    def tearDown(self):
        clips.PATH = self.old
        shutil.rmtree(self.tmp)

    def test_the_first_clip_creates_the_folder_and_the_file_is_private(self):
        clips._write({"pending": [{"id": "a"}]})
        self.assertEqual(clips.pending(), [{"id": "a"}])
        self.assertEqual(os.stat(clips.PATH).st_mode & 0o077, 0)

    def test_an_unreadable_queue_is_kept_aside(self):
        clips._write({"pending": []})
        with open(clips.PATH, "w") as f:
            f.write('{"pending": [{"id": "lost')
        self.assertEqual(clips.pending(), [])
        clips._write({"pending": [{"id": "b"}]})
        kept = [n for n in os.listdir(os.path.dirname(clips.PATH)) if "unreadable" in n]
        self.assertEqual(len(kept), 1)


class SponsorOfClip(unittest.TestCase):
    def test_citizens_persons_clearance_count_as_no(self):
        for t in ("Applicants must be a U.S. citizen.", "Due to ITAR, candidates must be U.S. persons.",
                  "Must be able to obtain a security clearance.", "This position is not eligible for visa sponsorship."):
            self.assertEqual(clips.sponsor_of(t), "no", t)
        self.assertEqual(clips.sponsor_of("CPT and OPT students are welcome to apply."), "yes")
        self.assertEqual(clips.sponsor_of("You may opt out of emails. Build pipelines in Python."), "unknown")
