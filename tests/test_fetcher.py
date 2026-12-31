"""Unit tests for fetcher.py: classification, text checks, scoring and the refresh pipeline (network stubbed)."""
import datetime as dt
import json
import os
import shutil
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import fetcher  # noqa: E402


class Classification(unittest.TestCase):
    def test_infer_track(self):
        cases = {
            "Software Engineer Intern": "SWE", "Data Engineer Intern": "DE", "Analytics Engineer Intern": "DE",
            "Business Intelligence Engineer Intern": "BIE", "Data Analyst Intern": "DA", "Data Science Intern": "DS",
            "Machine Learning Engineer Intern": "DS", "Quantitative Research Intern": "Quant", "Product Manager Intern": "Other",
            "Hardware Engineer Intern": "Other", "Financial Analyst Intern": "Other", "Credit Risk Data Analyst": "DA",
            "Mechanical Engineering Intern": "Other", "iOS Developer Intern": "SWE", "Office Assistant": "Other",
        }
        for title, want in cases.items():
            with self.subTest(title=title):
                self.assertEqual(fetcher.infer_track(title), want)
        self.assertEqual(fetcher.infer_track("Research Intern", "Quant"), "Quant")

    def test_is_us(self):
        self.assertTrue(fetcher.is_us(["Austin, TX"]))
        self.assertTrue(fetcher.is_us(["Remote in USA"]))
        self.assertTrue(fetcher.is_us([]))
        self.assertFalse(fetcher.is_us(["Toronto, ON, Canada"]))
        self.assertTrue(fetcher.is_us(["London, UK", "New York, NY"]))

    def test_posting_text_checks(self):
        self.assertTrue(fetcher.CITIZEN.search("Applicants must be a U.S. citizen."))
        self.assertTrue(fetcher.CLEARANCE.search("Must be able to obtain a Secret security clearance."))
        self.assertTrue(fetcher.NO_SPONSOR.search("We are unable to sponsor visas for this role."))
        self.assertTrue(fetcher.NO_SPONSOR.search("Candidates must be authorized to work without visa sponsorship."))
        self.assertFalse(fetcher.NO_SPONSOR.search("We sponsor visas for qualified candidates."))
        self.assertTrue(fetcher.NO_SPONSOR.search("This position is not eligible for visa sponsorship."))
        self.assertTrue(fetcher.NO_SPONSOR.search("We do not sponsor at this time."))
        self.assertFalse(fetcher.NO_SPONSOR.search("We do sponsor H-1B visas."))
        self.assertTrue(fetcher.CITIZEN.search("Due to ITAR, candidates must be U.S. persons."))
        self.assertFalse(fetcher.CITIZEN.search("Experience with export pipelines for U.S. customers."))
        self.assertTrue(fetcher.FRIENDLY.search("Students on F-1 OPT are welcome."))
        self.assertFalse(fetcher.FRIENDLY.search("We value optimism."))

    def test_skill_patterns(self):
        text = "Python, SQL and Tableau; JavaScript; exposure to R is a plus; Spark/PySpark."
        found = {k for k, r in fetcher.SKILL_RE.items() if r.search(text)}
        self.assertTrue({"Python", "SQL", "Tableau", "JavaScript", "R", "Spark"} <= found)
        self.assertNotIn("Java", found)

    def test_norm_company_and_h1b_lookup(self):
        self.assertEqual(fetcher.norm_company("Amazon.com Services LLC"), "AMAZON COM")
        h = fetcher.H1B.__new__(fetcher.H1B)
        h.counts = {"CAPITAL ONE": 900, "CAPITAL ONE BANK": 100, "META PLATFORMS": 5000}
        h.keys = sorted(h.counts)
        self.assertEqual(h.lookup("Capital One, N.A."), 1000)
        self.assertEqual(h.lookup("Meta Platforms, Inc."), 5000)
        self.assertIsNone(h.lookup("Tiny Startup"))

    def test_h1b_lookup_aliases_and_shortened_names(self):
        h = fetcher.H1B.__new__(fetcher.H1B)
        h.counts = {"ADVANCED MICRO DEVICES": 153, "ALASKA AIRLINES": 10, "FIRST CITIZENS BANK AND TRUST": 16, "HYSTER YALE": 1,
                    "BATTELLE MEMORIAL INSTITUTE": 94, "FIRST SOLAR": 7, "GENERAL MOTORS": 300}
        h.keys = sorted(h.counts)
        self.assertEqual(h.lookup("AMD"), 153); self.assertEqual(h.last_how, "alias")
        self.assertEqual(h.lookup("Pacific Northwest National Laboratory"), 94)
        self.assertEqual(h.lookup("Alaska Air Group"), 10); self.assertEqual(h.last_how, "approx")
        self.assertEqual(h.lookup("First Citizens BancShares"), 16)
        self.assertEqual(h.lookup("Hyster-Yale Materials Handling"), 1)
        self.assertIsNone(h.lookup("First Horizon"))            # never shortened to a generic first word
        self.assertIsNone(h.lookup("General Dynamics"))
        self.assertIsNone(h.lookup("Shield AI"))
        h.counts.update({"FEDERAL HOME LOAN BANK OF ATLANTA": 9, "GOLDEN STATE FOODS": 5, "OVERLAND CONTRACTING": 3})
        h.keys = sorted(h.counts)
        self.assertIsNone(h.lookup("Federal Home Loan Bank of Indianapolis"))  # a sibling bank is not this employer
        self.assertIsNone(h.lookup("Golden Analytics"))
        self.assertIsNone(h.lookup("Overland AI"))


