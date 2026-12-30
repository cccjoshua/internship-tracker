"""The scoring formula lives in core.js (page) and fetcher.py (terminal). These tests keep them identical."""
import datetime as dt
import json
import os
import random
import shutil
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import fetcher  # noqa: E402

NODE = shutil.which("node")

TITLES = ["Marketing Technology Software Engineer Intern", "Salesforce Software Engineer Intern", "Embedded Software Engineer Intern", "Data Governance Intern", "Data Entry Clerk", "Product Marketing Data Analyst Intern", "Machine Learning Software Engineer Intern", "Application Development Intern",
          "Software Engineer Intern", "Data Engineer Intern", "Business Intelligence Engineer Intern", "Data Analyst Intern",
    "Machine Learning Intern (PhD)", "Quantitative Research Intern", "Product Manager Intern", "Hardware Engineer Intern",
    "Financial Analyst Intern", "Data Science Intern, MS", "Senior Software Engineer", "AI Research Scientist Intern",
    "Analytics Engineer Intern", "Mechanical Engineering Intern", "iOS Developer Intern", "Site Reliability Engineer Intern",
    "Supply Chain Analyst", "Credit Risk Data Analyst", "Firmware Engineer Intern", "Full-Stack Developer Intern",
    "Marketing Analytics Intern", "Trader Intern", "Applied Scientist Intern", "ETL Developer Intern", "UX Designer Intern",
    "BI Developer", "Engineering Intern - Storage Product Analysis", "UI Engineer Intern", "Computer Vision Engineer Intern", "Test Engineer Intern", "Platform Engineer Intern", "Office Assistant",
]


def run_node(script, payload):
    p = subprocess.run([NODE, "-e", script], input=json.dumps(payload), capture_output=True, text=True, cwd=ROOT, check=True)
    return json.loads(p.stdout)


def random_listing(r, today):
    posted = today - dt.timedelta(days=r.randint(-2, 40))
    l = {
        "id": f"x{r.randint(0, 10**9)}", "company": "Acme", "role": r.choice(TITLES),
        "category": r.choice(["", "", "Quant", "Software", "Hardware", "AI/ML/Data"]),
        "posted": posted.isoformat() if r.random() > 0.05 else "",
        "h1b": r.choice([None, 0, 1, 7, 150, 2400, 90000]),
        "lca": r.choice([None, None, 0, 3, 40, 5000]),
        "friendly": r.random() < 0.2, "noSponsor": r.random() < 0.15, "source": "simplify", "textRead": r.random() < 0.8,
        "skillsFound": r.sample(["Python", "SQL", "pandas", "NumPy", "scikit-learn", "PyTorch", "Machine learning", "Tableau", "ETL", "Git", "Java", "C#", "C/C++", "Spark", "Airflow", "AWS", "Excel", "Statistics"], r.randint(0, 8)),
        "locations": r.sample(["Austin, TX", "Remote in USA", "Seattle, WA", "Houston, Texas", "New York, NY"], r.randint(0, 3)) if r.random() < 0.75
        else r.sample(["London, UK", "Markham, ON", "Hsinchu, Taiwan", "Tokyo, Japan", "Toronto, ON, Canada", "Bengaluru, India"], r.randint(1, 2)),
    }
    if r.random() < 0.5:
        l["degrees"] = r.sample(["Bachelor's", "Master's", "PhD", "MBA"], r.randint(0, 2))
    else:
        l["degree"] = r.choice(["BS/MS", "MS", "PhD", "", "Any", "MBA"])
    if r.random() < 0.3:  # a manually added listing: sponsorship as a field, track inferred
        for k in ("friendly", "noSponsor", "skillsFound", "source", "category"):
            l.pop(k, None)
        l["sponsor"] = r.choice(["yes", "no", "unknown"])
        l["location"] = r.choice(["Dallas, TX", "Remote (US)", "Boston, MA", "London, UK", "Taipei, Taiwan"])
        l.pop("locations")
    elif r.random() < 0.5:
        l["track"] = r.choice(["SWE", "DS", "Quant", "Other"])
    return l


def random_settings(r):
    s = {}
    if r.random() < 0.7:
        s["weights"] = {k: r.choice([0, 5, 10, 15, 25, 30, 40]) for k in fetcher.WEIGHT_KEYS}
    if r.random() < 0.5:
        s["targets"] = r.sample(["SWE", "DE", "DA", "DS", "BIE"], r.randint(0, 5))
    if r.random() < 0.5:
        s["places"] = r.sample(["TX", "Remote", "Seattle", " ", "new york"], r.randint(0, 3))
    if r.random() < 0.5:
        s["mySkills"] = r.sample(["Python", "SQL", "pandas", "NumPy", "scikit-learn", "PyTorch", "Machine learning", "Tableau", "ETL", "Git", "Java", "C#", "C/C++"], r.randint(0, 10))
    if r.random() < 0.4:
        s["noSponsorPenalty"] = r.choice([0, 10, 20, 35])
    if r.random() < 0.4:
        s["recencyHalfLife"] = r.choice([1, 3, 5, 7.5, 14])
    if r.random() < 0.4:
        s["workCountries"] = r.choice(["Taiwan", "taiwan, Japan", ["Canada"], "", "United Kingdom; India"])
    return s


