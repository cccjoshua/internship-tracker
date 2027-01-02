"""Finding someone to write to (reach.py): only what the search itself supports is kept. All names are made up."""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ai
import reach
import server

LI = "https://www.linkedin.com/in/"
HITS = [{"type": "web_search_result", "url": LI + "robin-sample/", "title": "Robin Sample - Acme Robotics"},
        {"type": "web_search_result", "url": LI + "lee-former", "title": "Lee Former - Other Employer"},
        {"type": "web_search_result", "url": "https://www.acmerobotics.example/careers", "title": "Careers at Acme Robotics: meet Kim Page"}]


def person(name, url, title="University Recruiter", email=""):
    return {"name": name, "title": title, "url": url, "email": email}


class PostingInbox(unittest.TestCase):
    def test_an_address_for_questions_is_kept(self):
        self.assertEqual(reach.posting_inbox("Apply now. Any questions? Contact HR: campus_recruiting@acme.example. We look forward to it."), "campus_recruiting@acme.example")

    def test_addresses_for_something_else_are_not(self):
        for t in ["If you need an accommodation due to a disability, contact careers@acme.example.",
                  "Candidates with disabilities may request help at talent@acme.example",
                  "If you doubt the authenticity of a message, write to recruiting@acme.example.",
                  "Notice to staffing agencies: do not write to careers@acme.example",
                  "Questions? legal@acme.example", "Questions? ada@acme.example", "Write to dana.lee@acme.example", "", None]:
            self.assertEqual(reach.posting_inbox(t), "", t)


class Check(unittest.TestCase):
    def go(self, people, inbox=None, on_page=lambda e, u: True):
        return reach.check({"people": people, "inbox": inbox}, HITS, "Acme Robotics, Inc.", on_page)

    def test_a_person_whose_page_came_back_from_the_search(self):
        p, _ = self.go([person("Robin Sample", LI + "robin-sample")])
        self.assertEqual((p[0]["name"], p[0]["link"], p[0]["email"]), ("Robin Sample", LI + "robin-sample/", ""))

    def test_everything_the_results_do_not_support_is_dropped(self):
        for p in [person("Robin Sample", LI + "robin-sample-2"),              # a page the search never returned
                  person("Dana Madeup", LI + "robin-sample"),                 # another name than the page's
                  person("Lee Former", LI + "lee-former"),                    # works elsewhere
                  person("Robin Sample", LI + "robin-sample", "Data Scientist"),  # does not hire
                  person("Robin", LI + "robin-sample"), "text", None]:
            self.assertEqual(self.go([p])[0], [], p)

    def test_an_address_must_be_written_on_the_page(self):
        k = person("Kim Page", "https://www.acmerobotics.example/careers", "Talent Partner", "kim.page@acme.example")
        self.assertEqual(self.go([k])[0][0]["email"], "kim.page@acme.example")
        self.assertEqual(self.go([k], on_page=lambda e, u: False)[0][0]["email"], "", "a guessed address is never kept, the person is")
        self.assertFalse(reach._on_page("a@b.example", LI + "robin-sample"), "LinkedIn is never opened")
        box = {"email": "campus@acme.example", "url": "https://www.acmerobotics.example/careers"}
        self.assertEqual(self.go([], box)[1]["email"], "campus@acme.example")
        for bad in [dict(box, url="https://elsewhere.example"), dict(box, email="privacy@acme.example"), dict(box, email="x")]:
            self.assertIsNone(self.go([], bad)[1])


class Find(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        server.configure(self.tmp)
        self._call, self._key = ai.call_api, ai.api_key
        ai.api_key = lambda: ("sk-test", "test")
        self.sent, self.replies = [], []

        def fake(body, key, timeout=180):
            self.sent.append(body)
            return self.replies.pop(0)
        ai.call_api = fake

    def tearDown(self):
        ai.call_api, ai.api_key = self._call, self._key

    def reply(self, text, stop="end_turn", hits=HITS):
        return {"content": [{"type": "text", "text": "I will search. "}, {"type": "web_search_tool_result", "content": hits}] + [{"type": "text", "text": t} for t in text],
                "stop_reason": stop, "usage": {"input_tokens": 20000, "output_tokens": 200, "server_tool_use": {"web_search_requests": 2}}}

    def test_one_lookup_per_company_with_its_cost(self):
        out = json.dumps({"people": [person("Robin Sample", LI + "robin-sample")], "inbox": {"email": "", "url": ""}})
        self.replies = [self.reply([out[:40], out[40:] + " Done."])]  # citations split the answer into pieces
        rec, row = reach.find("Acme Robotics, Inc.")
        self.assertEqual(rec["people"][0]["name"], "Robin Sample")
        self.assertAlmostEqual(row["cost"], 20000 * 0.10 / 1e6 + 200 * 0.50 / 1e6 + 0.02, places=5)
        self.assertEqual(ai.usage_rows()[-1]["task"], "reach")
        tool = self.sent[0]["tools"][0]
        self.assertEqual(tool["max_uses"], 2)
        self.assertIn("zoominfo.com", tool["blocked_domains"])
        self.assertIsNone(reach.find("ACME Robotics")[1], "the second time it is read from the file")
        self.assertEqual(len(self.sent), 1)
        self.assertEqual(reach.listing()[0]["company"], "Acme Robotics, Inc.")

    def test_nobody_found_is_remembered_and_a_broken_answer_is_not(self):
        self.replies = [self.reply(['{"people":[],"inbox":{"email":"","url":""}}'])]
        self.assertEqual(reach.find("Quiet Co")[0]["people"], [])
        self.assertIsNotNone(reach.fresh("Quiet Co"))
        self.replies = [self.reply(["Sorry."])]
        with self.assertRaises(ai.AIError):
            reach.find("Broken Co")
        self.assertIsNone(reach.fresh("Broken Co"))

    def test_a_paused_search_goes_on(self):
        self.replies = [self.reply([], "pause_turn"), self.reply([json.dumps({"people": [person("Robin Sample", LI + "robin-sample")]})], hits=[])]
        self.assertEqual(len(reach.find("Acme Robotics")[0]["people"]), 1)
        self.assertEqual(self.sent[1]["messages"][1]["role"], "assistant")

    def test_the_budget_stops_it_before_the_call(self):
        ai.set_config({"monthlyBudget": 0.01})
        with self.assertRaises(ai.AIError) as e:
            reach.find("Acme Robotics")
        self.assertEqual((e.exception.code, self.sent), (402, []))

    def test_analysis_starts_it_once_and_never_fails_because_of_it(self):
        rec = lambda s="not_stated", t="": {"text": t, "analysis": {"sponsorship": {"status": s}}}
        self.replies = [self.reply(["nothing"])]
        reach.after_analysis({"company": "Broken Co"}, rec()).join(10)  # the lookup fails; nothing is raised
        self.assertEqual(len(self.sent), 1)
        self.assertIsNone(reach.after_analysis({"company": "Acme"}, rec("citizens_only")))
        self.assertIsNone(reach.after_analysis({"company": "Acme"}, rec(t="Questions? campus.recruiting@acme.example")))
        ai.set_config({"findContact": False})
        self.assertIsNone(reach.after_analysis({"company": "Acme"}, rec()))
        self.assertEqual(len(self.sent), 1)


if __name__ == "__main__":
    unittest.main()
