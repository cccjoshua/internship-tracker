"""Work-authorization wording: the free rules that rank a listing before Claude ever reads it."""
import json
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import fetcher  # noqa: E402


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def label(text):
    if fetcher.CITIZEN.search(text) or fetcher.CLEARANCE.search(text):
        return "citizen"
    s = fetcher.sponsorship_signals(text)
    return "no" if s["noSponsor"] else "ok" if s["friendly"] else "none"


class Wording(unittest.TestCase):
    def test_every_labelled_sentence(self):
        for want, text in json.loads(read("tests", "fixtures", "sponsorship.json"))["cases"]:
            with self.subTest(text=text):
                self.assertEqual(label(text), want)

    def test_page_and_extension_use_the_same_no_sponsor_pattern(self):
        js = "/" + fetcher.NO_SPONSOR.pattern.replace("/", "\\/") + "/i"
        self.assertIn("NOW_FUTURE = " + js, read("web", "core.js"))
        self.assertIn("NOSP = " + js, read("extension", "extract.js"))


class Season(unittest.TestCase):
    def test_default_term_and_feed_follow_the_calendar(self):
        d = fetcher.dt.date
        self.assertEqual([fetcher.season_year(x) for x in (d(2026, 7, 31), d(2026, 8, 1), d(2027, 3, 1), d(2027, 9, 1))], [2026, 2027, 2027, 2028])
        self.assertTrue(re.search(r"Summer2028-Internships", fetcher.feeds_for(2028)[0]))


class Citizens(unittest.TestCase):
    def test_a_citizen_keeps_citizenship_only_roles(self):
        self.assertTrue(fetcher.filters_of({"usCitizen": True})["citizen"])
        self.assertFalse(fetcher.filters_of({})["citizen"])


if __name__ == "__main__":
    unittest.main()