class Deadlines(unittest.TestCase):
    TODAY = dt.date(2026, 10, 28)

    def test_deadline_wordings_from_real_postings(self):
        t = dt.date(2026, 12, 23)
        for text, want in [
            ("Applications for this job will be accepted at least until December 26, 2026", "2026-12-26"),
            ("We are accepting applications for this position until 2/19/2027", "2027-02-19"),
            ("Please submit your application by January 31, 2027", "2027-01-31"),
            ("Applications close on 19th February, 2027", "2027-02-19"),
            ("The application window will close on or about 02/01/2027", "2027-02-01"),
            ("This job will be open until January 30, 2027", "2027-01-30"),
            # a firm deadline beats the earliest day it may close
            ("Applications will be accepted at least until December 26, 2026. Application deadline: 2027-01-10", "2027-01-10"),
            ("Program applications open on January 4, 2027", None),
            ("This position is expected to start May 2027 and end August 20, 2027", None),
            ("Applications are reviewed on January 5, 2027", None),
        ]:
            self.assertEqual(fetcher.find_deadline(text, t), want, text)

    def test_find_deadline_formats(self):
        f = lambda t: fetcher.find_deadline(t, self.TODAY)
        self.assertEqual(f("Application deadline: November 15th, 2026."), "2026-11-15")
        self.assertEqual(f("Please apply by 11/20/2026 to be considered."), "2026-11-20")
        self.assertEqual(f("Applications will be accepted until Dec 1."), "2026-12-01")
        self.assertEqual(f("Applications accepted through January 15"), "2027-01-15")  # read in October: next January
        self.assertEqual(f("Application deadline: 2026-11-05."), "2026-11-05")  # Workday end date
        self.assertIsNone(f("We review applications on a rolling basis."))
        self.assertIsNone(f("Deadline: March 3, 2019"))  # outside the sane range

    def test_parse_date(self):
        self.assertEqual(fetcher.parse_date("15 Nov 2026", self.TODAY), dt.date(2026, 11, 15))
        self.assertIsNone(fetcher.parse_date("Nov 31", self.TODAY))


