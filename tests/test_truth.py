"""Dec 2026 audit: posting text that is site code, the Eightfold reader, and the truth checks on resumes and letters."""
import datetime as dt
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ai  # noqa: E402
import fetcher  # noqa: E402

THEME = '{"themeOptions": {"customTheme": {"varTheme": {"button-primary-background-color": "#2c8cc9", "x": "y"}}}} ' * 60
POSTING = ("About the role: you will build data pipelines in Python and SQL for the analytics team. "
           "Qualifications: currently pursuing a Master's degree in Computer Science; experience with ETL. ") * 4


class PostingJunk(unittest.TestCase):
    def test_site_code_is_not_a_posting(self):
        self.assertIn("site code", fetcher.posting_junk(THEME))
        self.assertEqual(fetcher.posting_junk(POSTING), "")
        nav = ("Skip to Main Content Careers Home Browse Jobs Login Menu Toggle. Join our Talent Network and we will match your "
               "skills and experience to roles as they become available. ") * 3 + "AI/ML Intern in Lisle, Illinois."
        self.assertIn("no job description", fetcher.posting_junk(nav))
        # saved text is often short after cleaning: only site code is refused there
        self.assertEqual(fetcher.posting_junk("You will write SQL.", code_only=True), "")
        self.assertIn("site code", fetcher.posting_junk(THEME[:150], code_only=True))

    def test_listing_text_read_and_analysis_refuse_site_code(self):
        old = fetcher.posting_text
        try:
            fetcher.posting_text = lambda url: THEME
            self.assertFalse(fetcher.analyze_text("https://x.eightfold.ai/careers/job/1")["read"])
        finally:
            fetcher.posting_text = old

    def test_eightfold_reads_the_description_from_its_api(self):
        old_api, old_check = fetcher._api, fetcher.check_public_url
        seen = []
        def fake(url, headers=None):
            seen.append(url)
            return json.dumps({"name": "Data Scientist Intern", "location": "San Jose, CA", "job_description": "<p>You will build models.</p><ul><li>Python</li></ul>"})
        try:
            fetcher._api, fetcher.check_public_url = fake, lambda url: None
            t = fetcher.posting_text("https://paypal.eightfold.ai/careers/job/274922982821")
        finally:
            fetcher._api, fetcher.check_public_url = old_api, old_check
        self.assertIn("api/apply/v2/jobs/274922982821?domain=paypal.com", seen[0])
        self.assertIn("You will build models", t)
        self.assertIn("San Jose, CA", t)

    def test_icims_posting_is_read_from_its_iframe(self):
        outer = ('<html><body><nav>Careers Home Browse Jobs Login</nav><iframe id="icims_content_iframe" '
                 'src="https://careers-acme.icims.com/jobs/110099/ai-intern/job?mobile=false&amp;width=1200"></iframe></body></html>').encode()
        inner = ("<html><body><h1>AI Engineer Intern</h1><p>Responsibilities: you will build Python services. "
                 "Qualifications: pursuing a degree in Computer Science.</p></body></html>" * 3).encode()
        seen = []
        def fake_get(url, headers=None, timeout=15, public_only=False):
            seen.append(url)
            return 200, {}, inner if "icims.com" in url else outer
        old_get, old_check = fetcher.http_get, fetcher.check_public_url
        try:
            fetcher.http_get, fetcher.check_public_url = fake_get, lambda url: None
            t = fetcher.posting_text("https://jobs.acme.com/jobs/110099?icims=1")
        finally:
            fetcher.http_get, fetcher.check_public_url = old_get, old_check
        self.assertIn("you will build Python services", t)
        self.assertTrue(seen[-1].endswith("in_iframe=1") and "&width=1200" in seen[-1])


PROFILE = {
    "preferences": {"availability": "Start in May or June 2027", "graduation": "2028-05"},
    "education": [{"id": "rice", "org": "Rice University", "degree": "Master of Computer Science", "end": "Expected May 2028", "points": []}],
    "experience": [{"id": "dw", "title": "Software Engineering Intern", "org": "Digiwin", "start": "Feb 2025", "end": "Apr 2025", "tech": "C#, .NET, SQL Server, JavaScript",
                    "points": [{"id": "dw.4", "text": "Wrote queries and modified schemas for approval workflows"}]}],
    "projects": [{"id": "lg", "name": "Court judgment classifier", "tech": "Python, PyTorch, TextCNN",
                  "points": [{"id": "lg.3", "text": "Trained a TextCNN on Doc2Vec embeddings"}, {"id": "lg.9", "text": "Measured accuracy", "confirm": True}]}],
}


