"""What leaves the computer: no contact details in any prompt, and nothing about the candidate in the posting analysis."""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ai  # noqa: E402

SECRETS = ["Test Person", "test.person@example.com", "(713) 555-0100", "old.address@example.edu", "713-555-0199", "linkedin.com/in/test-person", "12 Main St"]
LETTER = ("Test Person\n12 Main St, Apt 4, Houston\n(713) 555-0100 | test.person@example.com | https://www.linkedin.com/in/test-person\n"
          "old.address@example.edu | 713-555-0199\n\nDear Team,\nIn 2024 I wrote 1,200 tests for a parser.\nSincerely,\nTest Person")
PROFILE = {"basics": {"name": "Test Person", "email": "test.person@example.com", "phone": "(713) 555-0100", "linkedin": "linkedin.com/in/test-person"},
           "preferences": {"degreePursuing": "PhD", "usCitizen": True},
           "experience": [{"id": "a", "title": "Developer", "org": "Contoso", "points": [{"id": "a.1", "text": "Built 3 tools in Python", "kind": "bullet"}]}],
           "coverLetter": {"samples": [LETTER]}}


class Prompts(unittest.TestCase):
    def setUp(self):
        self.old, self.sent = ai.run, []
        self.dir = tempfile.TemporaryDirectory()
        ai.configure(self.dir.name)

        def spy(task, system, user, schema, target, **k):
            self.sent.append((task, "\n".join(system) + "\n" + user))
            return ai._stub_answer(task, system, user), {"model": "stub", "cost": 0}
        ai.run = spy
        self.meta = {"key": "k", "company": "Contoso", "role": "Intern", "url": ""}
        ai.ensure_text(self.meta, "You will build tools in Python. Qualifications: SQL and testing. " * 8)

    def tearDown(self):
        ai.run = self.old
        self.dir.cleanup()

    def test_no_contact_details_in_letters_or_answers(self):
        page = "Test Person | test.person@example.com | (713) 555-0100\nBuilt 3 tools"
        ai.cover(self.meta, PROFILE, "SWE", resume_text=page)
        ai.why_answer(self.meta, PROFILE, "SWE", resume_text=page)
        self.assertGreaterEqual(len(self.sent), 3)
        for task, text in self.sent:
            for s in SECRETS:
                with self.subTest(task=task, secret=s):
                    self.assertNotIn(s, text)

    def test_the_style_sample_keeps_its_sentences(self):
        self.assertIn("In 2024 I wrote 1,200 tests for a parser.", ai.redact_letter(LETTER, PROFILE))

    def test_the_analysis_is_the_same_for_every_candidate(self):
        ai.analyze(self.meta)
        text = self.sent[-1][1]
        for s in ("MS student", "Master's rate", "F-1 international", "Test Person"):
            self.assertNotIn(s, text)


if __name__ == "__main__":
    unittest.main()