class Scoring(unittest.TestCase):
    TODAY = dt.date(2026, 10, 28)

    def listing(self, **kw):
        l = {"company": "Acme", "role": "Data Analyst Intern", "posted": "2026-10-28", "h1b": 999, "friendly": False,
             "noSponsor": False, "skillsFound": ["Python", "SQL"], "locations": ["Austin, TX"], "degrees": ["Master's"], "source": "simplify"}
        l.update(kw)
        return l

    MINE = {"places": ["TX", "Remote"], "mySkills": ["Python", "SQL"]}  # a new user has none until they pick

    def test_perfect_listing_scores_high(self):
        c = fetcher.score_parts(self.listing(), self.MINE, self.TODAY)
        self.assertEqual(c["track"], "DA")
        self.assertEqual(c["matched"], ["Python", "SQL"])
        self.assertGreaterEqual(c["total"], 90)

    def test_settings_change_scores(self):
        base = fetcher.score(self.listing(), self.MINE, self.TODAY)
        self.assertLess(fetcher.score(self.listing(), {**self.MINE, "targets": ["SWE"]}, self.TODAY), base)
        self.assertLess(fetcher.score(self.listing(), {**self.MINE, "places": ["Seattle"]}, self.TODAY), base)
        self.assertLess(fetcher.score(self.listing(), {**self.MINE, "mySkills": []}, self.TODAY), base)

    def test_a_new_user_starts_with_no_skills_or_places(self):
        self.assertEqual((fetcher.DEFAULT_MY_SKILLS, fetcher.DEFAULT_PLACES), ([], []))

    def test_no_sponsor_penalty_and_recency(self):
        l = self.listing(noSponsor=True)
        c = fetcher.score_parts(l, {}, self.TODAY)
        intern = fetcher.listing_is_internship(l)
        self.assertEqual(c["penalty"], 8 if intern else 20)  # an internship is still workable on CPT
        self.assertEqual(c["v"]["sponsor"], 0.15 if intern else 0)
        x = fetcher.score_parts(self.listing(noSponsor=True, optExcluded=True), {}, self.TODAY)
        self.assertEqual(x["penalty"], 20)
        self.assertEqual(x["v"]["sponsor"], 0)
        self.assertLessEqual(x["total"], fetcher.NO_SPONSOR_CAP)
        self.assertEqual(fetcher.score_parts(self.listing(noSponsor=True, optExcluded=True), {"noSponsorPenalty": 0}, self.TODAY)["penalty"], 0)
        old = fetcher.score_parts(self.listing(posted="2026-10-23"), {"recencyHalfLife": 5}, self.TODAY)["v"]["recency"]
        self.assertAlmostEqual(old, 0.5)
        self.assertAlmostEqual(fetcher.score_parts(self.listing(posted="2026-10-23"), {"recencyHalfLife": 10}, self.TODAY)["v"]["recency"], 0.5 ** 0.5)
        self.assertEqual(fetcher.RECENCY_HALF_LIFE, 7)  # scoring v2 default

    def test_degree_rules(self):
        d = lambda **kw: fetcher.components(self.listing(**kw), {}, self.TODAY)["v"]["degree"]
        self.assertEqual(d(degrees=[]), 1.0)
        self.assertEqual(d(degrees=["Bachelor's"]), 0.7)
        self.assertEqual(d(degrees=["PhD"]), 0.0)
        self.assertEqual(d(degrees=None, degree="BS/MS"), 1.0)

    def test_zero_weights(self):
        self.assertEqual(fetcher.score(self.listing(), {"weights": {k: 0 for k in fetcher.WEIGHT_KEYS}}, self.TODAY), 0)

    def test_upgrade_legacy_listing(self):
        old = {"id": "sx-1", "source": "simplify", "company": "A", "role": "Data Analyst Intern", "location": "Austin, TX; Remote in USA +2 more",
               "v": {"fit": 1}, "penalty": 20, "flags": ["No sponsorship"], "skills": {"matched": ["SQL"], "missing": ["Spark"]}, "degree": "Master"}
        new = fetcher.upgrade_listing(old)
        self.assertEqual(new["skillsFound"], ["SQL", "Spark"])
        self.assertTrue(new["noSponsor"])
        self.assertEqual(new["locations"], ["Austin, TX", "Remote in USA"])
        self.assertNotIn("v", new)
        self.assertIs(fetcher.upgrade_listing(new), new)


def feed_item(i, **kw):
    it = {"id": f"id{i}", "company_name": f"Company {i}", "title": "Data Analyst Intern", "url": f"https://boards.greenhouse.io/c{i}/jobs/{i}",
          "locations": ["Austin, TX"], "terms": ["Summer 2027"], "active": True, "is_visible": True,
          "date_posted": int((dt.datetime.now() - dt.timedelta(days=1)).timestamp()), "degrees": ["Master's"], "sponsorship": "Other", "category": ""}
    it.update(kw)
    return it


