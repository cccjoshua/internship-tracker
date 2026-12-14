"""Settings › Sponsorship data: finding DOL's newest LCA file, the USCIS yearly file, and dropping superseded quarters."""
import datetime as dt
import gzip
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import fetcher  # noqa: E402


class SponsorDataTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.old = fetcher.CACHE
        fetcher.CACHE = self.tmp

    def tearDown(self):
        fetcher.CACHE = self.old

    def test_finds_newest_lca_file_on_the_page(self):
        html = ('<a href="/sites/dolgov/files/ETA/oflc/pdfs/LCA_Disclosure_Data_FY2026_Q3.xlsx">Q3</a>'
                '<a href="https://www.dol.gov/sites/dolgov/files/ETA/oflc/pdfs/LCA_Disclosure_Data_FY2026_Q4.xlsx">Q4</a>'
                '<a href="/x/LCA_Record_Layout_FY2026_Q4.pdf">layout</a>')
        rel = fetcher.lca_releases(html)
        self.assertEqual(rel[0][:2], (2026, 4))
        self.assertTrue(rel[1][2].startswith("https://www.dol.gov/sites/dolgov/files/"))
        r = fetcher.check_sponsor_data(dt.date(2026, 12, 14), get=lambda u: html.encode(), exists=lambda u: False)
        self.assertEqual(r["lca"]["latest"], "FY2026 Q4")
        self.assertTrue(r["lca"]["newer"])                       # nothing imported yet
        self.assertEqual(r["lca"]["covers"], "Oct 2025 – Sep 2026")
        self.assertFalse(r["h1b"]["newer"])
        self.assertEqual(r["h1b"]["tried"], [2026, 2025, 2024])  # newer than FY2023, newest first

    def test_falls_back_to_dol_addresses_and_finds_a_newer_uscis_year(self):
        seen = []

        def exists(u):
            seen.append(u)
            return u.endswith("FY26Q4/LCA_Disclosure_Data_FY2026_Q4.xlsx") or u.endswith("h1b_datahubexport-2025.csv")
        r = fetcher.check_sponsor_data(dt.date(2026, 12, 14), get=lambda u: b"<html>files load later</html>", exists=exists)
        self.assertEqual(r["lca"]["latest"], "FY2026 Q4")
        self.assertIn("FY26Q4", r["lca"]["url"])
        self.assertEqual((r["h1b"]["latest"], r["h1b"]["newer"]), ("FY2025", True))

    def test_expected_quarter_waits_for_dol_to_publish(self):
        self.assertEqual(fetcher.expected_quarter(dt.date(2026, 12, 14)), (2026, 4))
        self.assertEqual(fetcher.expected_quarter(dt.date(2027, 2, 20)), (2027, 1))
        self.assertEqual(fetcher.expected_quarter(dt.date(2026, 10, 1)), (2026, 3))

    def test_a_later_quarter_replaces_earlier_ones_of_the_same_year(self):
        rows = [["CASE_NUMBER", "CASE_STATUS", "EMPLOYER_NAME", "DECISION_DATE", "VISA_CLASS", "SOC_CODE"]]
        rows += [[f"I-200-{i}", "Certified", f"Employer {i % 40}", "2026-03-15", "H-1B", "15-1252.00"] for i in range(150)]
        csv_bytes = "\n".join(",".join(r) for r in rows).encode()
        fetcher.import_lca(csv_bytes, "LCA_Disclosure_Data_FY2026_Q2.csv")
        rows2 = rows + [[f"I-300-{i}", "Certified", f"Employer {i % 40}", "2026-08-15", "H-1B", "15-1252.00"] for i in range(20)]
        fetcher.import_lca("\n".join(",".join(r) for r in rows2).encode(), "LCA_Disclosure_Data_FY2026_Q4.csv")
        files = sorted(os.listdir(os.path.join(self.tmp, "lca")))
        self.assertEqual(files, ["FY2026_Q4.json.gz"])
        self.assertEqual(fetcher.lca_meta()["filings"], 170)    # each case once
        self.assertEqual(fetcher.lca_have(), [(2026, 4)])
        r = fetcher.check_sponsor_data(dt.date(2026, 12, 14), get=lambda u: b'<a href="LCA_Disclosure_Data_FY2026_Q4.xlsx">', exists=lambda u: False)
        self.assertFalse(r["lca"]["newer"])


if __name__ == "__main__":
    unittest.main()