@unittest.skipUnless(NODE, "node is not installed")
class Parity(unittest.TestCase):
    def test_defaults_and_skill_catalog_match(self):
        out = run_node("const c=require('./web/core.js');process.stdout.write(JSON.stringify({d:c.DEFAULTS,s:c.SKILL_NAMES,w:c.WEIGHT_KEYS}))", {})
        d = out["d"]
        self.assertEqual(d["weights"], fetcher.DEFAULT_WEIGHTS)
        self.assertEqual(d["targets"], fetcher.DEFAULT_TARGETS)
        self.assertEqual(d["places"], fetcher.DEFAULT_PLACES)
        self.assertEqual(d["mySkills"], fetcher.DEFAULT_MY_SKILLS)
        self.assertEqual(d["noSponsorPenalty"], fetcher.NO_SPONSOR_PENALTY)
        self.assertEqual(d["recencyHalfLife"], fetcher.RECENCY_HALF_LIFE)
        self.assertEqual(out["s"], list(fetcher.SKILLS))
        self.assertEqual(out["w"], fetcher.WEIGHT_KEYS)
        self.assertTrue(set(d["mySkills"]) <= set(fetcher.SKILLS))

    def test_track_inference_matches(self):
        cats = ["", "Quant"]
        cases = [[t, c] for t in TITLES for c in cats]
        js = run_node("const c=require('./web/core.js');let d='';process.stdin.on('data',x=>d+=x).on('end',()=>process.stdout.write(JSON.stringify(JSON.parse(d).map(([t,k])=>c.inferTrack(t,k)))))", cases)
        self.assertEqual(js, [fetcher.infer_track(t, c) for t, c in cases])

    def test_scores_match_for_random_listings(self):
        r = random.Random(42)
        today = dt.date(2026, 10, 28)
        cases = [{"l": random_listing(r, today), "s": random_settings(r)} for _ in range(600)]
        js = run_node("const c=require('./web/core.js');let d='';process.stdin.on('data',x=>d+=x).on('end',()=>process.stdout.write(JSON.stringify(JSON.parse(d).map(x=>{const o=c.score(x.l,x.s,'2026-10-28');return{t:o.total,p:o.parts.map(p=>p.pts),v:o.parts.map(p=>p.v),m:o.matched,x:o.missing,k:o.track,pen:o.pen,a:o.abroad,w:o.permit}}))))", cases)
        for case, j in zip(cases, js):
            py = fetcher.score_parts(case["l"], case["s"], today)
            with self.subTest(case=case):
                self.assertEqual(py["total"], j["t"])
                self.assertEqual(py["track"], j["k"])
                self.assertEqual(py["matched"], j["m"])
                self.assertEqual(py["missing"], j["x"])
                self.assertAlmostEqual(py["penalty"], j["pen"])
                self.assertEqual(py["abroad"], j["a"])
                self.assertEqual(py["permit"], j["w"])
                for a, b in zip([p["pts"] for p in py["parts"]], j["p"]):
                    self.assertAlmostEqual(a, b, places=9)

    def test_country_of_matches(self):
        places = ["London, UK", "Darlington, UK", "Markham, ON", "Winnipeg, MB, Canada", "Dublin, OH", "Dublin, Ireland", "Remote in USA", "Remote",
                  "Remote - UK", "Taipei, Taiwan", "Hsinchu", "Mexico, NY", "New Mexico", "Guadalajara, Mexico", "Paris, TX", "Paris, France",
                  "Cambridge, MA", "Cambridge, UK", "Rome, GA", "Bengaluru, India", "Zürich, Switzerland", "São Paulo, Brazil", "US", "Austin, TX",
                  "Tokyo, Japan", "Seoul", "Singapore", "Sydney, NSW", "Somewhere", ""]
        js = run_node("const c=require('./web/core.js');let d='';process.stdin.on('data',x=>d+=x).on('end',()=>process.stdout.write(JSON.stringify(JSON.parse(d).map(p=>c.countryOf(p)))))", places)
        self.assertEqual(js, [fetcher.country_of(p) for p in places])

    @unittest.skipUnless(NODE, "node not installed")
    def test_a_preferred_place_is_a_whole_word_on_both_sides(self):
        yes = [("CA", "San Jose, CA"), ("ca", "Los Angeles, CA 90001"), ("CA", "California"), ("TX", "Austin TX"), ("TX", "TX - Dallas"), ("TX", "Houston, Texas"), ("NY", "New York City"),
               ("Remote", "Remote in USA"), ("Seattle", "Seattle, WA"), ("San Francisco", "San Francisco, CA"), ("IN", "Fishers, IN"), ("SF", "South SF")]
        no = [("CA", "Chicago, IL"), ("NY", "Sunnyvale, CA"), ("CO", "San Francisco, CA"), ("IN", "Remote in USA"), ("IN", "Austin, TX"), ("OR", "New York, NY or Remote"), ("DE", "Denver, CO"),
              ("ME", "Rome, Italy"), ("LA", "Atlanta, GA"), ("York", "Yorktown, VA"), ("", "Austin, TX"), ("TX", "")]
        js = run_node("const C=require('./web/core.js');const d=JSON.parse(require('fs').readFileSync(0));console.log(JSON.stringify(d.map(([p,x])=>C.placeHit(p,x))))", yes + no)
        self.assertEqual(js, [fetcher.place_hit(*x) for x in yes + no])
        for x, got in zip(yes + no, js):
            self.assertEqual(got, x in yes, x)

    @unittest.skipUnless(NODE, "node not installed")
    def test_job_number_from_an_address_is_the_same_on_both_sides(self):
        import clips
        u = "0a1b2c3d-1111-2222-3333-444455556666"
        same = [["https://amat.wd1.myworkdayjobs.com/External/job/Santa-ClaraCA/AI-Intern_R2635961", "https://amat.wd1.myworkdayjobs.com/en-US/External/job/Santa-Clara%2CCA/AI-Intern_R2635961/apply/applyManually"],
                ["https://gh.wd1.myworkdayjobs.com/gh/job/Palo-Alto/Web-Intern_R-101704-1", "https://gh.wd1.myworkdayjobs.com/gh/job/Palo-Alto/Web-Intern_R-101704"],
                ["https://roche.wd3.myworkdayjobs.com/x/job/SF/Team_202612-132649-1", "https://roche.wd3.myworkdayjobs.com/en-US/x/job/SF/Team_202612-132649/apply"],
                [f"https://jobs.lever.co/zoox/{u}/apply", f"https://jobs.lever.co/zoox/{u}?lever-source=x"], [f"https://jobs.ashbyhq.com/acme/{u}/application", f"https://jobs.ashbyhq.com/acme/{u}"],
                ["https://www.pinterestcareers.com/jobs/?gh_jid=8138097", "https://boards.greenhouse.io/embed/job_app?token=8138097", "https://job-boards.greenhouse.io/pinterest/jobs/8138097"],
                ["https://www.linkedin.com/jobs/view/data-intern-at-x-4123456789/", "https://www.linkedin.com/jobs/search/?currentJobId=4123456789"],
                ["https://acme.eightfold.ai/careers/job/446721969461", "https://acme.eightfold.ai/careers?pid=446721969461&domain=acme.com"],
                ["https://jobs.sephora.com/USA/job/San-Francisco-Intern,-AI-&-Automation-CA_519957/1371172855/?ats=successfactors", "https://jobs.sephora.com/job/x/1371172855"]]
        none = ["", "not a link", "https://acme.com/careers", "https://jobs.lever.co/zoox", "https://acme.wd1.myworkdayjobs.com/careers", "https://simplify.jobs/tracker?id=3e0cefca", "https://jobs.paccar.com/job/Denton-Intern-TX-76205-7864/"]
        differ = [("https://gh.wd1.myworkdayjobs.com/gh/job/P/A_R-101704-1", "https://gh.wd1.myworkdayjobs.com/gh/job/P/B_R-101707-2"),
                  ("https://roche.wd3.myworkdayjobs.com/x/job/SF/A_202612-131522", "https://roche.wd3.myworkdayjobs.com/x/job/SF/B_202612-132649-1"),
                  ("https://jobs.paccar.com/job/A-TX-76205-7864/1453564433/", "https://jobs.paccar.com/job/B-TX-76205-7864/1458178433/")]
        flat = [x for g in same for x in g] + none + [x for p in differ for x in p]
        js = run_node("const C=require('./web/core.js');const d=JSON.parse(require('fs').readFileSync(0));console.log(JSON.stringify(d.map(C.jobRef)))", flat)
        self.assertEqual(js, [clips.job_ref(x) for x in flat])
        for g in same:
            self.assertEqual(len({clips.job_ref(x) for x in g}), 1, g)
            self.assertTrue(clips.job_ref(g[0]), g)
        self.assertEqual([clips.job_ref(x) for x in none], [""] * len(none))
        for a, b in differ:
            self.assertIs(clips.same_job(a, b), False)
        self.assertIsNone(clips.same_job(same[0][0], same[3][0]))

if __name__ == "__main__":
    unittest.main()