class Refresh(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.old_cache = fetcher.CACHE
        fetcher.CACHE = os.path.join(self.tmp, "cache")

    def tearDown(self):
        fetcher.CACHE = self.old_cache
        shutil.rmtree(self.tmp)

    def run_refresh(self, feed, user=None, listings=None, texts=None):
        texts = texts or {}

        def analyze(url):
            return texts.get(url, {"read": True, "citizen": False, "clearance": False, "noSponsor": False, "friendly": False, "skills": ["SQL"], "at": dt.date.today().isoformat()})
        h1b = mock.Mock(counts={"X": 1}, lookup=lambda name: 42)
        with mock.patch.object(fetcher, "load_feed", return_value=feed), mock.patch.object(fetcher, "analyze_text", side_effect=analyze), mock.patch.object(fetcher, "H1B", return_value=h1b):
            return fetcher.refresh(user or {}, listings or {}, log=lambda m: None)

    def test_an_unreadable_page_is_read_again_only_by_a_newer_reader(self):
        feed, url, today = [feed_item(1)], feed_item(1)["url"], dt.date.today().isoformat()
        bad = lambda **k: {url: dict({"read": False, "error": "no text", "at": today}, **k)}
        cache = lambda: next(iter(json.load(open(os.path.join(fetcher.CACHE, "postings.json"), encoding="utf-8")).values()))
        self.run_refresh(feed, texts=bad())
        self.assertEqual(self.run_refresh(feed)["listings"][0]["textRead"], False, "the same reader would fail again")
        with mock.patch.object(fetcher, "READER", fetcher.READER + 1):
            self.assertEqual(self.run_refresh(feed)["listings"][0]["textRead"], True)
        with mock.patch.object(fetcher, "READER", fetcher.READER + 2):  # a newer reader, but the site is busy: what was read stays, and it is tried again
            self.assertEqual(self.run_refresh(feed, texts=bad(again=True))["listings"][0]["textRead"], True)
            self.assertEqual(cache()["reader"], fetcher.READER - 1)
            self.run_refresh(feed)
            self.assertEqual(cache()["reader"], fetcher.READER)
        os.remove(os.path.join(fetcher.CACHE, "postings.json"))
        self.run_refresh(feed, texts=bad(again=True))
        self.assertEqual(cache()["tries"], 1)
        self.assertEqual(self.run_refresh(feed)["listings"][0]["textRead"], True, "a busy site is tried again")

    def test_dates_in_the_title_or_link_beat_the_feeds_term_label(self):
        T = ["Winter 2027", "Summer 2027"]  # the feed tags one job with several terms
        feed = [
            feed_item(1, terms=T, url="https://bank.wd1.myworkdayjobs.com/x/job/Boston/Intern---Full-time-Internship--Jan---June-2027-_R-1"),
            feed_item(2, terms=T, title="Data Science Intern - Winter 2027"),
            feed_item(3, title="Junior Software Development Engineer Intern - Jr. Developer Program"),
            feed_item(4, terms=T, title="Software Engineer Intern - Java Spring Boot"),
            feed_item(5, terms=T, title="Software Engineer Co-op - Summer/Fall 2027 (8-12 Months)"),
            feed_item(6, title="Data Analyst Intern"),
        ]
        year = {"read": True, "citizen": False, "clearance": False, "noSponsor": False, "friendly": False, "skills": [], "at": "x", "yearRound": True}
        res = self.run_refresh(feed, texts={feed[5]["url"]: year})
        ex = res["fetch"]["excluded"]
        self.assertEqual((ex["Dates outside Summer 2027"], ex["Year-round program"]), (2, 2))
        got = {l["sid"]: l for l in res["listings"]}
        self.assertEqual(len(got), 2)
        self.assertEqual({l["term"] for l in got.values()}, {"Summer 2027"})
        self.assertEqual(sorted(str(l["months"]) for l in got.values()), ["None", "[8, 12]"])

    def test_dates_that_are_not_a_term(self):
        same = lambda t, u="https://x.com/a": fetcher.wrong_dates({"title": t, "url": u}, ["Summer 2027"])
        for t in ("Intern, Silver Spring MD 2026 office", "Intern May - Dec 2027", "Marketing Data Intern", "Analyst Intern March 2027", "Spring Intern", "SWE Intern 2027"):
            self.assertFalse(same(t), t)
        self.assertTrue(same("Intern January to June"))
        self.assertFalse(fetcher.wrong_dates({"title": "Intern Jan - June 2027", "url": ""}, ["Spring 2027"]))
        self.assertIsNone(fetcher.months_long({"title": "Intern 2027 60 months", "url": ""}))

    def test_gates_and_merge(self):
        feed = [
            feed_item(1), feed_item(2, terms=["Summer 2026"]), feed_item(3, locations=["Toronto, Canada"]),
            feed_item(4, degrees=["PhD"]), feed_item(5, title="Mechanical Engineer Intern"), feed_item(6, sponsorship="U.S. Citizenship is Required"),
            feed_item(7, date_posted=int((dt.datetime.now() - dt.timedelta(days=30)).timestamp())), feed_item(8, active=False),
            feed_item(9, company_name="Company 1", locations=["Remote in USA"]),  # same company and title as 1: merged
            feed_item(10),
        ]
        closed = "https://boards.greenhouse.io/c10/jobs/10"
        res = self.run_refresh(feed, texts={closed: {"read": False, "closed": True, "why": "HTTP 404", "at": "x"}})
        ex = res["fetch"]["excluded"]
        self.assertEqual(ex["Not Summer 2027"], 1)
        self.assertEqual(ex["Outside the US"], 1)
        self.assertEqual(ex["PhD/MBA only"], 1)
        self.assertEqual(ex["Not a target field"], 1)
        self.assertEqual(ex["Citizenship or clearance required"], 1)
        self.assertEqual(ex["Posting closed"], 1)
        self.assertEqual(len(res["listings"]), 1)
        l = res["listings"][0]
        self.assertEqual(sorted(l["locations"]), ["Austin, TX", "Remote in USA"])
        self.assertEqual(l["h1b"], 42)
        self.assertEqual(l["skillsFound"], ["SQL"])
        self.assertTrue(l["textRead"])
        self.assertNotIn("v", l)

    def test_apply_excludes_tracked_and_dismissed_and_marks_new(self):
        feed = [feed_item(1), feed_item(2), feed_item(3)]
        res = self.run_refresh(feed)
        user = {"apps": [{"company": "Company 1", "role": "Data Analyst Intern", "url": ""}], "dismissed": ["https://boards.greenhouse.io/c2/jobs/2"]}
        out = fetcher.apply(user, {"lrev": 4, "listings": [{"id": "sx-id9"}]}, res)
        self.assertEqual([l["company"] for l in out["listings"]], ["Company 3"])
        self.assertTrue(out["listings"][0]["isNew"])
        self.assertEqual(out["lrev"], 5)
        self.assertEqual(out["fetch"]["excluded"]["Already tracking"], 1)
        self.assertEqual(out["fetch"]["excluded"]["Dismissed"], 1)
        self.assertNotIn("listings", user)  # your data is never changed

    def test_degree_gate_keeps_what_it_hid_for_a_spot_check(self):
        feed = [feed_item(1), feed_item(2, degrees=["Bachelor's"], title="SWE Intern"), feed_item(3, degrees=["PhD"]), feed_item(4, degrees=["Incomplete"])]
        res = self.run_refresh(feed, user={"settings": {"degreeLevels": ["Master's"]}})
        self.assertEqual(sorted(l["company"] for l in res["listings"]), ["Company 1", "Company 4"])  # "Incomplete" = unknown: kept
        self.assertEqual(sorted(x["company"] for x in res["degreeHidden"]), ["Company 2", "Company 3"])
        self.assertEqual(res["fetch"]["excluded"]["Bachelor's only"], 1)
        self.assertEqual(res["fetch"]["excluded"]["PhD/MBA only"], 1)
        out = fetcher.apply({}, {}, res)
        self.assertEqual(len(out["degreeHidden"]), 2)  # carried into listings.json for the page

    def test_saved_applications_closed_and_keep_open(self):
        url = "https://jobs.lever.co/acme/123"
        user = {"apps": [
            {"id": "a1", "company": "Acme", "status": "saved", "url": url},
            {"id": "a2", "company": "Beta", "status": "saved", "url": url + "4", "keepOpen": True},
            {"id": "a3", "company": "Gamma", "status": "applied", "url": url + "5"},
        ]}
        res = self.run_refresh([], user=user, texts={url: {"read": False, "closed": True, "why": "HTTP 404", "at": "x"}})
        self.assertEqual([c["id"] for c in res["closures"]], ["a1"])
        self.assertIn("a1", res["liveChecked"])
        self.assertNotIn("a2", res["liveChecked"])
        # checked today: not checked again
        res2 = self.run_refresh([], user=user, listings={"liveChecked": res["liveChecked"]}, texts={})
        self.assertEqual(res2["closures"], [])

    def test_a_site_that_is_down_is_not_a_closed_job(self):
        user = {"apps": [{"id": "a1", "status": "saved", "company": "Toll", "url": "https://jobs-toll.icims.com/jobs/1"}]}
        dead = {"read": False, "error": "cannot resolve jobs-toll.icims.com", "at": "x"}
        res = self.run_refresh([feed_item(1)], user=user, listings={"linkDown": {"a1": {"since": "2026-12-17"}}}, texts={user["apps"][0]["url"]: dead})
        self.assertEqual((res["closures"], res["liveChecked"]), ([], {}))  # and it is tried again at the next refresh
        self.assertEqual(res["linkDown"], {"a1": {"since": "2026-12-17", "host": "jobs-toll.icims.com"}})
        res = self.run_refresh([feed_item(1)], user=user, listings=res)
        self.assertEqual(res["linkDown"], {})  # back

    def test_deadlines(self):
        today = dt.date.today()
        past, soon = (today - dt.timedelta(days=2)).isoformat(), (today + dt.timedelta(days=9)).isoformat()
        u1, u2 = "https://boards.greenhouse.io/c1/jobs/1", "https://boards.greenhouse.io/c2/jobs/2"
        ok = lambda d: {"read": True, "skills": [], "deadline": d, "at": today.isoformat()}
        res = self.run_refresh([feed_item(1), feed_item(2)], texts={u1: ok(past), u2: ok(soon)})
        self.assertEqual(res["fetch"]["excluded"].get("Deadline passed"), 1)
        self.assertEqual([l["deadline"] for l in res["listings"]], [soon])
        # saved applications: a found deadline is reported; a passed one (found or entered) closes it
        su = "https://jobs.lever.co/acme/9"
        user = {"apps": [{"id": "s1", "company": "Acme", "status": "saved", "url": su},
                         {"id": "s2", "company": "Beta", "status": "saved", "url": su + "8", "deadline": past}]}
        res = self.run_refresh([], user=user, texts={su: ok(soon), su + "8": ok("")})
        self.assertEqual(res["savedDeadlines"], {"s1": soon})
        self.assertEqual([(c["id"], c["why"]) for c in res["closures"]], [("s2", f"deadline {past} passed")])
        out = fetcher.apply(user, {}, res)
        self.assertEqual(out["savedDeadlines"], {"s1": soon})
        self.assertNotIn("deadline", user["apps"][0])  # your data is never written by the refresh

    def test_failed_keeps_listings(self):
        out = fetcher.failed({"lrev": 2, "listings": [{"id": "x"}], "fetch": {"matched": 1}}, RuntimeError("offline"))
        self.assertEqual(out["listings"], [{"id": "x"}])
        self.assertEqual(out["fetch"]["error"], "offline")
        self.assertEqual(out["lrev"], 3)


class StripHtml(unittest.TestCase):
    def test_page_code_is_not_posting_text(self):
        page = ('<html><head><script>window.AwsRumClient = {q: []}; if (a < b) {}</script>'
                '<script type="text/javascript">var x = "<div>";</script><style>p{color:red}</style></head>'
                '<body><noscript><iframe src="gtm"></iframe></noscript><!-- tracking -->'
                '<svg><path d="M0 0"/></svg><h2>Basic qualifications</h2><ul><li>Python, Java or C++</li></ul>'
                '<template><p>hidden</p></template></body></html>')
        self.assertEqual(fetcher.strip_html(page), "Basic qualifications Python, Java or C++")

    def test_text_without_markup_is_unchanged(self):
        self.assertEqual(fetcher.strip_html("Use SQL &amp; Python;  a < b"), "Use SQL & Python; a < b")


if __name__ == "__main__":
    unittest.main()


class AtsReaders(unittest.TestCase):
    """Script-rendered boards are read through their public JSON APIs (answers mocked here)."""

    def setUp(self):
        self._api, self.calls, self._chk = fetcher._api, [], fetcher.check_public_url
        fetcher.check_public_url = lambda u: None  # no DNS in tests
        fetcher._ASHBY.clear()

    def tearDown(self):
        fetcher._api, fetcher.check_public_url = self._api, self._chk

    def mock(self, answers):
        def fake(url, headers=None):
            self.calls.append(url)
            for k, v in answers.items():
                if k in url:
                    return json.dumps(v).encode()
            raise fetcher.PostingClosed("HTTP 404")
        fetcher._api = fake

    def test_ashby_board_api(self):
        self.mock({"posting-api/job-board/persona.ai": {"jobs": [{"id": "2a13", "title": "RL Engineer Intern", "location": "Houston, TX", "descriptionPlain": "Train policies with PyTorch and reinforcement learning. " * 10}]}})
        t = fetcher.posting_text("https://jobs.ashbyhq.com/persona.ai/2a13/application?embed=true")
        self.assertIn("reinforcement learning", t)
        fetcher.posting_text("https://jobs.ashbyhq.com/persona.ai/2a13")
        self.assertEqual(sum("job-board" in c for c in self.calls), 1)  # one call per board and run
        with self.assertRaises(fetcher.PostingClosed):
            fetcher.posting_text("https://jobs.ashbyhq.com/persona.ai/gone")

    def test_oracle_bamboohr_workable_apis(self):
        self.mock({"recruitingCEJobRequisitionDetails": {"items": [{"Title": "Data Intern", "ExternalDescriptionStr": "<p>Build SQL reports</p>", "ExternalQualificationsStr": "<li>Python</li>"}]},
                   "careers/26/detail": {"result": {"jobOpening": {"jobOpeningName": "ML Intern", "description": "<p>Use scikit-learn</p>"}}},
                   "api/v2/accounts/acme/jobs/AB12": {"title": "SWE Intern", "description": "<p>Write Go services</p>", "requirements": "<p>Kubernetes</p>"}})
        t = fetcher.posting_text("https://cva.fa.us1.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3/job/10361")
        self.assertIn("Build SQL reports", t); self.assertIn("Python", t)
        self.assertIn("siteNumber=CX_3", self.calls[-1]); self.assertIn("Id=%2210361%22", self.calls[-1])
        self.assertIn("scikit-learn", fetcher.posting_text("https://acquiredata.bamboohr.com/careers/26/"))
        self.assertIn("Kubernetes", fetcher.posting_text("https://apply.workable.com/acme/j/AB12/"))

    def page(self, body):
        orig = fetcher.http_get
        self.addCleanup(setattr, fetcher, "http_get", orig)
        fetcher.http_get = lambda url, headers=None, timeout=20, public_only=False: (200, {}, body.encode())

    def test_adp_reads_the_posting_api(self):
        self.mock({"job-requisitions/9201_89?cid=ab-1": {"requisitionTitle": "Data Scientist Intern", "requisitionDescription": "&lt;p&gt;Build models in Python and SQL.&lt;/p&gt;" + "<p>Work with our team in Sioux Falls.</p>" * 8}})
        t = fetcher.posting_text("https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=ab-1&jobId=9201_89&requisitionId=9201_89")
        self.assertTrue(t.startswith("Data Scientist Intern. Job description: Build models in Python and SQL."))
        self.assertEqual(fetcher.posting_junk(t), "")

    def test_the_job_a_page_describes_for_search_engines_is_read(self):
        ld = json.dumps({"@type": "JobPosting", "title": "Analytics Intern", "description": "&lt;p&gt;Use dbt and SQL.&lt;/p&gt; " + "Partner with finance on weekly reports. " * 8})
        self.page('<html><script type="application/ld+json">{"@type":"WebPage"}</script><script type="application/ld+json">' + ld + '</script><body><div id="app"></div></body></html>')
        self.assertIn("Use dbt and SQL.", fetcher.posting_text("https://careers.acme.com/us/en/job/R1"))
        self.assertEqual(fetcher.job_ld('<script type="application/ld+json">{broken</script>'), "")

    def test_ukg_page_data_and_a_closed_job(self):
        job = {"Title": "IT Intern", "Description": "<p>Support Azure and SQL Server.</p>" * 10, "OpportunityIsClosed": False}
        url = "https://recruiting.ultipro.com/ACM1/JobBoard/x/OpportunityDetail?opportunityId=y"
        self.page("<html><script>var o = new US.Opportunity.CandidateOpportunityDetail(" + json.dumps(job) + ");</script></html>")
        self.assertIn("IT Intern. Job description: Support Azure", fetcher.posting_text(url))
        self.page("<html><script>new US.Opportunity.CandidateOpportunityDetail(" + json.dumps(dict(job, OpportunityIsClosed=True)) + ")</script></html>")
        with self.assertRaises(fetcher.PostingClosed):
            fetcher.posting_text(url)

    def test_greenhouse_inside_an_employers_page_and_a_wrong_board_name(self):
        self.page('<html><script src="https://boards.greenhouse.io/embed/job_board/js?for=acmebots"></script></html>')
        self.mock({"boards/acmebots/jobs/77": {"title": "Robotics Intern", "content": "&lt;p&gt;Write C++ and Python. Open until the position is filled.&lt;/p&gt;" * 10}})  # an open job
        self.assertIn("Write C++ and Python.", fetcher.posting_text("https://acme.com/jobs?gh_jid=77"))
        self.mock({})
        self.assertNotEqual(fetcher.posting_junk(fetcher.posting_text("https://acme.com/jobs?gh_jid=78")), "", "a 404 for a guessed board does not close the job")

    def test_an_ordinary_word_is_not_somebody_elses_visa_record(self):
        x = fetcher.EmployerIndex()
        x.counts = {"CAPITAL ONE": 1741, "CAPITAL BLUE CROSS": 8, "CLEAR STREET MANAGEMENT": 21, "DELOITTE": 127, "DELOITTE CONSULTING": 3777, "TARGET ENTERPRISE": 166, "TARGET ARM": 1, "PREMIER": 28, "PREMIER BANKCARD": 8}
        x._ready()
        self.assertEqual([x.lookup(c) for c in ("CAPITAL Services", "Capital Group", "CLEAR", "Capital One", "Deloitte", "Target", "Premier Inc.")], [None, None, None, 1741, 3904, 166, 28])

    def test_a_posting_for_undergraduates_alone(self):
        for t in ("You are an undergraduate college student in good academic standing", "Must be an undergraduate currently enrolled in their junior year", "Currently enrolled undergraduate student in a technical discipline",
                  "Currently enrolled in an undergraduate program, or recently graduated from one", "Open to rising Junior and Senior college students"):
            self.assertTrue(fetcher.undergrad_text(t), t)
        for t in ("Undergraduate (Junior/Senior) or Graduate student", "At least one year of undergraduate or graduate coursework", "You are an undergraduate student or pursuing a Master's degree",
                  "Strong understanding of core undergraduate physics", "Work with senior engineers and other students", "For undergraduate and graduate students"):
            self.assertFalse(fetcher.undergrad_text(t), t)
        from datetime import datetime
        rec = lambda degrees, ug: fetcher.record({"id": "1", "title": "Data Intern", "locations": ["Boston, MA"], "degrees": degrees}, datetime(2026, 12, 30), {"read": True, "undergrad": ug}, None)["degrees"]
        self.assertEqual([rec([], True), rec([], False), rec(["Master's"], True)], [["Bachelor's"], [], ["Master's"]])

    def test_work_authorization_wordings_found_on_real_postings(self):
        s = lambda t: tuple(fetcher.sponsorship_signals(t)[k] for k in ("noSponsor", "optExcluded", "friendly"))
        self.assertEqual(s("Acme will not provide support for or sponsor work authorization or visas for this role, including but not limited to F-1 CPT, F-1 OPT, H-1B."), (True, True, False))
        self.assertEqual(s("The Company cannot offer employment to F-1 (student) visa holders who require employer sponsorship."), (True, True, False))
        self.assertEqual(s("Authorized to work in the United States on a permanent basis"), (True, False, False))
        self.assertEqual(s("We cannot sponsor visas, but students on OPT may apply."), (True, False, False))
        self.assertEqual(s("Authorization to work in the U.S. (including CPT and OPT)"), (False, False, True))

    def test_names_that_only_look_like_skills(self):
        has = lambda k, t: bool(fetcher.SKILL_RE[k].search(t))
        self.assertEqual([has("Excel", t) for t in ("Proficiency in Excel", "MS EXCEL", "Microsoft excel skills", "brands where our products excel in harsh conditions", "Excel at teamwork")], [True, True, True, False, False])
        self.assertEqual([has("Swift", t) for t in ("SwiftUI", "Kotlin, Swift, Java", "apps in Swift", "Louis M. Martini Orin Swift Cellars", "a swift reply")], [True, True, True, False, False])

    def test_open_until_filled_is_open(self):
        for t in ("We will accept resumes on a rolling basis until the role is filled.", "This posting comes down once the position has been filled.", "If the job is closed you will hear from us."):
            self.assertFalse(fetcher.says_closed(t), t)
        for t in ("This position has been filled.", "Sorry, this job is no longer available.", "Open until filled. This job has expired.", "Job not found"):
            self.assertTrue(fetcher.says_closed(t), t)

    def test_a_busy_site_is_tried_again_and_a_closed_door_is_not(self):
        def busy(url, headers=None):
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
        fetcher._api = busy
        self.page("<html><div id=app></div></html>")
        r = fetcher.analyze_text("https://x.wd1.myworkdayjobs.com/y/job/z")
        self.assertEqual((r["read"], r["again"]), (False, True))
        r = fetcher.analyze_text("https://careers.acme.com/job/1")
        self.assertEqual((r["read"], r.get("again", False)), (False, False))
        from datetime import datetime
        it = {"id": "1", "title": "Data Intern", "locations": ["Austin, TX"]}
        tries = lambda ana: fetcher.record(it, datetime(2026, 12, 30), ana, None)["textTries"]
        self.assertEqual([tries(None), tries({"read": True}), tries({"read": False, "again": True, "tries": 1}), tries({"read": False, "tries": 1})], [0, 0, 1, 3])

    def test_429_is_retried(self):
        n = {"i": 0}
        def get(url, headers=None, timeout=20, public_only=False):
            n["i"] += 1
            if n["i"] < 3:
                raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
            return 200, {}, b"ok"
        orig, sl = fetcher.http_get, fetcher.time.sleep
        fetcher.http_get, fetcher.time.sleep = get, lambda s: None
        try:
            self.assertEqual(self._api("https://x.wd1.myworkdayjobs.com/wday/cxs/x/y/job/z"), b"ok")
            self.assertEqual(n["i"], 3)
        finally:
            fetcher.http_get, fetcher.time.sleep = orig, sl


class ScoringV3(unittest.TestCase):
    def test_hardware_disciplines_and_undergrad_titles(self):
        import fetcher as f
        self.assertEqual(f.infer_track("Optical Engineer Intern"), "Other")
        self.assertEqual(f.infer_track("Device Engineering Intern"), "Other")
        self.assertEqual(f.infer_track("Reinforcement Learning Engineer Intern"), "DS")
        self.assertEqual(f.infer_track("Software Engineer Intern"), "SWE")
        self.assertEqual(f.degrees_of({"role": "CUNY Sophomore Intern", "degrees": []}), ["Bachelor's"])
        self.assertEqual(f.degrees_of({"role": "Placement Student Intern", "degrees": ["Master's"]}), ["Master's"])
        self.assertEqual(f.components({"source": "simplify", "role": "Software Engineer Intern", "skillsFound": []})["v"]["skills"], f.UNKNOWN_SKILLS)


class CompressedPages(unittest.TestCase):
    """amazon.jobs sends gzip even unasked: the bytes must be decompressed, or the posting reads as site code."""

    def test_gzip_and_deflate_are_decoded(self):
        import gzip
        import zlib
        html = b"<html><body>Job description " * 20
        self.assertEqual(fetcher._decoded({"Content-Encoding": "gzip"}, gzip.compress(html)), html)
        self.assertEqual(fetcher._decoded({}, gzip.compress(html)), html)  # no header, gzip magic bytes
        self.assertEqual(fetcher._decoded({"Content-Encoding": "deflate"}, zlib.compress(html)), html)
        self.assertEqual(fetcher._decoded({}, html), html)
