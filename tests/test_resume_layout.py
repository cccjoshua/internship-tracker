"""Resume layout rules: organization/location and title/dates lines, bullets for details and skills, bold keywords."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import resume_export as rx  # noqa: E402

MODEL = {"header": {"name": "Sam Lee", "contact": "Austin, TX | sam@example.com"}, "bold": ["SQL", "Python", "Tableau"],
         "sections": [
             {"kind": "entries", "key": "education", "title": "Education", "entries": [
                 {"title": "State University", "loc": "Austin, TX", "date": "Expected May 2028", "subtitle": "MS in Computer Science",
                  "lines": ["GPA: 3.80/4.00", "Relevant Coursework: Databases"]}]},
             {"kind": "skills", "title": "Technical Skills", "lines": [{"label": "Languages", "value": "Python, SQL"}]},
             {"kind": "entries", "key": "experience", "title": "Professional Experience", "entries": [
                 {"title": "Example Co.", "loc": "Dallas, TX", "date": "Jun 2025 – Aug 2025", "subtitle": "Data Intern",
                  "bullets": [{"text": "Built Python and SQL jobs feeding Tableau dashboards for 3 teams"}]}]},
             {"kind": "entries", "key": "projects", "title": "Projects", "entries": [
                 {"title": "Tracker", "date": "Oct 2026 – Present", "subtitle": "Personal project", "bullets": [{"text": "Wrote a scraper"}]}]}]}


class LayoutTest(unittest.TestCase):
    def test_entry_lines(self):
        b = rx.blocks(MODEL)
        self.assertIn(("entry", "State University", "Austin, TX"), b)
        self.assertIn(("sub", "MS in Computer Science", "Expected May 2028"), b)
        self.assertIn(("entry", "Tracker", "Oct 2026 – Present"), b)  # no location: the date sits on the first line
        self.assertIn(("bullet", "GPA: 3.80/4.00"), b)                # education details are bullets
        self.assertTrue(any(x[0] == "skill" for x in b))

    def test_bold_at_most_two_terms_by_priority(self):
        segs = rx.bold_segments("Built Python and SQL jobs feeding Tableau dashboards", ["Tableau", "SQL", "Python"])
        self.assertEqual([t for t, bo in segs if bo], ["SQL", "Tableau"])
        self.assertEqual(rx.bold_segments("Used C++ daily", ["C++"])[1], ("C++", True))
        self.assertEqual(rx.bold_segments("ascii only", []), [("ascii only", False)])

    def test_bold_can_be_turned_off_and_exports_stay_one_page(self):
        off = dict(MODEL, boldKeywords=False, boldMetrics=False)  # each switch turns its own bold off
        bullet = [x for x in rx.blocks(off) if x[0] == "bullet" and x[1].startswith("Built")][0]
        self.assertFalse(any(bo for _, bo in bullet[2]))
        size, tight, pages, fill = rx.fit(MODEL)
        self.assertEqual(pages, 1)
        self.assertTrue(rx.to_docx(MODEL).startswith(b"PK"))
        self.assertTrue(rx.to_pdf(MODEL).startswith(b"%PDF"))


if __name__ == "__main__":
    unittest.main()


class AtsCheckTest(unittest.TestCase):
    """The ATS check reads the exported PDF the way a parser does."""
    def test_pdf_text_has_every_word_with_spaces_between_left_and_right_text(self):
        t = rx.pdf_text(rx.to_pdf(MODEL))
        self.assertIn("State University Austin, TX", t)      # not "UniversityAustin"
        self.assertIn("MS in Computer Science Expected May 2028", t)
        self.assertLess(t.index("EDUCATION"), t.index("TECHNICAL SKILLS"))
        self.assertLess(t.index("TECHNICAL SKILLS"), t.index("PROFESSIONAL EXPERIENCE"))

    def test_checks_pass_on_a_clean_resume_and_flag_real_problems(self):
        m = json.loads(json.dumps(MODEL))
        m["header"]["contact"] = "Austin, TX | (512) 555-0100 | sam@example.com"
        checks = {c["k"]: c for c in rx.render(m)["ats"]}
        for k in ("text", "layout", "heads", "contact", "dates", "symbols", "size", "pages"):
            self.assertTrue(checks[k]["ok"], (k, checks[k]["t"]))
        m["sections"][1]["title"] = "My Toolbox ★"
        m["sections"][2]["entries"][0]["date"] = "06/2025 – 08/2025"
        m["header"]["contact"] = "Austin, TX"
        c2 = {c["k"]: c for c in rx.ats_check(m)}
        self.assertFalse(c2["heads"]["ok"])
        self.assertFalse(c2["dates"]["ok"])
        self.assertFalse(c2["contact"]["ok"])
        self.assertFalse(c2["symbols"]["ok"])

    def test_letters_are_not_ats_checked(self):
        self.assertEqual(rx.ats_check({"kind": "letter", "header": {}}), [])


class PreviewAndSubmittedTest(unittest.TestCase):
    def test_render_marks_each_bullet(self):
        m = {"header": {"name": "A"}, "sections": [{"kind": "entries", "key": "experience", "title": "E", "entries": [
            {"title": "X", "bullets": [{"id": "b1", "text": "Built " * 40}, {"id": "b2", "text": "Wrote code"}, {"id": "b3", "text": "Hidden", "hidden": True}]}]}]}
        marks = rx.render(m)["marks"][0]
        bul = [x for x in marks if x[2].startswith("bul:")]
        self.assertEqual([x[2] for x in bul], ["bul:b1", "bul:b2"])
        self.assertGreater(bul[0][1] - bul[0][0], bul[1][1] - bul[1][0])  # the long bullet wraps

    def test_render_links_every_block_to_its_editor_field(self):
        m = {"header": {"name": "A", "contact": "x | y"}, "sections": [
            {"kind": "entries", "key": "education", "title": "Education", "entries": [
                {"title": "Rice", "loc": "Houston, TX", "date": "Expected May 2028", "subtitle": "MCS", "lines": ["Coursework: A"]}]},
            {"kind": "skills", "title": "Skills", "lines": [{"label": "L", "value": "Python"}, {"label": "H", "value": "x", "hidden": True}]}]}
        marks = rx.render(m)["marks"][0]
        self.assertEqual([x[2] for x in marks], ["rs:header.name", "rs:header.contact", "rs:sections.0.title",
                                                 "rs:sections.0.entries.0.title", "rs:sections.0.entries.0.loc",
                                                 "rs:sections.0.entries.0.subtitle", "rs:sections.0.entries.0.date",
                                                 "rs:sections.0.entries.0.lines", "rs:sections.1.title", "rs:sections.1.lines.0.value"])
        title, loc = marks[3], marks[4]
        self.assertAlmostEqual(title[3] + title[4], loc[3], places=0)  # side by side: the title box ends where the place begins
        self.assertTrue(all(x[1] > x[0] for x in marks))
        letter = {"kind": "letter", "header": {"name": "A", "contact": "x"}, "paragraphs": ["Hello."]}
        self.assertEqual(rx.render(letter)["marks"], [[]])  # a cover letter's page links nowhere

    def test_submitted_version_is_frozen_and_never_trimmed(self):
        import tempfile
        import ai
        with tempfile.TemporaryDirectory() as d:
            ai.configure(d)
            meta = {"key": "https://example.com/job/1", "company": "Example", "role": "Intern"}
            ai.save_resume(meta, {"sections": [], "header": {"name": "v1"}}, "first", "you")
            ids = ai.mark_submitted(meta)
            self.assertIn("resume", ids)
            for i in range(30):
                ai.save_resume(meta, {"sections": [], "header": {"name": f"v{i + 2}"}}, f"edit {i}", "you")
            doc = ai.load_resume(meta["key"])
            self.assertEqual(len(doc["versions"]), 25)
            sub = [v for v in doc["versions"] if v.get("submitted")]
            self.assertEqual(len(sub), 1)
            self.assertEqual(sub[0]["resume"]["header"]["name"], "v1")
            self.assertTrue(doc["state"]["editedSinceSubmit"])
            self.assertEqual(ai.mark_submitted({"key": "https://example.com/none", "company": "", "role": ""}), {})


class GpaSettingTest(unittest.TestCase):
    """Profile › Resume rules › GPA on resumes: Hide keeps GPA and class rank out of Claude's input and its output."""

    def test_hide_gpa(self):
        import ai
        prof = {"basics": {"name": "A"}, "education": [{"id": "u", "org": "Example University", "gpa": "3.74/4.00 (Rank 12/227)",
                                                         "points": [{"id": "u.1", "kind": "fact", "text": "Last-two-year GPA 3.69/4.00."}]}]}
        self.assertIn("GPA: 3.74", ai.profile_block(prof))
        prof["resumeGpa"] = "hide"
        block = ai.profile_block(prof)
        self.assertNotIn("3.74", block)
        self.assertNotIn("3.69", block)
        out = ai.strip_gpa({"education": [{"lines": ["GPA: 3.74/4.00 (Rank 12/227)", "Relevant Coursework: Data Mining"], "bullets": []}]})
        self.assertEqual(out["education"][0]["lines"], ["Relevant Coursework: Data Mining"])


