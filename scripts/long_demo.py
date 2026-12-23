"""Demo data with the long names, tags and notices real postings have, for scripts/overflow.js. Everything is invented."""
import json
import sys

d = sys.argv[1]
load = lambda p: json.load(open(f"{d}/{p}", encoding="utf-8"))
save = lambda p, x: json.dump(x, open(f"{d}/{p}", "w", encoding="utf-8"), ensure_ascii=False)
LONG = "Meridian Orbital Systems and Halcyon Vehicle Group Technologies"
ROLE = "Machine Learning Engineer Intern - Applied Machine Learning, Onboard Perception & Autonomy Platforms (Summer 2027)"
t = load("tracker.json")
for i, a in enumerate(t["apps"]):
    if i % 2 == 0:
        a["company"], a["role"] = LONG, ROLE
        a["location"] = "San Francisco, CA; Mountain View, CA; Remote in USA"
save("tracker.json", t)
l = load("listings.json")
for i, x in enumerate(l["listings"]):
    if i in (1, 3, 8):
        x["company"], x["role"] = LONG + f" {i}", ROLE
save("listings.json", l)
import glob  # noqa: E402
for p in glob.glob(f"{d}/ai/jobs/*.json"):
    j = json.load(open(p, encoding="utf-8"))
    a = j.get("analysis")
    if not a:
        continue
    a["pay"] = "Undergraduate $40 USD/hour; Master's $50 USD/hour; PhD $60 USD/hour (non-negotiable, by education level in progress)"
    a["location"] = {"places": ["San Francisco"], "workMode": "hybrid", "relocation": ""}
    a["preferredSkills"] = (a.get("preferredSkills") or []) + ["Earth observation data", "Maritime domain awareness or AIS data"]
    a["redFlags"] = ["EAR/ITAR: the role requires access to export-controlled information without export licensing, which may exclude some international candidates",
                     "Defense use cases may limit eligibility for foreign nationals"]
    a["keywords"] = (a.get("keywords") or []) + [{"term": x, "importance": 2, "kind": "domain"} for x in
                                                 ("Onboard satellite data processing", "Object classification", "Algorithm development", "Satellite imagery", "Model explainability", "GPUs", "Spacecraft software")]
    a["about"] = "The team runs machine learning on operational satellites so that customers who make high-stakes decisions get information as quickly as possible."
    json.dump(j, open(p, "w", encoding="utf-8"), ensure_ascii=False)