class TruthChecks(unittest.TestCase):
    def setUp(self):
        self.valid = ai.profile_points(PROFILE)

    def check(self, text, src, standing=""):
        return ai.check_sources([{"text": text, "source": src}], self.valid, standing)[0]

    def test_entry_ids_and_entry_facts_back_a_claim(self):
        self.assertIn("rice", self.valid)                      # citing a whole entry is a real citation
        self.assertNotIn("lg.9", self.valid)                   # an unconfirmed point never is
        it = self.check("Built C#/.NET forms backed by SQL Server queries", "dw.4")
        self.assertEqual(it["issues"], [])
        it = self.check("As a Rice Master of Computer Science student (expected May 2028), I build pipelines", "rice")
        self.assertEqual(it["issues"], [])

    def test_category_words_need_a_tool_of_that_kind(self):
        self.assertEqual(self.check("Trained a deep learning text classifier in PyTorch", "lg.3")["issues"], [])
        self.assertTrue(any("Kubernetes" in x for x in self.check("Deployed it on Kubernetes", "lg.3")["issues"]))

    def test_numbers_still_need_their_source(self):
        it = self.check("Cut tokens from 1,245 to 993 per run", "lg.3")
        self.assertTrue(it["unverified"])
        self.assertTrue(any("993" in x for x in it["issues"]))

    def test_letters_may_state_availability_and_graduation(self):
        it = self.check("I am available to start in May or June 2027.", "", ai.standing_facts(PROFILE))
        self.assertEqual(it["issues"], [])
        it = self.check("I can start in January 2026.", "", ai.standing_facts(PROFILE))   # a year the Profile does not give
        self.assertTrue(it["issues"])

    def test_letters_may_repeat_the_postings_own_numbers(self):
        posting = "This 12-week internship is on the Galaxy team."
        self.assertEqual(ai.check_sources([{"text": "I would contribute to your 12-week research plan.", "source": "rice"}], self.valid, "", posting)[0]["issues"], [])
        self.assertTrue(ai.check_sources([{"text": "I built 12 dashboards.", "source": "rice"}], self.valid, "", posting)[0]["issues"])


class StaleDraft(unittest.TestCase):
    def test_bullets_the_profile_no_longer_backs_are_never_kept(self):
        sent = {}
        old = ai.run
        def fake(task, system, user, schema, target, **kw):
            sent["user"] = user
            return {"sectionOrder": [], "summary": "", "education": [], "experience": [], "projects": [], "leadership": [], "skills": [],
                    "keywordsUsed": [], "keywordsSkipped": [], "changes": [], "questions": []}, {"model": "m", "cost": 0}
        try:
            ai.run = fake
            ai._write_resume(["# TARGET"], PROFILE, "", None, "auto", "- (lg.3) Cut tokens 1,245 to 993 [NOT BACKED by the current Profile: Numbers 993 not in the cited facts]", False, "t", update=True)
        finally:
            ai.run = old
        self.assertIn("never keep those claims", sent["user"])
        self.assertIn("rewrite it from its cited facts as they are now, or drop it", sent["user"])


class WritingStandard(unittest.TestCase):
    """docs/WRITING.md: what the career guides ask for, checked without tokens."""

    def test_parked_facts_never_reach_claude_but_still_back_old_drafts(self):
        p = {"projects": [{"id": "x", "name": "App", "points": [
            {"id": "x.1", "kind": "bullet", "text": "Built an app"},
            {"id": "x.2", "kind": "fact", "text": "Found 17 of 17. HOLD: rerun first"},
            {"id": "x.3", "kind": "fact", "text": "Built 9 pages (Superseded Dec 23, 2026: use x.1.)"}]}]}
        block = ai.profile_block(p)
        self.assertIn("(x.1)", block)
        self.assertNotIn("x.2", block)
        self.assertNotIn("x.3", block)
        self.assertEqual(set(ai.profile_points(p)) & {"x.2", "x.3"}, {"x.2", "x.3"})

    def test_an_engineer_title_alone_earns_half_the_role_points(self):
        base = {"source": "simplify", "category": "Hardware", "posted": "2026-12-20", "skillsFound": ["Python"], "locations": ["Austin, TX"]}
        fit = lambda role, cat="Hardware": fetcher.components(dict(base, role=role, category=cat), {"targets": ["SWE"]}, dt.date(2026, 12, 24))["v"]["fit"]
        self.assertEqual(fit("Engineering Intern - Storage Product Analysis"), 0.5)
        self.assertEqual(fit("Software Engineer Intern"), 1.0)
        self.assertEqual(fit("R&D Engineering Intern", "Software"), 1.0)

    def test_a_role_on_hold_is_left_out_until_its_day(self):
        e = {"id": "c", "org": "Club", "title": "Planner", "points": [
            {"id": "c.1", "kind": "bullet", "text": "Plan events"}, {"id": "c.2", "kind": "fact", "text": "HOLD until January 11, 2027: starts then."}]}
        self.assertTrue(ai.on_hold(e, dt.date(2027, 1, 10)))
        self.assertFalse(ai.on_hold(e, dt.date(2027, 1, 11)))
        with mock.patch.object(ai, "on_hold", side_effect=lambda x: True):
            self.assertNotIn("Planner", ai.profile_block({"leadership": [e]}))
        with mock.patch.object(ai, "on_hold", side_effect=lambda x: False):
            block = ai.profile_block({"leadership": [e]})
        self.assertIn("(c.1)", block)
        self.assertNotIn("c.2", block)

    def test_letter_that_leans_on_i(self):
        mono = {"paragraphs": [{"text": "I am a student. I built a tool. I tested it. I wrote the rules. I use it daily. Thank you for your time."}]}
        mixed = {"paragraphs": [{"text": "I am a student. In class, I built a tool. The rules came next. I tested them. It runs daily. Thank you for your time."}]}
        self.assertTrue(any("start with" in x for x in ai.letter_style_issues(mono)[1]))
        self.assertFalse(any("start with" in x for x in ai.letter_style_issues(mixed)[1]))

    def test_rules_say_what_the_guides_say(self):
        self.assertIn("never an accuracy rate", ai.TAILOR_RULES)
        self.assertIn("200-300 words", ai.COVER_RULES)
        self.assertNotIn("250-380", ai.COVER_RULES + json.dumps(ai.COVER_SCHEMA))


if __name__ == "__main__":
    unittest.main()