class KeyNumbers(unittest.TestCase):
    """Each bullet's key number is bolded the same way in the export (Python) and the preview (core.js)."""
    CASES = ["Developed 10+ Python-based ETL pipelines to extract data", "Tuning raised accuracy from 78% to 80%",
             "Led a four-person team classifying 2,000+ Taiwanese court judgments into four ranges",
             "Built an MCP tool using a Bloom filter (8,192 bits, 6 hashes) to skip commands",
             "Developed three BPM workflow forms for external B2B clients in a 7-person team using C#",
             "Developed 3 BPM workflow forms for external B2B clients in a 7-person team using C#",
             "Wrote 5 tasks for the course's 220-task agent benchmark, each with 10 use cases", "Top 6 out of 30+ teams",
             "Built a platform in 2026 that refreshes 17,000+ listings every 2 hours", "Reduced report time by 40%",
             "Saved $12,000 in annual costs", "Trained a PyTorch TextCNN on Doc2Vec embeddings",
             "Redesigned tools so the agent finishes in 1–2 tool calls (813 output tokens)", "Sep 2023 – Jun 2024 capstone"]
    WANT = ["10+ Python-based ETL pipelines", "from 78% to 80%", "2,000+ Taiwanese court judgments", None, "7-person team", "3 BPM workflow forms", "220-task agent benchmark",
            "30+ teams", "17,000+ listings", "40%", "$12,000", None, "1–2 tool calls", None]

    def test_python(self):
        import resume_export as R
        got = [(c[s[0]:s[1]] if s else None) for c, s in ((c, R.metric_span(c)) for c in self.CASES)]
        self.assertEqual(got, self.WANT)
        seg = R.bold_segments("Developed 10+ Python-based ETL pipelines in SQL Server", ["SQL Server"], metric=True)
        self.assertEqual([t for t, b in seg if b], ["10+ Python-based ETL pipelines", "SQL Server"])
        self.assertEqual(R.bold_segments("Developed 10+ pipelines", [], metric=False), [("Developed 10+ pipelines", False)])

    def test_same_in_core_js(self):
        import shutil, subprocess
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        js = "const C=require('./web/core.js');const cs=JSON.parse(require('fs').readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(cs.map((c)=>{const s=C.metricSpan(c);return s?c.slice(s[0],s[1]):null;})))"
        out = subprocess.run([node, "-e", js], input=json.dumps(self.CASES), capture_output=True, text=True, cwd=root, check=True).stdout
        self.assertEqual(json.loads(out), self.WANT)
