#!/usr/bin/env python3
"""Fetch, filter and describe SimplifyJobs internship listings for the tracker.

Everything here is deterministic Python (standard library only). No AI calls,
so running it every couple of hours costs nothing.

Pipeline
  1. Download the SimplifyJobs listings feed (ETag-cached, so unchanged data is
     not downloaded again).
  2. Gates (a listing is dropped and counted under a reason):
     not your term, older than the window, outside the US, PhD/MBA-only,
     not a target field, U.S. citizenship or security clearance required,
     posting closed (rechecked daily), deadline passed, already tracked, dismissed.
  3. Read each new posting's text once (Workday, Greenhouse and Lever APIs,
     otherwise the plain page) and cache what it found: the tools it names,
     "no sponsorship" wording, CPT/OPT/F-1-friendly wording and a stated
     application deadline (also Workday's posting end date).
  4. Store the raw facts (track, locations, degrees, H-1B count, skills found).
     The score itself is computed from those facts and your settings by
     core.js in the page, so changing a setting re-ranks listings at once.
     signals() below gives the terminal (jobs.py) the same facts;
     tests/test_parity.py keeps the two identical.

The refresh writes data/listings.json only. It never writes your applications
(data/tracker.json), so a refresh can never conflict with an edit in the page.
Saved applications whose posting closed are reported in listings.json
("closures") and the page moves them to Closed.
"""
import bisect
import contextlib
import csv
import datetime as dt
import html
import ipaddress
import json
import math
import os
import re
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import safeio
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(ROOT, "data", "cache")  # server.py points this at its data folder


def season_year(today=None):
    """The summer people apply for: next year's from August on (when postings for it open), else this year's."""
    today = today or dt.date.today()
    return today.year + (today.month >= 8)


def feeds_for(year):
    """This season's feed, then last season's while the new repository does not exist yet."""
    return [f"https://raw.githubusercontent.com/SimplifyJobs/Summer{y}-Internships/dev/.github/scripts/listings.json" for y in (year, year - 1)]


FEEDS = feeds_for(season_year())
H1B_URL = "https://www.uscis.gov/sites/default/files/document/data/h1b_datahubexport-2023.csv"
H1B_LABEL = "FY2023"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) internship-tracker/1.0 (personal use)"
TERM = f"Summer {season_year()}"  # until Profile names one
# Defaults the page also uses: the same values as DEFAULTS in core.js (checked by tests/test_parity.py).
DEFAULT_TARGETS = ["SWE", "DE", "DA", "DS", "BIE"]
DEFAULT_PLACES = []  # as core.js: a new user picks their own
MAX_TEXT_READS = 150  # per run; the rest are read on the next run

# Skills you can truthfully claim: none until you tick them (first-run setup or Settings), as core.js.
DEFAULT_MY_SKILLS = []
SKILLS = {
    "Python", "SQL", "pandas", "NumPy", "scikit-learn", "PyTorch", "Machine learning", "Deep learning",
    "NLP", "Regression", "Tableau", "Data visualization", "ETL", "Data modeling", "Databases", "Git",
    "Java", "C#", "C/C++", "JavaScript", "LLMs", "Prompt engineering",
}
SKILLS = {  # canonical name -> pattern (case-insensitive unless listed in CASE_SENSITIVE)
    "Python": r"\bpython\b", "SQL": r"\bsql\b|t-sql|pl/sql", "pandas": r"\bpandas\b", "NumPy": r"\bnumpy\b",
    "scikit-learn": r"scikit|sklearn", "PyTorch": r"pytorch", "TensorFlow": r"tensorflow|keras",
    "Machine learning": r"machine learning", "Deep learning": r"deep learning|neural net",
    "NLP": r"\bnlp\b|natural language", "Statistics": r"statistic", "A/B testing": r"a/b test|experimentation",
    "Regression": r"regression", "Tableau": r"tableau", "Power BI": r"power ?bi\b", "Excel": r"\bExcel\b(?!\s+(?:in|at)\b)|\bEXCEL\b|\b(?i:microsoft|ms|office)\s+excel\b",
    "Looker": r"\blooker\b", "Data visualization": r"data visuali[sz]|dashboard", "ETL": r"\betl\b|\belt\b|data pipeline",
    "Data modeling": r"data model|dimensional model|star schema", "Spark": r"\bspark\b|pyspark",
    "Airflow": r"\bairflow\b", "dbt": r"\bdbt\b", "Snowflake": r"snowflake", "BigQuery": r"bigquery",
    "Redshift": r"redshift", "Kafka": r"\bkafka\b", "Hadoop": r"hadoop|\bhive\b", "AWS": r"\baws\b|amazon web services",
    "GCP": r"\bgcp\b|google cloud", "Azure": r"\bazure\b", "Docker": r"\bdocker\b", "Kubernetes": r"kubernetes|\bk8s\b",
    "Git": r"\bgit\b|github", "Linux": r"\blinux\b|\bunix\b", "Java": r"\bjava\b(?!script)", "C#": r"c#",
    "C/C++": r"c\+\+", "JavaScript": r"javascript", "TypeScript": r"typescript", "React": r"\breact\b",
    "Scala": r"\bscala\b", "Rust": r"\brust\b", "R": r"\bR\b(?![&\-/'])", "LLMs": r"\bllms?\b|large language model|generative ai|genai",
    "Prompt engineering": r"prompt engineering|prompting", "Databases": r"relational database|postgres|mysql|sql server|database",
    # added Dec 2026: common in SWE / ML postings and missing before
    "Computer vision": r"computer vision|image (recognition|processing|segmentation)|\bopencv\b", "Reinforcement learning": r"reinforcement learning|\brlhf\b",
    "CUDA": r"\bcuda\b", "Go": r"\bGolang\b|\bGo\b(?=\s*[,/)]|\s+(?:or|and)\b)", "Swift": r"\bSwiftUI\b|\bSwift\b(?=\s*[,/)]|\s+(?:or|and|programming|development)\b)|\b(?:in|with|using)\s+Swift\b", "Kotlin": r"\bkotlin\b",
    "Android": r"\bandroid\b", "iOS": r"\bios\b", "Node.js": r"node\.?js", "REST APIs": r"\brest(ful)?\s+(apis?|services|web services)\b",
    "NoSQL": r"nosql|mongodb|dynamodb|cassandra|\bredis\b", "MATLAB": r"\bmatlab\b", "Bash": r"\bbash\b|shell script", "CI/CD": r"ci/cd|continuous integration|github actions|jenkins",
    "Data structures": r"data structures", "Time series": r"time[- ]series", "Clustering": r"\bclustering\b", "HTML/CSS": r"\bhtml5?\b|\bcss3?\b", ".NET": r"(?<![a-z])\.net\b|asp\.net",
}
# Read in postings only, for the estimate before an analysis (DESIGN.md "One standard"): what postings ask for beyond the
# catalog above, which is also the list you tick at setup. Names match the ones an analysis uses.
MORE_SKILLS = {
    # computer science and engineering practice
    "Algorithms": r"\balgorithms?\b", "OOP": r"object[- ]oriented|\boop\b", "Operating systems": r"operating systems?\b", "Computer architecture": r"computer architecture",
    "Networking": r"\bnetworking (?:protocols?|concepts?|fundamentals|stack)|\btcp/ip\b|computer networks?|network protocols?", "Distributed systems": r"distributed (?:systems?|computing|training)",
    "Concurrency": r"concurren(?:t|cy)|multi-?thread", "System design": r"systems? design|software architecture|architectural patterns", "Microservices": r"micro-?services?",
    "Unit testing": r"unit test", "Test automation": r"test automation|automated test|selenium|cypress|playwright", "Debugging": r"debugg?ing|troubleshoot", "Code review": r"code reviews?",
    "Agile": r"\bagile\b|\bscrum\b", "DevOps": r"\bdevops\b", "Performance optimization": r"performance (?:optimi[sz]ation|tuning|engineering|analysis)|profiling", "Security": r"cyber ?security|application security|information security|threat model",
    "Compilers": r"\bcompilers?\b|\bllvm\b|\bmlir\b", "Embedded systems": r"embedded (?:systems?|software|linux|c\b)|firmware|\brtos\b", "Robotics": r"\brobotics?\b|\bROS ?2?\b", "Simulation": r"\bsimulations?\b",
    "Signal processing": r"signal processing|\bdsp\b", "Verilog": r"\bverilog\b|\bvhdl\b|systemverilog", "FPGA": r"\bfpgas?\b",
    # web, mobile and services
    "Angular": r"\bangular(?:js)?\b", "Vue": r"\bvue(?:\.?js)?\b", "Next.js": r"next\.js", "GraphQL": r"graphql", "gRPC": r"\bgrpc\b|protobuf|protocol buffers", "APIs": r"\bapis?\b", "Spring": r"\bspring ?boot\b|\bspring framework\b",
    "Django": r"\bdjango\b", "Flask": r"\bflask\b", "FastAPI": r"\bfastapi\b", "Ruby": r"\bruby\b", "PHP": r"\bphp\b", "Perl": r"\bperl\b", "Objective-C": r"objective-c", "UI/UX design": r"\bui/ux\b|user experience design|\bfigma\b",
    # cloud and operations
    "Cloud platforms": r"cloud (?:platforms?|services?|computing|infrastructure|technolog\w+|environments?|providers?)", "Terraform": r"terraform|infrastructure[- ]as[- ]code", "Serverless": r"serverless|aws lambda",
    "Monitoring": r"\bobservability\b|\bprometheus\b|\bgrafana\b|\bsplunk\b|\bdatadog\b",
    # data
    "Data analysis": r"data analy(?:sis|tics|zing)|analy[sz]ing (?:large |complex )?data", "Data warehousing": r"data (?:warehous\w+|lake\w*|marts?)", "Databricks": r"databricks", "Data quality": r"data (?:quality|validation|integrity|cleaning|cleansing|governance)",
    "Big data": r"\bbig data\b|large[- ]scale data|large datasets", "Streaming": r"stream(?:ing)? (?:data|processing)|real[- ]time data|\bflink\b", "Google Sheets": r"google sheets", "Microsoft Office": r"microsoft office|\bms office\b|office 365|microsoft 365",
    "PowerPoint": r"powerpoint", "SAS": r"\bSAS\b", "SPSS": r"\bspss\b|\bstata\b", "Jupyter": r"jupyter", "Alteryx": r"alteryx", "SAP": r"\bSAP\b", "Salesforce": r"salesforce", "Web scraping": r"web scrap|web crawl",
    "GIS": r"\bGIS\b|arcgis|geospatial", "KPIs": r"\bkpis?\b|key performance indicator", "Business intelligence": r"business intelligence|\bBI tools?\b",
    # statistics and machine learning
    "Hypothesis testing": r"hypothesis test|statistical (?:testing|inference|significance)", "Causal inference": r"causal", "Forecasting": r"\bforecast(?:s|ing)?\b", "Optimization": r"(?:mathematical|convex|numerical|combinatorial|linear) (?:optimi[sz]ation|programming)|operations research",
    "Linear algebra": r"linear algebra", "Probability": r"\bprobability\b", "Predictive modeling": r"predictive (?:model|analytic)", "Feature engineering": r"feature engineering", "Classification": r"\bclassification\b", "Anomaly detection": r"anomaly detection|fraud detection",
    "Recommendation systems": r"recommend(?:ation|er) (?:systems?|engines?|models?)|\branking (?:models?|systems?)", "Model evaluation": r"(?:model|llm|ai) evaluation|evaluat\w+ (?:machine learning |ml |ai )?models?|\bevals\b", "MLOps": r"\bmlops\b|model deployment|deploy\w* (?:machine learning |ml |ai )?models",
    "JAX": r"\bjax\b", "XGBoost": r"xgboost|lightgbm|gradient boost", "Hugging Face": r"hugging ?face", "Transformers": r"\btransformers?\b(?= (?:models?|architecture|based))|transformer[- ]based", "Generative models": r"diffusion models?|generative models?",
    # work with language models
    "RAG": r"\bRAG\b|retrieval[- ]augmented", "AI agents": r"\bagentic\b|\bai agents?\b|llm agents?|multi-agent", "LangChain": r"langchain|langgraph|llamaindex", "Vector databases": r"vector (?:databases?|stores?|search)|embeddings", "Fine-tuning": r"fine-?tun",
    "AI coding tools": r"\bcopilot\b|claude code|\bcursor\b(?=[ ,)])|ai[- ](?:assisted|coding|powered) (?:tools?|development|coding)",
}
CASE_SENSITIVE = {"R", "Go", "Excel", "Swift"}  # "excel in a team" is not Excel; "Orin Swift Cellars" is not Swift
SKILL_RE = {k: re.compile(p) if k in CASE_SENSITIVE else re.compile(p, re.I) for k, p in SKILLS.items()}
MORE_CASED = {"SAS", "SAP", "GIS"}
MORE_RE = {k: re.compile(p) if k in MORE_CASED else re.compile(p, re.I) for k, p in MORE_SKILLS.items()}


def skills_in(text):
    """Every skill a posting names, for the estimated match: the catalog and MORE_SKILLS."""
    got = {k for k, r in SKILL_RE.items() if r.search(text)} | {k for k, r in MORE_RE.items() if r.search(text)}
    for general, precise in (("APIs", ("REST APIs",)), ("Cloud platforms", ("AWS", "GCP", "Azure"))):
        if any(p in got for p in precise):
            got.discard(general)  # one requirement, not two: the precise name says it already
    return sorted(got)


US = r"(u\.?s\.?a?\.?|united states|american)"
CITIZEN = re.compile(r"(must|required to)\s+be\s+(an?\s+)?" + US + r"\s+(citizen|national)|(must|required to)\s+be\s+(an?\s+)?" + US + r"\s+persons?\b.{0,90}\b(export|ITAR|EAR|government|classified)"
                     r"|" + US + r"\s+citizenship\s+(or\s+(lawful\s+)?permanent\s+residen\w+\s+)?(is\s+|are\s+)?(required|needed|mandatory)|only\s+" + US + r"\s+citizens|requires?\s+" + US + r"\s+citizenship"
                     r"|\bU\.?S\.?\s+persons?\b[^.]{0,80}\b(ITAR|EAR|export)|\b(ITAR|export[- ]control\w*)\b[^.]{0,120}\bU\.?S\.?\s+persons?\b", re.I)
CLEARANCE = re.compile(r"(active|current|obtain|maintain|eligib\w*\s+(for|to obtain))\W+(\w+\W+){0,4}(security|secret|top secret|ts/sci|dod|doe|government)\s+clearance|(secret|top secret|ts/sci|security|dod)\s+clearance\s+(is\s+)?required"
                       r"|\b(obtain|maintain|hold)\b[^.]{0,30}\bclearance\b[^.]{0,40}\b(government|federal|defense)", re.I)
# "Will not sponsor", in the wordings employers use. extension/extract.js and web/core.js carry the same pattern
# (tests/test_sponsorship.py compares the three).
NO_SPONSOR = re.compile(
    r"(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|sponsor|consider)\w*[^.;]{0,60}\b(visa|immigration)\b"
    r"|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|consider)\w*[^.;]{0,30}\b(work|employment|h-?1b)\s+(\w+\s+)?sponsorship"
    r"|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(sponsor|offer sponsorship|provide sponsorship)\b"
    r"|(not|never)\s+be\s+sponsored\b"
    r"|without\s+(\w+\s+){0,6}sponsorship"
    r"|sponsorship\s+(is|will)\s+not\s+(be\s+)?(available|provided|offered)"
    r"|not\s+(be\s+)?eligible\s+for\s+(\w+\s+){0,4}sponsorship"
    r"|\bno\s+(visa\s+|immigration\s+)?sponsorship"
    r"|(not|never)\s+(now\s+or\s+in\s+the\s+future\s+)?require\b[^.;]{0,40}\b(visa|immigration|employer|employment|future)\b[^.;]{0,20}sponsorship"
    r"|(not|never)\s+require,?\s+(now\s+or\s+in\s+the\s+future,?\s+)?sponsorship"
    r"|(requir\w+|need\w*)\s+(\w+\s+){0,3}sponsorship[^.;]{0,50}\b(not|cannot|unable|ineligible)\b"
    r"|\b(permanent|unrestricted)\s+(u\.?s\.?\s+)?(work\s+)?authori[sz]ation"
    r"|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)[^.]{0,40}\bnow\s+and\s+in\s+the\s+future"
    r"|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)\s+on\s+a\s+permanent\s+basis|not\s+provide\s+support\s+for\s+or\s+sponsor\s+work\s+authori[sz]ation", re.I)
FRIENDLY = re.compile(r"\b(CPT|OPT)\b|\bF-1\b|(?i:international students\s+(are\s+)?(welcome|eligible|encouraged))|(?i:(will|can|able to)\s+sponsor\b)|(?i:sponsorship\s+(is\s+)?available)")
# "Candidates on CPT or OPT are not eligible", "This role does not accept OPT candidates". Mirrors OPT_EXCLUDED in core.js.
OPT_EXCLUDED = re.compile(r"\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(not|ineligible|unable)\b[^.]{0,30}\b(eligible|accept\w*|consider\w*|sponsor\w*|support\w*)|\b(not|cannot|can't|unable to|do(es)? not|will not|won't)\s+(be\s+able\s+to\s+)?(accept|consider|support|hire|employ)\w*[^.]{0,40}\b(CPT|OPT|F-?1)\b|\bineligible\b[^.]{0,40}\b(CPT|OPT|F-?1)\b|\b(CPT|OPT|F-?1)\b[^.]{0,60}\bineligible\b"
    r"|\b(not|cannot|can't|unable to|won't)\s+(\w+\s+){0,2}offer\s+employment\s+to\s+(CPT|OPT|F-?1)\b|\b(not|cannot|can't|unable to|won't)\s+([\w-]+\s+){0,6}sponsor\b[^.]{0,80}\b(including|such\s+as)\b[^.]{0,60}\b(CPT|OPT|F-?1)\b", re.I)
NEGATION = re.compile(r"\b(not|no|never|ineligible|unable|cannot|can't|won't|without)\b", re.I)


def sponsorship_signals(text):
    """Classify work-authorization wording sentence by sentence, so a sentence that mentions CPT/OPT only to exclude
    it is never read as friendly. Returns {noSponsor, optExcluded, friendly}."""
    no_sp = opt_out = friendly = False
    for sent in re.split(r"(?<=[.!?;])\s+|\n+", text or ""):
        if OPT_EXCLUDED.search(sent):
            opt_out = True
            continue
        if NO_SPONSOR.search(sent):
            no_sp = True
            continue
        if FRIENDLY.search(sent) and not NEGATION.search(sent):
            friendly = True
    return {"noSponsor": no_sp or opt_out, "optExcluded": opt_out, "friendly": friendly and not (no_sp or opt_out)}


NON_US = re.compile(r"\b(Canada|Ontario|Toronto|Vancouver|Montreal|Quebec|UK|United Kingdom|London|England|Ireland|Dublin|Germany|Berlin|Munich|France|Paris|India|Bangalore|Bengaluru|Hyderabad|China|Shanghai|Beijing|Japan|Tokyo|Singapore|Taiwan|Taipei|Israel|Tel Aviv|Mexico|Brazil|Australia|Sydney|Netherlands|Amsterdam|Spain|Poland|Switzerland|Zurich|Korea|Seoul|Hong Kong)\b")
US_STATE = re.compile(r",\s*(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b")


# ---------------------------------------------------------------- utilities
def now_local():
    return dt.datetime.now().astimezone()


def _read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _write_bytes(path, data):
    safeio.write_bytes(path, data)


def _write_json(path, obj):
    safeio.write_json(path, obj)


def http_get(url, headers=None, timeout=20, public_only=False):
    """GET a URL. public_only=True (used for links that come from you or the extension) refuses anything but
    http(s) on a public address, including after redirects, so a link can never read local files or this machine's services."""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip, deflate", **(headers or {})})
    if public_only:
        check_public_url(url)
        with _PUBLIC_OPENER.open(req, timeout=timeout) as r:
            return r.status, r.headers, _decoded(r.headers, _capped(r), MAX_PAGE)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.headers, _decoded(r.headers, r.read())


MAX_PAGE = 25 * 1024 * 1024  # no job posting is this long; a link that never ends must not fill the memory


def _capped(r):
    body = r.read(MAX_PAGE + 1)
    if len(body) > MAX_PAGE:
        raise ValueError("the page is larger than 25 MB")
    return body


def _decoded(headers, body, cap=0):
    """Undo gzip/deflate. Some sites (amazon.jobs) compress even when not asked, and the raw bytes read as "site code",
    so the posting looked unreadable and Analyze failed every time."""
    import gzip
    import zlib
    enc = ((headers.get("Content-Encoding") if headers else "") or "").lower()
    try:
        if "gzip" in enc or body[:2] == b"\x1f\x8b":
            if cap:  # a small file can unpack to gigabytes
                out = zlib.decompressobj(zlib.MAX_WBITS | 16).decompress(body, cap + 1)
                if len(out) > cap:
                    raise ValueError("the page is larger than 25 MB")
                return out
            return gzip.decompress(body)
        if "deflate" in enc:
            try:
                return zlib.decompress(body)
            except zlib.error:
                return zlib.decompress(body, -zlib.MAX_WBITS)
    except (OSError, EOFError, zlib.error):
        pass
    return body


class UnsafeURL(ValueError):
    pass


def check_public_url(url):
    """Allow only http(s) links whose host resolves to public addresses (no file://, localhost, LAN or cloud metadata)."""
    u = urllib.parse.urlsplit(url or "")
    if u.scheme not in ("http", "https") or not u.hostname:
        raise UnsafeURL("only http(s) links can be read")
    try:
        infos = socket.getaddrinfo(u.hostname, u.port or (443 if u.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror as e:
        raise UnsafeURL(f"cannot resolve {u.hostname}") from e
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%", 1)[0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            raise UnsafeURL("the link points to this computer or a private network")
    return url


class _PublicRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_PUBLIC_OPENER = urllib.request.build_opener(_PublicRedirects)


def strip_html(s):
    # Page code is not posting text: on career sites like amazon.jobs it can fill most of the 14,000 characters
    # sent for analysis and push the qualifications out. (Workday/Greenhouse/Lever API text has no such blocks.)
    s = re.sub(r"(?is)<(script|style|noscript|template|svg)\b.*?</\1\s*>", " ", s or "")
    s = re.sub(r"(?is)<!--.*?-->", " ", s)
    s = re.sub(r"(?s)<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def url_key(u):  # mirrors urlKey() in the page
    u = (u or "").strip()
    if not re.match(r"^https?://\S+$", u, re.I):
        return ""
    return re.sub(r"/+$", "", re.sub(r"#.*$", "", u.lower()))


def norm_text(s):  # mirrors norm() in the page
    s = re.sub(r"\b(summer|fall|winter|spring|internship|intern|co-?op)\b|\b20\d\d\b", "", (s or "").lower())
    return re.sub(r"[^a-z0-9]", "", s)


def norm_strict(s):
    """Like norm_text but keeps season and year, so "SWE Intern (Summer 2026)" and "(Summer 2027)" stay different jobs."""
    s = re.sub(r"\b(internship|intern|co-?op)\b", "", (s or "").lower())
    return re.sub(r"[^a-z0-9]", "", s)


def strict_key(l):
    return norm_company(l.get("company") or l.get("company_name")) + "|" + norm_strict(l.get("role") or l.get("title"))


_REQ = re.compile(r"(\d{4,}|[a-z]{1,4}-?\d{3,}|[0-9a-f]{8}-[0-9a-f]{4})", re.I)


def same_req(u1, u2):
    """False only when both links are on the same host and name different requisition IDs."""
    a, b = url_key(u1), url_key(u2)
    if not a or not b or a == b:
        return True
    ha, hb = urllib.parse.urlsplit(a), urllib.parse.urlsplit(b)
    ia, ib = set(_REQ.findall(ha.path + "?" + ha.query)), set(_REQ.findall(hb.path + "?" + hb.query))
    return not (ha.netloc == hb.netloc and ia and ib and not (ia & ib))


def listing_key(l):
    return url_key(l.get("url")) or "k:" + norm_text(l.get("company")) + "|" + norm_text(l.get("role"))


# ---------------------------------------------------------------- data sources
FEED_TRIES = (0, 2, 8)  # seconds to wait before each attempt per feed URL
_sleep = time.sleep      # replaced in tests


def load_feed(log, meta_out=None):
    """The SimplifyJobs feed: each URL is tried up to 3 times (network errors and 5xx, with 2 s and 8 s waits),
    then the next URL, then the last downloaded copy. meta_out["usingCache"] tells which one was used."""
    path, meta_path = os.path.join(CACHE, "simplify.json"), os.path.join(CACHE, "simplify.meta.json")
    meta = _read_json(meta_path) or {}
    if meta_out is not None:
        meta_out["usingCache"] = False
    for url in FEEDS:
        headers = {}
        if meta.get("url") == url and meta.get("etag") and os.path.exists(path):
            headers["If-None-Match"] = meta["etag"]
        for wait in FEED_TRIES:
            if wait:
                _sleep(wait)
            try:
                _, h, body = http_get(url, headers, timeout=90)
                data = json.loads(body)
                _write_bytes(path, body)
                _write_json(meta_path, {"url": url, "etag": h.get("ETag"), "at": now_local().isoformat()})
                return data
            except urllib.error.HTTPError as e:
                if e.code == 304:
                    return _read_json(path)
                log(f"Feed {url}: HTTP {e.code}")
                if e.code < 500:
                    break  # 404 and friends will not get better by retrying: try the next feed
            except ValueError as e:  # not JSON: retrying the same body will not help
                log(f"Feed {url}: {e}")
                break
            except Exception as e:  # network problems: retry, then try the next feed
                log(f"Feed {url}: {e}")
    cached = _read_json(path)
    if cached is not None:
        log("Using the last downloaded feed.")
        if meta_out is not None:
            meta_out["usingCache"] = True
        return cached
    raise RuntimeError("Could not download the Simplify feed, and there is no earlier copy.")


@contextlib.contextmanager
def refresh_lock(data_dir):
    """Cross-process lock for a refresh (yields False when another process holds it). No-op where fcntl is missing."""
    try:
        import fcntl
    except ImportError:
        yield True
        return
    os.makedirs(data_dir, exist_ok=True)
    fd = os.open(os.path.join(data_dir, ".refresh.lock"), os.O_RDWR | os.O_CREAT, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
    finally:
        os.close(fd)


SUFFIX = re.compile(r"\b(INC|INCORPORATED|LLC|L L C|LLP|LP|LTD|LIMITED|CORP|CORPORATION|CO|COMPANY|PLC|THE|HOLDINGS?|GROUP|USA|US|AMERICA|NA|N A|NATIONAL ASSOCIATION|SERVICES|TECHNOLOGIES|TECHNOLOGY)\b")


def norm_company(s):
    s = (s or "").upper().replace("&", " AND ")
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    return " ".join(SUFFIX.sub(" ", s).split())


# Brand names whose H-1B filings use a different legal name (normalized with norm_company on both sides).
H1B_ALIASES = {
    "AMD": "ADVANCED MICRO DEVICES", "IBM": "INTERNATIONAL BUSINESS MACHINES", "HP": "HP", "HPE": "HEWLETT PACKARD ENTERPRISE",
    "PACIFIC NORTHWEST NATIONAL LABORATORY": "BATTELLE MEMORIAL INSTITUTE", "PNNL": "BATTELLE MEMORIAL INSTITUTE",
    "GE": "GENERAL ELECTRIC", "GE AEROSPACE": "GENERAL ELECTRIC", "P AND G": "PROCTER AND GAMBLE", "PROCTER AND GAMBLE": "PROCTER AND GAMBLE",
    "META": "META PLATFORMS", "FACEBOOK": "META PLATFORMS", "AWS": "AMAZON WEB", "AMAZON WEB": "AMAZON WEB",
    "GOOGLE": "GOOGLE", "ALPHABET": "GOOGLE", "JPMORGAN CHASE": "JPMORGAN CHASE", "JP MORGAN": "JPMORGAN CHASE", "JPMORGAN": "JPMORGAN CHASE",
    "BANK OF AMERICA": "BANK OF AMERICA", "WALMART": "WALMART", "WALMART GLOBAL TECH": "WALMART", "TSMC": "TSMC ARIZONA",
    "TARGET": "TARGET ENTERPRISE", "UNITY": "UNITY SF", "MAGNA": "MAGNA ELECTRONICS", "WOVEN": "WOVEN BY TOYOTA U S",
}
# Employers whose short name is an ordinary word, a surname or a place. Other companies' names start with it too: "CAPITAL
# Services" was given Capital One's filings, "CLEAR" Clear Street's. For these only a filing under exactly that name (or an
# alias above) counts; no record is better than somebody else's.
COMMON_NAMES = set("""ACUITY ADVANCED ALEXANDER ALLIANCE ALLIED ALTA AMERICAN AMPLIFY ANCHOR APEX APOLLO ARC ARROW ASCENT ASSOCIATED ASTERA ATLANTIC ATLAS AURORA AXIOM
 BALDWIN BALL BARR BASIS BEACON BETA BLOCK BLUE BRADY BRAIN BRIDGE BRIGHT CANYON CAPITAL CARDINAL CARPENTER CASCADE CATALYST CENTRAL CENTURY CITY CLAY CLEAR COAST COHERENT COLUMBIA
 COMMUNITY COMPASS CONCEPT CONCENTRIC CONTINENTAL COOK CORE CORNERSTONE CRANE CROSBY CROWN DANA DELTA DENVER DEPT DEV DIAMOND DIGITAL DILIGENT DOVER EAGLE EAST ECHO ELEMENT ELEVATE ELITE EMERGENT
 EMPIRE ENCORE ENDEAVOUR ENTERPRISE ENTRUST ENVOY EVEREST EVOLVE EXCEL EXPRESS FABLE FAITH FIGURE FIRST FLEX FLINT FOCUS FORGE FOUNDATION FOX FRANKLIN FRONTIER FROST FUSION FUTURE GALAXY GALLUP GEMINI
 GENERAL GENESIS GLOBAL GOLDEN GRAND GREAT GREEN HARBOR HARMONIC HARMONY HARVEY HASKELL HERITAGE HIGHLIGHT HORIZON HUB HUDSON ICON IDEAS IMAGINE IMPACT INDEPENDENT INDIE INNOVATION INSIGHT INTACT INTEGRITY
 INTERCO INTERNATIONAL JACKSON JOHNSON KEY LAKE LEGACY LIBERTY LIFE LIGHT LINK LION LOOP LUCID MAGNA MARS MATRIX MERCURY MERIDIAN METHOD METRO MIDWEST MISSION MODAL MOMENTUM MOSAIC MOSS MOTION NASH NATIONAL NEW
 NEX NEXT NICE NORTH NORTHERN NOVA OASIS OCEAN ODYSSEY OMEGA ONE OPUS ORION PACE PACIFIC PARAGON PARTNERS PATTERN PEAK PEARL PERSONA PHOENIX PHOTON PILOT PINNACLE PIONEER PLATINUM POLARIS POST PRECISION PREMIER
 PRESTIGE PRIME PRIMER PRO PROGRESSIVE PROMETHEUS PROPHET PULSE QUALITY QUANTUM QUEST RAPID REALM REGENT REGIONAL RELAY RELIABLE RELIANCE RIDGELINE RIVER ROBOTICS ROC ROCK ROYAL RYAN SAGE SAM SCAN SECURE SELECT SENTINEL
 SEQUENCE SERENITY SHAPE SIERRA SIGMA SIGNATURE SIGNIFY SILVER SOLAR SOUTH SOUTHERN SPARK SPECTRUM SPOTLIGHT STAR STATE STEEL STELLAR STERLING STRADA STRATEGIC STRIDE SUMMIT SUN SUPER SUPERIOR SWIFT SYCAMORE SYNERGY SYNTAX
 SYNTHESIS TARGET TAYLOR TEAM TEMPO TITAN TORCH TOTAL TRAJECTORY TRIDENT TRILLIUM TRINITY TRIUMPH TRUE TYLER ULTRA UNIFIED UNIFY UNION UNITED UNITY UNIVERSAL VALLEY VANGUARD VECTOR VERTEX VICTORY VISION VISTA VITAL VOYAGER
 WATERS WAVE WEAVE WEST WESTERN WILLIAMS WISE WONDER WOVEN YORK ZENITH ZIP""".split())
# Trailing words that only say what kind of organization it is.
ORG_WORDS = {"BANCSHARES", "BANCORP", "BANCORPORATION", "HOLDING", "ENTERPRISES", "INDUSTRIES", "MATERIALS", "HANDLING", "SYSTEMS",
             "SOLUTIONS", "LABS", "LABORATORIES", "PARTNERS", "INTERNATIONAL", "WORLDWIDE", "GLOBAL", "FOUNDATION", "TRUST"}



class EmployerIndex:
    """Matches a listing's company name to employer names in a government file (normalized with norm_company).
    Subclasses fill self.counts {employer: number} and call self._ready()."""

    counts = {}
    keys = []
    last_how = None

    def _ready(self):
        self.keys = sorted(self.counts)

    def _sum(self, k, word_prefix=False):
        """Count for name k and every filing name that extends it ("CAPITAL ONE" + "CAPITAL ONE BANK").
        word_prefix also accepts k's last word as the start of a longer word ("ALASKA AIR" -> "ALASKA AIRLINES")."""
        names = self._names(k, word_prefix)
        return None if names is None else sum(self.counts[x] for x in names)

    def _names(self, k, word_prefix=False):
        names = [k] if k in self.counts else []
        if len(k) >= 3:
            stem = k if word_prefix else k + " "
            i = bisect.bisect_left(self.keys, stem)
            while i < len(self.keys) and self.keys[i].startswith(stem):
                if self.keys[i] != k:
                    names.append(self.keys[i])
                i += 1
        return names or None

    def match(self, company):
        """The filing names for a listing's employer, or None. self.last_how says how the name matched: 'exact'
        (the name or a longer filing name), 'alias' (a known legal name), or 'approx' (a shortened name or a word
        prefix; shown as approximate)."""
        self.last_how = None
        k = norm_company(company)
        if not k or not self.counts:
            return None
        n = ([k] if k in self.counts else None) if k in COMMON_NAMES else self._names(k)
        if n:
            self.last_how = "exact"
            return n
        alias = H1B_ALIASES.get(k)
        if alias:
            n = self._names(alias)
            if n:
                self.last_how = "alias"
                return n
        words = k.split()
        # Drop trailing words that only name the kind of organization ("FIRST CITIZENS BANCSHARES" -> "FIRST CITIZENS",
        # "HYSTER YALE MATERIALS HANDLING" -> "HYSTER YALE"), keeping at least two words. A place or a product word is
        # never dropped: "FEDERAL HOME LOAN BANK OF INDIANAPOLIS" is not every Federal Home Loan Bank.
        cut = len(words)
        while cut > 2 and words[cut - 1] in ORG_WORDS:
            cut -= 1
            n = self._names(" ".join(words[:cut]))
            if n:
                self.last_how = "approx"
                return n
        # The last word may be the start of the filing name's word ("ALASKA AIR" -> "ALASKA AIRLINES").
        if len(words) >= 2 and len(words[-1]) >= 3 and len(k) >= 8:
            n = self._names(k, word_prefix=True)
            if n:
                self.last_how = "approx"
                return n
        return None

    def lookup(self, company):
        """The count for a listing's employer, or None when no filing name matches (see match)."""
        names = self.match(company)
        return None if names is None else sum(self.counts[x] for x in names)


class H1B(EmployerIndex):
    """Employer -> H-1B approvals (initial + continuing) from the USCIS H-1B Employer Data Hub."""

    def __init__(self, log):
        self.counts = {}
        csv_path, idx_path = os.path.join(CACHE, "h1b_fy2023.csv"), os.path.join(CACHE, "h1b_index.json")
        idx = _read_json(idx_path)
        if idx:
            self.counts = idx
        else:
            try:
                if not os.path.exists(csv_path):
                    _, _, b = http_get(H1B_URL, timeout=120)
                    _write_bytes(csv_path, b)
                with open(csv_path, encoding="utf-8", errors="replace", newline="") as f:
                    for r in csv.DictReader(f):
                        try:
                            n = int(r.get("Initial Approval") or 0) + int(r.get("Continuing Approval") or 0)
                        except ValueError:
                            continue
                        k = norm_company(r.get("Employer"))
                        if k:
                            self.counts[k] = self.counts.get(k, 0) + n
                _write_json(idx_path, self.counts)
            except Exception as e:
                log(f"H-1B data unavailable ({e}); sponsorship falls back to posting text only.")
        self._ready()


def h1b_meta():
    return _read_json(os.path.join(CACHE, "h1b_meta.json")) or {"label": H1B_LABEL, "source": "USCIS H-1B Employer Data Hub archive"}


def h1b_label():
    return h1b_meta().get("label") or H1B_LABEL


def _xlsx_rows(data):
    """Rows of the first worksheet of an .xlsx file (standard library only)."""
    import io
    import zipfile
    import xml.etree.ElementTree as ET
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    z = zipfile.ZipFile(io.BytesIO(data) if isinstance(data, (bytes, bytearray)) else data)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():  # streamed: DOL's files hold millions of strings
        with z.open("xl/sharedStrings.xml") as f:
            for _, el in ET.iterparse(f):
                if el.tag == ns + "si":
                    shared.append("".join(t.text or "" for t in el.iter(ns + "t")))
                    el.clear()
    sheets = sorted(n for n in z.namelist() if re.match(r"^xl/worksheets/sheet\d+\.xml$", n))
    if not sheets:
        raise ValueError("no worksheet in the file")
    col = lambda ref: sum((ord(ch) - 64) * 26 ** i for i, ch in enumerate(reversed(re.sub(r"\d", "", ref)))) - 1
    with z.open(sheets[0]) as f:
        for _, el in ET.iterparse(f):
            if el.tag != ns + "row":
                continue
            row = {}
            for c in el.iter(ns + "c"):
                t, v = c.get("t"), c.find(ns + "v")
                val = shared[int(v.text)] if t == "s" and v is not None else "".join(x.text or "" for x in c.iter(ns + "t")) if t == "inlineStr" else (v.text if v is not None else "")
                row[col(c.get("r", "A1"))] = val
            el.clear()
            if row:
                yield [row.get(i, "") for i in range(max(row) + 1)]


def parse_h1b(rows):
    """Employer -> approvals from any USCIS H-1B Employer Data Hub export (archive CSVs or the current hub's
    Excel/CSV download). Uses the latest fiscal year present. Returns (counts, fiscal_year or None)."""
    rows = iter(rows)
    header = None
    for r in rows:  # skip title rows above the header
        if any(re.search(r"employer", str(x), re.I) for x in r) and any(re.search(r"approv", str(x), re.I) for x in r):
            header = [str(x).strip() for x in r]
            break
    if not header:
        raise ValueError("could not find a header row with Employer and Approval columns")
    low = [h.lower() for h in header]
    emp = next(i for i, h in enumerate(low) if "employer" in h)
    total = [i for i, h in enumerate(low) if "approv" in h and "total" in h]
    appr = total or [i for i, h in enumerate(low) if "approv" in h]
    if not appr:
        raise ValueError("could not find approval columns")
    fy = next((i for i, h in enumerate(low) if h in ("fiscal year", "fiscal_year", "year")), None)
    data = []
    for r in rows:
        if len(r) <= emp:
            continue
        n = 0
        for i in appr:
            try:
                n += int(float(str(r[i] if i < len(r) else 0).replace(",", "") or 0))
            except ValueError:
                pass
        year = None
        if fy is not None and fy < len(r):
            m = re.search(r"(20\d\d)", str(r[fy]))
            year = int(m.group(1)) if m else None
        data.append((r[emp], n, year))
    years = [y for _, _, y in data if y]
    latest = max(years) if years else None
    counts = {}
    for name, n, year in data:
        if latest and year != latest:
            continue
        k = norm_company(name)
        if k:
            counts[k] = counts.get(k, 0) + n
    if len(counts) < 50:
        raise ValueError(f"only {len(counts)} employers found; download the full table (all employers), not a chart")
    return counts, latest


def import_h1b(data, filename=""):
    """Replace the H-1B index with a file downloaded from the USCIS H-1B Employer Data Hub."""
    if data[:2] == b"PK":
        rows = _xlsx_rows(data)
    else:
        text = data.decode("utf-8-sig", "replace")
        if "\t" in text.split("\n", 1)[0]:
            rows = csv.reader(text.splitlines(), delimiter="\t")
        else:
            rows = csv.reader(text.splitlines())
    counts, year = parse_h1b(rows)
    m = re.search(r"(20\d\d)", filename or "")
    year = year or (int(m.group(1)) if m else None)
    label = f"FY{year}" if year else "imported"
    _write_json(os.path.join(CACHE, "h1b_index.json"), counts)
    meta = {"label": label, "source": "USCIS H-1B Employer Data Hub (imported file)", "file": os.path.basename(filename or "")[:120],
            "employers": len(counts), "approvals": sum(counts.values()), "importedAt": now_local().isoformat(timespec="seconds")}
    _write_json(os.path.join(CACHE, "h1b_meta.json"), meta)
    return meta


# ---------------------------------------------------------------- DOL LCA disclosure data
# USCIS stopped publishing yearly H-1B Employer Data Hub files after FY2023. The Department of Labor publishes every
# certified Labor Condition Application (the filing an employer makes before each H-1B petition) each quarter, with
# the occupation code. Counting an employer's certified H-1B LCAs in computer and math occupations (SOC 15-xxxx)
# over the last 12 months is the most current public signal that it sponsors software and data roles now.
# An LCA is intent, not an approved visa, and covers transfers and extensions as well as new hires.
LCA_PAGE = "https://www.dol.gov/agencies/eta/foreign-labor/performance"
LCA_WINDOW_DAYS = 365


def _lca_dir():
    return os.path.join(CACHE, "lca")


def _lca_date(v):
    """DOL dates arrive as text (2026-03-31, 3/31/2026) or as Excel day numbers."""
    v = str(v or "").strip()
    if not v:
        return ""
    if re.fullmatch(r"\d{5}(\.\d+)?", v):
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(v)))).isoformat()
    m = re.match(r"(\d{4})-(\d\d)-(\d\d)", v)
    if m:
        return m.group(0)
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", v)
    if m:
        return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    return ""


WAGE_LEVELS = {"I": 1, "II": 2, "III": 3, "IV": 4, "LEVEL I": 1, "LEVEL II": 2, "LEVEL III": 3, "LEVEL IV": 4, "1": 1, "2": 2, "3": 3, "4": 4}


def parse_lca(rows):
    """Certified H-1B LCAs from a DOL LCA disclosure file: [[case number, employer, decision date, tech, wage level], ...].
    Wage level is the prevailing-wage level the offered wage was matched to (1-4; 0 when the file does not say). Since the
    FY2027 cap season, H-1B selection is weighted by it (Level I one entry ... Level IV four)."""
    rows = iter(rows)
    header = None
    for r in rows:
        up = [str(x).strip().upper() for x in r]
        if "CASE_NUMBER" in up and "EMPLOYER_NAME" in up:
            header = up
            break
    if not header:
        raise ValueError("this is not a DOL LCA disclosure file (no CASE_NUMBER and EMPLOYER_NAME columns)")
    col = {h: i for i, h in enumerate(header)}
    need = ["CASE_NUMBER", "CASE_STATUS", "EMPLOYER_NAME", "DECISION_DATE"]
    missing = [h for h in need if h not in col]
    if missing:
        raise ValueError("missing columns " + ", ".join(missing))
    ci, si, ei, di = (col[h] for h in need)
    vi, oi = col.get("VISA_CLASS"), col.get("SOC_CODE")
    wi = col.get("PW_WAGE_LEVEL", col.get("WAGE_LEVEL"))
    width = max(ci, si, ei, di, vi or 0, oi or 0, wi or 0)
    out = []
    for r in rows:
        if len(r) <= width:
            r = list(r) + [""] * (width + 1 - len(r))
        if not str(r[si]).strip().lower().startswith("certified"):
            continue  # Certified and Certified - Withdrawn; not Denied or Withdrawn
        if vi is not None and str(r[vi]).strip().upper() not in ("H-1B", "H1B", ""):
            continue  # H-1B1 (Chile, Singapore) and E-3 (Australia) are not open to you
        k = norm_company(r[ei])
        d = _lca_date(r[di])
        if not k or not d:
            continue
        out.append([str(r[ci]).strip(), k, d, 1 if str(r[oi] if oi is not None else "").strip().startswith("15-") else 0,
                    WAGE_LEVELS.get(str(r[wi] if wi is not None else "").strip().upper(), 0)])
    if len(out) < 100:
        raise ValueError(f"only {len(out)} certified H-1B filings found; download a full quarterly LCA disclosure file")
    return out


def lca_meta():
    return _read_json(os.path.join(CACHE, "lca_meta.json")) or {}


def _rebuild_lca():
    """Merge every imported quarter (a case counted once), keep the last 12 months, count per employer."""
    import gzip
    cases = {}
    files = []
    for fn in sorted(os.listdir(_lca_dir())) if os.path.isdir(_lca_dir()) else []:
        if not fn.endswith(".json.gz"):
            continue
        try:
            with gzip.open(os.path.join(_lca_dir(), fn), "rt", encoding="utf-8") as f:
                part = json.load(f)
        except (OSError, ValueError):
            continue
        files.append(fn[:-8])
        for c in part:
            cases[c[0] or f"{fn}:{len(cases)}"] = c
    if not cases:
        return {}
    to = max(c[2] for c in cases.values())
    frm = (dt.date.fromisoformat(to) - dt.timedelta(days=LCA_WINDOW_DAYS - 1)).isoformat()
    tech, every, levels = {}, {}, {}
    n, first = 0, to
    for c in cases.values():
        k, d, t = c[1], c[2], c[3]
        lv = c[4] if len(c) > 4 else 0  # quarters imported before wage levels were kept have none
        if d < frm:
            continue
        n += 1
        first = min(first, d)
        every[k] = every.get(k, 0) + 1
        if t:
            tech[k] = tech.get(k, 0) + 1
            if lv:
                levels.setdefault(k, [0, 0, 0, 0])[lv - 1] += 1
    _write_json(os.path.join(CACHE, "lca_index.json"), {"tech": tech, "all": every, "levels": levels})
    span = first  # the earliest filing kept: later than frm until four quarters are imported
    label = f"{dt.date.fromisoformat(span):%b %Y} – {dt.date.fromisoformat(to):%b %Y}"
    meta = {"label": label, "from": span, "to": to, "files": files, "filings": n, "techFilings": sum(tech.values()),
            "employers": len(every), "partial": first > (dt.date.fromisoformat(frm) + dt.timedelta(days=31)).isoformat(), "importedAt": now_local().isoformat(timespec="seconds"),
            "source": "U.S. Department of Labor, OFLC LCA disclosure data"}
    _write_json(os.path.join(CACHE, "lca_meta.json"), meta)
    return meta


def import_lca(data, filename=""):
    """Add one quarterly DOL LCA disclosure file (.xlsx or .csv) and recount the last 12 months."""
    import gzip
    if data[:2] == b"PK":
        rows = _xlsx_rows(data)
    else:
        text = data.decode("utf-8-sig", "replace")
        rows = csv.reader(text.splitlines(), delimiter="\t" if "\t" in text.split("\n", 1)[0] else ",")
    part = parse_lca(rows)
    m = re.search(r"FY\s*(20\d\d)[ _-]*Q([1-4])", filename or "", re.I)
    name = f"FY{m.group(1)}_Q{m.group(2)}" if m else f"{min(c[2] for c in part)}_{max(c[2] for c in part)}"
    os.makedirs(_lca_dir(), exist_ok=True)
    tmp = os.path.join(_lca_dir(), name + ".tmp")
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        json.dump(part, f, separators=(",", ":"))
    os.replace(tmp, os.path.join(_lca_dir(), name + ".json.gz"))
    meta = _rebuild_lca()
    meta["lastFile"] = os.path.basename(filename or "")[:120]
    _write_json(os.path.join(CACHE, "lca_meta.json"), meta)
    return meta


class LCA(EmployerIndex):
    """Employer -> certified H-1B LCAs in the last 12 months of imported DOL data: lookup() gives the
    computer and math (SOC 15-) count, lookup_all() every occupation."""

    def __init__(self, log=None):
        idx = _read_json(os.path.join(CACHE, "lca_index.json")) or {}
        self.all = idx.get("all") or {}
        self.levels = idx.get("levels") or {}
        self.counts = {k: idx.get("tech", {}).get(k, 0) for k in self.all}  # every filer, so 0 is a real zero
        self._ready()

    def lookup_levels(self, company):
        """Tech filings per wage level [I, II, III, IV] for the employer, or None (no match or no levels in the data)."""
        names = self.match(company)
        if not names:
            return None
        out = [0, 0, 0, 0]
        for x in names:
            for i, v in enumerate(self.levels.get(x) or []):
                out[i] += v
        return out if any(out) else None

    def lookup_both(self, company):
        names = self.match(company)
        if names is None:
            return None, None
        return sum(self.counts[x] for x in names), sum(self.all[x] for x in names)


class PostingClosed(Exception):
    pass


MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
DATE_PAT = (r"(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)[a-z]*,?\s+)?"
            r"(?P<date>(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+20\d\d)?"
            r"|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*,?(?:\s+20\d\d)?"
            r"|\d{1,2}/\d{1,2}/(?:20)?\d\d|20\d\d-\d{2}-\d{2})")
DEADLINE = re.compile(
    r"(?:application\s+deadline|deadline\s+(?:to|for)\s+(?:apply|applications?|submission)|apply\s+(?:no\s+later\s+than|by|before)"
    # "Applications for this job will be accepted at least until December 6": the first day it may close, so the day to beat.
    r"|applications?\s+(?:for\s+(?:this|the)\s+[\w ]{2,30}?\s+)?(?:will\s+be\s+|are\s+|must\s+be\s+)?(?!(?:open|accepted|received|submitted)\s+on)(?:accepted|received|open|submitted|due|close[sd]?|closing)(?:\s+(?:at\s+least|on\s+a\s+rolling\s+basis))?\s+(?:until|through|thru|till|by|before|on|no\s+later\s+than)"
    r"|accept(?:ing)?\s+applications?\b[^.;\n]{0,45}?\s(?:until|through|by)"
    r"|(?:submit|complete|send)\s+(?:your|an|the|a)\s+(?:[\w ]{0,20}\s)?application\s+(?:by|before|no\s+later\s+than)"
    r"|(?:posting|position|job|requisition|role|application\s+window|applications?)\s+(?:will|is\s+expected\s+to)\s+(?:close(?:\s+on)?(?:\s+or\s+about)?|(?:be|remain|stay)\s+open\s+(?:until|through))"
    r"|applications?\s+(?:will\s+be\s+|are\s+)?(?:accepted|received|open)\s+(?:until|through|thru|till)|accepting\s+applications\s+(?:until|through)"
    r"|(?:closing|(?:application|posting|job|requisition)\s+(?:close|closing|end)|expiration)\s+date|(?:posting|position|job|requisition|role|application\s+window)\s+(?:will\s+)?(?:close|closes|end|ends|expire|expires)(?:\s+on)?"
    r"|(?:must|should)\s+(?:be\s+)?(?:submit\w*|apply|received)\s+(?:by|before|no\s+later\s+than)|deadline)"
    r"\W{0,4}(?:is\s+|on\s+|of\s+|by\s+|at\s+)?(?:11:59\s*(?:pm|p\.m\.)\s*\w*\s*(?:on\s+)?)?" + DATE_PAT, re.I)


def parse_date(s, today):
    """'Nov 15', 'November 15th, 2026', '15 Nov 2026', '11/15/2026', '2026-11-15' -> date (year guessed forward)."""
    s = s.lower().replace(",", " ").replace(".", " ")
    try:
        m = re.match(r"(20\d\d)-(\d{2})-(\d{2})$", s.strip())
        if m:
            return dt.date(int(m[1]), int(m[2]), int(m[3]))
        m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{2,4})$", s.strip())
        if m:
            y = int(m[3])
            return dt.date(y + 2000 if y < 100 else y, int(m[1]), int(m[2]))
        mon = re.search(r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)", s)
        day = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\b", s)
        year = re.search(r"\b(20\d\d)\b", s)
        if not (mon and day):
            return None
        y = int(year[1]) if year else today.year
        d = dt.date(y, MONTHS[mon[1]], int(day[1]))
        if not year and d < today - dt.timedelta(days=60):
            d = d.replace(year=y + 1)  # "Jan 15" read in November means next January
        return d
    except ValueError:
        return None


def find_deadline(text, today=None):
    """Application deadline stated in a posting, as ISO date, or None. Only dates within a sane range count."""
    today = today or now_local().date()
    earliest = None
    for m in DEADLINE.finditer(text or ""):
        d = parse_date(m.group("date"), today)
        if d and today - dt.timedelta(days=120) <= d <= today + dt.timedelta(days=400):
            if not re.search(r"\bat\s+least\b", m.group(0), re.I):
                return d.isoformat()
            earliest = earliest or d.isoformat()  # "at least until": only when no firm deadline is stated
    return earliest


CLOSED_TEXT = re.compile(r"no longer (available|accepting|open|active)|(position|job|role|requisition) (has been|is|was) (filled|closed|removed)|(job|posting|position) (is )?(closed|expired)|this (job|posting) (has )?(expired|closed)|not (currently )?accepting applications|job not found|position not found|page (you are looking for )?(could not be found|not found|doesn't exist)", re.I)



def says_closed(text):
    """The page says the job is closed. "Open until the role is filled" and "once the position has been filled" say it is not."""
    return any(not re.search(r"\b(until|till|once|when|if|after|before|unless)\b[^.!?]{0,40}$", text[max(0, m.start() - 60):m.start()], re.I) for m in CLOSED_TEXT.finditer(text or ""))


_HOST_SLOTS, _HOST_LOCK = {}, threading.Lock()


def _slot(url):
    """At most two requests at a time per site: Workday answers 429 (Too Many Requests) to eight at once."""
    host = urllib.parse.urlparse(url).netloc.lower().split(".", 1)[-1]
    with _HOST_LOCK:
        return _HOST_SLOTS.setdefault(host, threading.BoundedSemaphore(2))


def _api(url, headers=None):
    """GET an ATS API; a 404/410 means the posting was removed. A 429 is retried twice after a pause."""
    for attempt in range(3):
        try:
            with _slot(url):
                return http_get(url, headers, timeout=15, public_only=True)[2]
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                raise PostingClosed(f"HTTP {e.code}")
            if e.code == 429 and attempt < 2:
                time.sleep(3 * (attempt + 1))
                continue
            raise


def job_ld(page):
    """The job a page describes for search engines (schema.org JobPosting): present on Phenom and many company sites whose
    visible text is drawn by script. Title and description, or ""."""
    for raw in re.findall(r"(?is)<script[^>]*application/ld\+json[^>]*>(.*?)</script>", page or ""):
        try:
            d = json.loads(raw, strict=False)
        except ValueError:
            continue
        for x in (d if isinstance(d, list) else (d.get("@graph") if isinstance(d, dict) and isinstance(d.get("@graph"), list) else [d])):
            if isinstance(x, dict) and "JobPosting" in str(x.get("@type")) and isinstance(x.get("description"), str):
                return as_posting(x.get("title"), x["description"])
    return ""


def as_posting(title, description):
    """Text from a field that holds the job description, so it is one even when it uses none of JOB_WORDS."""
    text = strip_html(html.unescape(description or "")).strip()
    return f"{strip_html(str(title or '')).strip()}. Job description: {text}" if text else ""


_ASHBY = {}


def _ashby_board(org):
    """All open jobs of an Ashby board in one call (cached for this run)."""
    if org not in _ASHBY:
        _ASHBY[org] = json.loads(_api(f"https://api.ashbyhq.com/posting-api/job-board/{urllib.parse.quote(org)}?includeCompensation=true")).get("jobs") or []
    return _ASHBY[org]


def posting_text(url):
    """Best-effort plain text of a posting, using ATS JSON APIs where the page is rendered by script.
    Raises PostingClosed when the posting has clearly been taken down."""
    check_public_url(url)  # raises UnsafeURL for file://, localhost, LAN addresses
    u = urllib.parse.urlparse(url)
    host, parts = u.netloc.lower(), [p for p in u.path.split("/") if p]
    query = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
    busy = None  # the site's own API was busy or down: worth another try, unlike a page that cannot be read
    try:
        if host == "workforcenow.adp.com" and query.get("cid") and (query.get("jobId") or query.get("requisitionId")):  # ADP Workforce Now
            j = json.loads(_api("https://workforcenow.adp.com/mascsr/default/careercenter/public/events/staffing/v1/job-requisitions/"
                                f"{urllib.parse.quote(query.get('jobId') or query['requisitionId'], safe='')}?cid={urllib.parse.quote(query['cid'], safe='')}&lang=en_US&locale=en_US", {"Accept": "application/json"}))
            text = as_posting(j.get("requisitionTitle"), j.get("requisitionDescription"))
            if text:
                return text
        if host.endswith("myworkdayjobs.com"):
            if parts and re.match(r"^[a-z]{2}-[A-Z]{2}$", parts[0]):
                parts = parts[1:]
            if len(parts) >= 3:
                j = json.loads(_api(f"https://{u.netloc}/wday/cxs/{host.split('.')[0]}/{'/'.join(parts)}", {"Accept": "application/json"}))
                if not j.get("jobPostingInfo"):
                    raise PostingClosed("Workday has no posting")
                info = j["jobPostingInfo"]
                if info.get("canApply") is False or info.get("postingAvailable") is False:
                    raise PostingClosed("Workday says applications are closed")
                text = strip_html(info.get("jobDescription", ""))
                end = (info.get("endDate") or "")[:10]  # Workday's own "posting ends" date, when the employer set one
                return text + (f" Application deadline: {end}." if re.match(r"^20\d\d-\d\d-\d\d$", end) else "")
        if re.match(r"^(job-boards|boards)(\.eu)?\.greenhouse\.io$", host) and len(parts) >= 3 and parts[1] == "jobs":
            b = _api(f"https://boards-api.greenhouse.io/v1/boards/{parts[0]}/jobs/{parts[2]}")
            return strip_html(html.unescape(json.loads(b).get("content", "")))
        if host.endswith(".eightfold.ai"):  # <tenant>.eightfold.ai/careers/job/<id> or /careers?pid=<id>
            q = urllib.parse.parse_qs(u.query)
            pid = (q.get("pid") or [""])[0] or (parts[2] if len(parts) >= 3 and parts[:2] == ["careers", "job"] else "")
            if pid.isdigit():
                tenant = host.split(".")[0]
                for api in (f"https://{u.netloc}/api/apply/v2/jobs/{pid}?domain={tenant}.com&hl=en",
                            f"https://{u.netloc}/api/pcsx/position_details?position_id={pid}&domain={tenant}.com&hl=en"):
                    try:
                        j = json.loads(_api(api, {"Accept": "application/json"}))
                    except Exception:
                        continue
                    d = j.get("data") if isinstance(j.get("data"), dict) else j
                    desc = d.get("job_description") or d.get("jobDescription") or ""
                    if desc:
                        loc = d.get("location") or ", ".join(d.get("locations") or [])
                        return " ".join(x for x in [d.get("name") or d.get("posting_name") or "", loc if isinstance(loc, str) else "", strip_html(html.unescape(desc))] if x)
        if host == "jobs.ashbyhq.com" and len(parts) >= 2:  # jobs.ashbyhq.com/<org>/<job id>[/application]
            job = next((j for j in _ashby_board(parts[0]) if str(j.get("id")) == parts[1]), None)
            if job is None:
                raise PostingClosed("Ashby board no longer lists it")
            comp = (job.get("compensation") or {}).get("compensationTierSummary") or ""
            return " ".join(x for x in [job.get("title", ""), job.get("location", ""), job.get("descriptionPlain") or strip_html(job.get("descriptionHtml", "")), comp] if x)
        m = re.search(r"/sites/([^/]+)/job/(\d+)", u.path)
        if (host.endswith("oraclecloud.com") or parts[:1] == ["hcmUI"]) and m:  # Oracle Recruiting Cloud (HCM), also under an employer's own address
            q = f"expand=all&onlyData=true&finder=ById;Id=%22{m.group(2)}%22,siteNumber={urllib.parse.quote(m.group(1))}"
            items = json.loads(_api(f"https://{u.netloc}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?{q}", {"Accept": "application/json"})).get("items") or []
            if not items:
                raise PostingClosed("Oracle has no posting")
            it = items[0]
            return " ".join(strip_html(it.get(k) or "") for k in ("Title", "ExternalDescriptionStr", "ExternalResponsibilitiesStr", "ExternalQualificationsStr", "CorporateDescriptionStr"))
        if host.endswith(".bamboohr.com") and len(parts) >= 2 and parts[0] == "careers":
            j = json.loads(_api(f"https://{u.netloc}/careers/{parts[1]}/detail", {"Accept": "application/json"}))
            op = ((j.get("result") or {}).get("jobOpening")) or {}
            if not op:
                raise PostingClosed("BambooHR has no posting")
            return " ".join([op.get("jobOpeningName") or "", strip_html(op.get("description") or "")])
        if host == "apply.workable.com" and len(parts) >= 3 and parts[1] == "j":
            j = json.loads(_api(f"https://apply.workable.com/api/v2/accounts/{parts[0]}/jobs/{parts[2]}", {"Accept": "application/json"}))
            return " ".join(strip_html(j.get(k) or "") for k in ("title", "description", "requirements", "benefits"))
        if host == "jobs.lever.co" and len(parts) >= 2:
            j = json.loads(_api(f"https://api.lever.co/v0/postings/{parts[0]}/{parts[1]}"))
            return " ".join([j.get("descriptionPlain", ""), *[strip_html(x.get("content", "")) for x in j.get("lists", [])], j.get("additionalPlain", "")])
    except PostingClosed:
        raise
    except Exception as e:
        busy = e if passing(e) else None
    try:
        with _slot(url):
            _, _, b = http_get(url, {"Accept": "text/html"}, timeout=15, public_only=True)
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            raise PostingClosed(f"HTTP {e.code}")
        raise
    page = b.decode("utf-8", "replace")
    text = strip_html(page)[:80000]
    # iCIMS career sites (jobs.<company>.com/jobs/<id>?icims=1) show the posting inside an iframe: read the iframe.
    m = re.search(r'<iframe[^>]+id=["\']icims_content_iframe["\'][^>]+src=["\']([^"\']+)', page) or re.search(r'src=["\'](https?://[^"\']*icims\.com/jobs/[^"\']+)', page)
    if m and posting_junk(text):
        src = html.unescape(m.group(1))
        src = src if "in_iframe=1" in src else src + ("&" if "?" in src else "?") + "in_iframe=1"
        try:
            with _slot(src):
                _, _, b2 = http_get(src, {"Accept": "text/html"}, timeout=15, public_only=True)
            inner = strip_html(b2.decode("utf-8", "replace"))[:80000]
            if not posting_junk(inner):
                text = inner
        except Exception:
            pass
    if host.endswith(".ultipro.com") or host.endswith(".ukg.net"):  # UKG Pro: the page carries the job as data
        m = re.search(r"CandidateOpportunityDetail\(\s*", page)
        try:
            d = json.JSONDecoder().raw_decode(page[m.end():])[0] if m else {}
        except ValueError:
            d = {}
        if d.get("OpportunityIsClosed") is True:
            raise PostingClosed("UKG says the job is closed")
        own = as_posting(d.get("Title"), d.get("Description"))
        if own:
            return own
    # The job itself, from the site's own data: returned as it is. The "is it closed?" words below are for page text; a
    # description that says "we will close this posting when the position has been filled" is an open job.
    if posting_junk(text):
        own = job_ld(page)
        if own:
            return own
    gh = query.get("gh_jid") or ""
    if gh.isdigit() and posting_junk(text):  # a Greenhouse job shown inside the employer's own page
        m = re.search(r"greenhouse\.io/embed/job_(?:board|app)[^\"']*[?&]for=([\w-]+)", page)
        try:
            j = json.loads(_api(f"https://boards-api.greenhouse.io/v1/boards/{m.group(1) if m else re.sub(r'^(www|careers|jobs)[.]', '', host).split('.')[0]}/jobs/{gh}"))
            own = as_posting(j.get("title"), html.unescape(j.get("content") or ""))
            if own:
                return own
        except Exception as e:  # a wrong board name also answers 404: that says nothing about the job
            busy = busy or (e if passing(e) else None)
    if busy and posting_junk(text):
        raise busy
    # Closed-job pages are short; a long page that merely mentions "no longer available" somewhere is not.
    if len(text) < 12000 and says_closed(text):
        raise PostingClosed("Page says the job is closed")
    return text


# Words a job description uses and a careers site's menus and sign-up boxes do not ("intern", "skills" and
# "experience" appear on both, so they do not count).
JOB_WORDS = re.compile(r"\b(responsibilit\w*|qualifications?|requirements?|you will|you'll|what you('ll)? (do|bring|need|will)|about the (role|team|job|position)|minimum|preferred|pursuing|degree in|we are looking for|ideal candidate|job description|key duties|duties|nice to have|bonus points|must have|in this role|the role|internship program)\b", re.I)


def posting_junk(text, code_only=False):
    """Why a fetched page is not a job description, or "" when it reads like one. Some career sites (Eightfold, Phenom)
    send their theme settings or style sheets as the page, and that must never pass for the posting.
    code_only: only that test (for text already saved, which may be short after cleaning)."""
    t = (text or "").strip()
    if not t:
        return "no text"
    if len(t) < 200 and not code_only:
        return "almost no readable text"
    sample = t[:6000]
    code = sum(sample.count(c) for c in '{}";:') / len(sample)
    words = sample.split()
    prose = sum(1 for w in words if re.fullmatch(r"[A-Za-z][A-Za-z'’\-]*[.,;:!?)]?", w)) / max(1, len(words))
    if code > 0.06 or prose < 0.55:
        return "the page sent its site code, not the job description"
    if not code_only and not JOB_WORDS.search(t):
        return "no job description found on the page"
    return ""


# The site did not answer at all. That says nothing about the job: a hosting outage takes thousands of career sites down.
SITE_DOWN = re.compile(r"cannot resolve|timed out|refused|unreachable|reset by peer|HTTP Error 5\d\d|HTTP 5\d\d", re.I)


def passing(e):
    """A failure that may be gone in an hour (busy, down, timed out), as opposed to a page that cannot be read."""
    return getattr(e, "code", None) == 429 or bool(SITE_DOWN.search(str(e)))


READER = 4  # raise it when posting_text learns new sites or analyze_text new rules: every posting is read again at the next refresh


def analyze_text(url):
    today = now_local().date().isoformat()
    try:
        text = posting_text(url)
    except PostingClosed as e:
        return {"read": False, "closed": True, "why": str(e), "at": today}
    except Exception as e:
        return {"read": False, "error": str(e)[:120], "again": passing(e), "at": today}
    junk = posting_junk(text)
    if junk:
        return {"read": False, "error": "Posting text not readable: " + junk, "at": today}
    return {
        "read": True,
        "citizen": bool(CITIZEN.search(text)),
        "clearance": bool(CLEARANCE.search(text)),
        **sponsorship_signals(text),
        "skills": skills_in(text),
        "deadline": find_deadline(text),
        "yearRound": bool(YEAR_ROUND.search(text)),
        "undergrad": undergrad_text(text),
        "at": now_local().date().isoformat(),
    }


# ---------------------------------------------------------------- classification
HANDS_ON_HW = r"hardware|firmware|embedded|fpga|asic|silicon|electronic|high[- ]voltage"


def infer_track(title, category=""):
    t = title or ""
    if re.search(r"business intelligence|\bBI\b", t, re.I):
        return "BIE"
    if re.search(r"data engineer|analytics engineer|data platform|\betl\b|data infrastructure", t, re.I):
        return "DE"
    if re.search(r"\bquant(itative)?\b", t, re.I) or category == "Quant":
        return "Quant"
    if re.search(r"\bdata (?:science )?analy(?:st|tics)", t, re.I):
        return "DA"  # "Product Marketing Data Analyst": the job named last decides, not the department
    if re.search(r"product manag|program manag|project manag|product owner|\bdesign(er)?\b|\bUX\b", t, re.I):
        return "Other"
    if re.search(r"marketing", t, re.I) and not re.search(r"software (?:engineer|develop)", t, re.I):
        return "Other"
    if re.search(r"hardware|electrical|electronic|mechanical|manufactur|sensor|firmware|asic|fpga|silicon|analog|\bRF\b", t, re.I) and not re.search(r"software|data|machine learning|\bML\b", t, re.I):
        return "Other"
    if re.search(r"financ|accounting|audit|\btax\b|investment|equity research|credit", t, re.I) and not re.search(r"data|analytics", t, re.I):
        return "Other"
    if re.search(r"analyst|analytics|insights", t, re.I):
        return "DA"
    if re.search(r"data scien|decision scien|machine learning|reinforcement learning|\bML\b|\bAI\b|artificial intelligence|applied scien|research scien|deep learning|\bNLP\b|computer vision|\bLLM", t, re.I):
        return "DS"
    if re.search(r"software (?:engineer|develop)|application develop", t, re.I) and not re.search(HANDS_ON_HW, t, re.I):
        return "SWE"  # "Software Engineer, Manufacturing Systems": software, whatever the industry
    if re.search(r"data cent(?:er|re) (?:infrastructure|facilit|operations|technician)|critical facilit|facilities engineer|failure analysis|reliability (?:stress|test|lab)|stress lab|test integration|hardware|electrical|electronic|mechanical|manufactur|civil|chemical|firmware|\bRF\b|asic|fpga|verification|silicon|analog|power systems|\bsales\b|trader|trading|\bUX\b|supply chain|human resources|legal|nurs|clinical|biomedical|process engineer|quality engineer|test engineer|optic(?:al|s) engineer|photonic|device engineer|component engineer|\bLV architecture|low[- ]voltage|high[- ]voltage|special projects engineer", t, re.I):
        return "Other"
    if re.search(r"software|developer|\bSWE\b|back-?end|front-?end|full[- ]?stack|platform|cloud|devops|\bSRE\b|site reliability|mobile|\biOS\b|android|\bweb\b|engineer", t, re.I):
        return "SWE"
    if re.search(r"\bdata\b", t, re.I) and not re.search(r"data cent|data entry", t, re.I):
        return "DA"  # "Data Intern", "Data Governance Intern"
    return "Other"


REGION_WORDS = {
    "canada": r"Canada|Ontario|Toronto|Vancouver|Montreal|Quebec|Waterloo|\bON\b|\bBC\b",
    "europe": r"UK|United Kingdom|London|England|Ireland|Dublin|Germany|Berlin|Munich|France|Paris|Netherlands|Amsterdam|Spain|Madrid|Poland|Warsaw|Switzerland|Zurich|Sweden|Stockholm|Denmark|Copenhagen|Italy|Milan|Europe",
    "japan": r"Japan|Tokyo|Osaka|Kyoto|Yokohama",
    "taiwan": r"Taiwan|Taipei|Hsinchu|Taichung|Kaohsiung",
}


STATE_NAMES = {"al": "alabama", "ak": "alaska", "az": "arizona", "ar": "arkansas", "ca": "california", "co": "colorado", "ct": "connecticut", "de": "delaware", "dc": "district of columbia", "fl": "florida", "ga": "georgia", "hi": "hawaii", "id": "idaho", "il": "illinois", "in": "indiana", "ia": "iowa", "ks": "kansas", "ky": "kentucky", "la": "louisiana", "me": "maine", "md": "maryland", "ma": "massachusetts", "mi": "michigan", "mn": "minnesota", "ms": "mississippi", "mo": "missouri", "mt": "montana", "ne": "nebraska", "nv": "nevada", "nh": "new hampshire", "nj": "new jersey", "nm": "new mexico", "ny": "new york", "nc": "north carolina", "nd": "north dakota", "oh": "ohio", "ok": "oklahoma", "or": "oregon", "pa": "pennsylvania", "ri": "rhode island", "sc": "south carolina", "sd": "south dakota", "tn": "tennessee", "tx": "texas", "ut": "utah", "vt": "vermont", "va": "virginia", "wa": "washington", "wv": "west virginia", "wi": "wisconsin", "wy": "wyoming"}


def place_hit(place, loc):
    """Does a preferred place fit this location? Whole words only: "CA" is not in "Chicago". Same rule as placeHit in web/core.js."""
    p, raw = str(place or "").lower().strip(), str(loc or "").strip()
    x = raw.lower()
    if not p:
        return False
    if p in STATE_NAMES:
        P = p.upper()
        return bool(re.search(r",\s*" + p + r"(?![a-z0-9])", x) or re.search("^" + P + r"(?![A-Za-z0-9])|[\s/-]" + P + r"\Z", raw)
                    or re.search("(^|[^a-z])" + STATE_NAMES[p] + r"(\Z|[^a-z])", x))
    return bool(re.search("(^|[^a-z0-9])" + re.escape(p) + r"(\Z|[^a-z0-9])", x))


def region_ok(locations, regions):
    """Is any location inside one of your regions (Profile → Regions)? No regions set: the United States."""
    regions = [str(r).lower() for r in (regions or []) if r] or ["united states"]
    locs = [l for l in (locations or []) if l]
    if not locs:
        return True
    if any(r.startswith("united states") or r in ("us", "usa") for r in regions) and is_us(locs):
        return True
    if "remote only" in regions and any(re.search(r"remote", l, re.I) for l in locs):
        return True
    for r in regions:
        pat = REGION_WORDS.get(r)
        if pat and any(re.search(pat, l) for l in locs):
            return True
    return False


KNOWN_DEGREES = {"Associate", "Bachelor's", "Master's", "PhD", "MBA"}


def filters_of(settings):
    """The gates the refresh applies, from your settings (the page copies Profile → What you are looking for into them)."""
    settings = settings or {}
    terms = settings.get("terms")
    terms = [t for t in (terms if isinstance(terms, list) else [terms] if isinstance(terms, str) else []) if t] or [TERM]
    levels = settings.get("degreeLevels")
    levels = set(levels) if isinstance(levels, list) and levels else {"Bachelor's", "Master's"}
    return {"terms": terms, "regions": settings.get("regions") or [], "degrees": levels, "citizen": settings.get("usCitizen") is True}


_MON = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
MONTH_RANGE = re.compile(rf"\b({_MON})\b\W*(?:20\d\d)?\W*(?:to|through|until)?\W*\b(?:{_MON})\b", re.I)
_SEASON = "spring|summer|fall|autumn|winter"
SEASON_YEAR = re.compile(rf"\b(?:{_SEASON})\b\W*20\d\d|\b20\d\d\W*(?:{_SEASON})\b", re.I)
SEASON_WORD = re.compile(rf"\b({_SEASON})\b", re.I)
SEASON_STARTS = {"spring": (1, 2, 3), "summer": (4, 5, 6, 7), "fall": (8, 9, 10), "winter": (11, 12, 1, 2)}
MONTHS_LONG = re.compile(r"(?<!\d)(\d{1,2})(?:\W{1,3}(?:to\W)?(\d{1,2}))?\W{0,3}months?\b", re.I)
YEAR_ROUND = re.compile(r"\byear[- ]round\s+(?:internship|intern\b|co-?op|program)|\bwork\s+year[- ]round\s+until\s+graduation|\bjr\.?\s+developer\s+program|\bjunior\s+developer\s+program", re.I)


def title_words(it):
    """The title and the last part of the link, as words: a career site often puts the dates only in the link."""
    path = urllib.parse.unquote(urllib.parse.urlsplit(it.get("url") or "").path)
    return (it.get("title") or it.get("role") or "") + " | " + re.sub(r"[-_/+]+", " ", path)


def wrong_dates(it, terms):
    """True when the title or link names dates that fit none of your terms ("Jan - June 2027" for Summer 2027).
    The feed tags one job with several terms, so its own label is not enough. Says nothing when no dates are named."""
    want = {("fall" if w.lower() == "autumn" else w.lower()) for t in terms for w in SEASON_WORD.findall(t)}
    if not want:
        return False
    text = title_words(it)
    named = {("fall" if w.lower() == "autumn" else w.lower()) for w in SEASON_WORD.findall(text)}
    if named & want:
        return False
    m = MONTH_RANGE.search(text)
    if m:
        start = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].index(m.group(1)[:3].lower()) + 1
        return not any(start in SEASON_STARTS[w] for w in want)
    return bool(SEASON_YEAR.search(text))  # a season with a year ("Winter 2027"): "Spring Boot" and "Silver Spring" are not dates


def months_long(it):
    """[shortest, longest] months the title or link states ("4-8 Months"), else None."""
    m = MONTHS_LONG.search(title_words(it))
    if not m:
        return None
    lo, hi = int(m.group(1)), int(m.group(2) or m.group(1))
    return [min(lo, hi), max(lo, hi)] if 1 <= lo <= 24 and 1 <= hi <= 24 else None


def is_us(locations):
    locs = [l for l in (locations or []) if l]
    if not locs:
        return True
    return any(US_STATE.search(l) or not NON_US.search(l) for l in locs)


def _num(x, default):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return default
    return v if math.isfinite(v) else default


def settings_of(s):
    s = s or {}
    return {
        "targets": s["targets"] if isinstance(s.get("targets"), list) else DEFAULT_TARGETS,
        "places": s["places"] if isinstance(s.get("places"), list) else DEFAULT_PLACES,
        "mySkills": s["mySkills"] if isinstance(s.get("mySkills"), list) else DEFAULT_MY_SKILLS,
        "workCountries": work_countries_of(s.get("workCountries")),
    }


# Titles only undergraduates can hold ("Sophomore Intern", a UK "Placement Student" year). Mirrors core.js UNDERGRAD_ONLY.
UNDERGRAD_ONLY = re.compile(r"\b(freshm[ae]n|sophomores?|undergrad(?:uate)?s? only|undergraduate (?:students?|interns?|internship)|placement (?:student|year)|industrial placement|year[- ]in[- ]industry|high school)\b", re.I)


# A description that is for undergraduates alone. Feeds often leave the level out ("Any"), and a Master's student is then
# shown jobs she cannot take. GRAD_LEVEL anywhere in the text means it is not for undergraduates alone.
UNDERGRAD_TEXT = re.compile(r"\b(?:must\s+be|you\s+are|open\s+to|available\s+to|seeking|for)\s+(?:an?\s+|current\s+|currently\s+enrolled\s+|full[- ]time\s+|enrolled\s+|rising\s+){0,3}undergraduate\b"
                            r"|\bcurrently\s+enrolled\s+(?:as\s+an?\s+|in\s+an?\s+|full[- ]time\s+(?:in|as)\s+an?\s+)?undergraduate\b"
                            r"|\brising\s+(?:college\s+)?(?:sophomores?|juniors?|seniors?)\b[^.]{0,40}\b(?:students?|seniors?)\b", re.I)
GRAD_LEVEL = re.compile(r"(?<!under)(?<!under-)(?<!under )\bgraduate(?:[- ]level|\s+(?:students?|degrees?|programs?|school|studies|coursework))|\bundergraduate\s*(?:,|/|or|and|&)\s*(?:a\s+)?graduate\b|\bmaster[’']?s\b|\bmasters\s+(?:degree|program|student)|\bph\.?\s?d\b|\bMBA\b|\bM\.?S\.?\s+(?:degree|in|or|student)|\badvanced\s+degree", re.I)


def undergrad_text(text):
    return bool(UNDERGRAD_TEXT.search(text or "")) and not GRAD_LEVEL.search(text or "")


def degrees_of(l):
    got = _degrees_listed(l)
    if not any(d in KNOWN_DEGREES for d in got) and UNDERGRAD_ONLY.search(l.get("role") or ""):
        return ["Bachelor's"]
    return got


def _degrees_listed(l):
    if isinstance(l.get("degrees"), list):
        return l["degrees"]
    s, out = l.get("degree") or "", []
    if re.search(r"\b(bs|ba|bachelor)", s, re.I):
        out.append("Bachelor's")
    if re.search(r"\b(ms|ma|master)", s, re.I):
        out.append("Master's")
    if re.search(r"\bphd\b|doctor", s, re.I):
        out.append("PhD")
    if re.search(r"\bmba\b", s, re.I):
        out.append("MBA")
    return out


def sponsor_of(l):
    if l.get("noSponsor") or l.get("sponsor") == "no":
        return "no"
    if l.get("friendly") or l.get("sponsor") == "yes":
        return "yes"
    return "unknown"


# Country of a job location (mirrors COUNTRIES / countryOf / foreignOnly in core.js, checked by tests/test_parity.py).
COUNTRIES = [
    ("United Kingdom", re.compile(r"\b(united kingdom|u\.?k\.?|england|scotland|wales|london|manchester|cambridge, uk|darlington)\b", re.I)),
    ("Canada", re.compile(r"\bcanada\b|toronto|vancouver|montr[eé]al|waterloo|markham|ottawa|calgary|winnipeg", re.I)),
    ("Ireland", re.compile(r"\bireland\b", re.I)), ("Germany", re.compile(r"\bgermany\b|berlin|munich|m[üu]nchen|frankfurt|hamburg", re.I)),
    ("France", re.compile(r"\bfrance\b|\bparis\b", re.I)), ("Netherlands", re.compile(r"netherlands|amsterdam|eindhoven|veldhoven", re.I)),
    ("Switzerland", re.compile(r"switzerland|z[üu]rich|geneva|lausanne", re.I)), ("Spain", re.compile(r"\bspain\b|madrid|barcelona", re.I)),
    ("Poland", re.compile(r"\bpoland\b|warsaw|krak[oó]w", re.I)), ("Sweden", re.compile(r"\bsweden\b|stockholm", re.I)),
    ("Denmark", re.compile(r"denmark|copenhagen", re.I)), ("Italy", re.compile(r"\bitaly\b|\bmilan\b|\brome\b", re.I)),
    ("Japan", re.compile(r"\bjapan\b|tokyo|osaka|kyoto|yokohama", re.I)), ("Taiwan", re.compile(r"taiwan|taipei|hsinchu|taichung|kaohsiung|tainan", re.I)),
    ("China", re.compile(r"\bchina\b|shanghai|beijing|shenzhen|hangzhou", re.I)), ("Hong Kong", re.compile(r"hong kong", re.I)),
    ("India", re.compile(r"\bindia\b|bangalore|bengaluru|hyderabad|pune|chennai|mumbai", re.I)), ("Singapore", re.compile(r"singapore", re.I)),
    ("South Korea", re.compile(r"\bkorea\b|seoul", re.I)), ("Israel", re.compile(r"israel|tel aviv|haifa", re.I)),
    ("Mexico", re.compile(r"\bmexico\b|guadalajara|monterrey", re.I)), ("Brazil", re.compile(r"brazil|s[aã]o paulo", re.I)),
    ("Australia", re.compile(r"australia|sydney|melbourne", re.I)),
]
CA_PROVINCE = re.compile(r",\s*(ON|BC|QC|AB|MB|NS|SK|NB|NL|PE)\b")
US_STATE_CODE = re.compile(r",\s*(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\b")
US_WORDS = re.compile(r"united states|\bu\.?s\.?a?\b|new mexico|remote\b(?!.*\b(uk|canada|india|europe|emea|apac)\b)", re.I)


def country_of(place):
    x = str(place or "")
    if CA_PROVINCE.search(x):
        return "Canada"
    if US_STATE_CODE.search(x) or re.search(r"new mexico", x, re.I):
        return "United States"
    for c, r in COUNTRIES:
        if r.search(x):
            return c
    return "United States" if US_WORDS.search(x) else None


def foreign_only(places):
    """All of a job's places are outside the U.S. (each naming its country): the countries, else None."""
    ps = [p for p in (places or []) if p]
    if not ps:
        return None
    cs = [country_of(p) for p in ps]
    if any(not c or c == "United States" for c in cs):
        return None
    return list(dict.fromkeys(cs))


def work_countries_of(v):
    items = v if isinstance(v, list) else re.split(r"[,;]", str(v or ""))
    return [str(x).strip().lower() for x in items if str(x).strip()]


def listing_is_internship(l):
    """Simplify's feed lists internships only; others count when the title says so. Mirrors core.js listingIsInternship."""
    return l.get("source") == "simplify" or bool(re.search(r"\bintern(ship)?s?\b|\bco-?op\b", str(l.get("role") or ""), re.I))


NAMED_SOFTWARE = re.compile(r"software|developer|\bSWE\b|back-?end|front-?end|full[- ]?stack|platform|cloud|devops|\bSRE\b|site reliability|mobile|\biOS\b|android|\bweb\b|\bUI\b|infrastructure|automation|\bdata\b", re.I)


def vague_role(l):
    """Only the word "engineer" points to software. Mirrors core.js vagueRole."""
    role = l.get("role") or ""
    return l.get("source") == "simplify" and l.get("category") != "Software" and not NAMED_SOFTWARE.search(role) and infer_track(role, l.get("category") or "") == "SWE"


def signals(l, settings=None):
    """What a listing says before anyone has read the posting closely: field, catalog skills, sponsorship and place. Facts,
    not points: the match itself is computed in one place, fit() in web/core.js. Mirrors signals() there."""
    s = settings_of(settings)
    found = l.get("skillsFound") if isinstance(l.get("skillsFound"), list) else []
    mine = set(s["mySkills"])
    sp = sponsor_of(l)
    no_sponsor = sp == "no"
    abroad = foreign_only(l.get("locations") if isinstance(l.get("locations"), list) and l.get("locations") else ([l["location"]] if l.get("location") else []))
    return {
        "track": infer_track(l.get("role"), l.get("category", "")) if l.get("source") == "simplify" or not l.get("track") else l["track"],  # as core.js trackOf
        "matched": [k for k in found if k in mine], "missing": [k for k in found if k not in mine],
        "noSponsor": no_sponsor, "hard": no_sponsor and (bool(l.get("optExcluded")) or not listing_is_internship(l)),
        "friendly": (not no_sponsor) and not abroad and (sp == "yes" or bool(l.get("friendly"))),
        "abroad": abroad, "permit": bool(abroad) and not any(c.lower() in s["workCountries"] for c in abroad),
    }


def record(it, posted, ana, h1b_n, lca=(None, None), levels=None, terms=None):
    """The listing as stored in listings.json: raw facts only, scored by core.js."""
    locs = list(it.get("locations") or [])
    friendly = bool((ana or {}).get("friendly")) or it.get("sponsorship") == "Offers Sponsorship"
    no_sponsor = bool((ana or {}).get("noSponsor")) or it.get("sponsorship") == "Does Not Offer Sponsorship"
    degrees = list(it.get("degrees") or [])
    if (ana or {}).get("undergrad") and not any(d in KNOWN_DEGREES for d in degrees):
        degrees = ["Bachelor's"]  # the feed names no level; the posting's own text does
    return {
        "id": "sx-" + it["id"], "sid": it["id"], "source": "simplify",
        "company": it.get("company_name", ""), "role": it.get("title", ""), "category": it.get("category", ""),
        "track": infer_track(it.get("title", ""), it.get("category", "")),
        "locations": locs, "location": "; ".join(locs[:3]) + (f" +{len(locs) - 3} more" if len(locs) > 3 else ""),
        "url": it.get("url", ""), "altUrls": list(it.get("altUrls") or []), "posted": posted.date().isoformat(),
        "term": next((t for t in (it.get("terms") or []) if t and (not terms or t in terms)), TERM),
        "months": months_long(it),
        "degrees": degrees,
        "degree": "/".join(d.replace("'s", "") for d in degrees) or "Any",
        "h1b": h1b_n, "lca": lca[0], "lcaAll": lca[1], "lcaLevels": levels, "friendly": friendly and not no_sponsor, "noSponsor": no_sponsor,
        "optExcluded": bool((ana or {}).get("optExcluded")),
        "textRead": bool(ana and ana.get("read")),
        # Failed reads today. Below 3 the next refresh tries again and the app says so; 3 means it needs the text pasted.
        "textTries": 0 if not ana or ana.get("read") else int(ana.get("tries") or 0) if ana.get("again") else 3,
        "skillsFound": list((ana or {}).get("skills") or []),
        "deadline": (ana or {}).get("deadline") or "",
    }


def upgrade_listing(l):
    """Convert a listing stored by an older version (pre-computed v, flags, skills) to raw facts."""
    if "skillsFound" in l:
        return l
    l = dict(l)
    sk = l.pop("skills", None) or {}
    l["skillsFound"] = list(sk.get("matched") or []) + list(sk.get("missing") or [])
    flags = l.pop("flags", None) or []
    l["noSponsor"] = "No sponsorship" in flags or l.get("sponsor") == "no"
    l["friendly"] = ("CPT/OPT friendly" in flags or l.get("sponsor") == "yes") and not l["noSponsor"]
    if not l.get("locations"):
        l["locations"] = [x for x in re.split(r";\s*", re.sub(r"\s*\+\d+ more$", "", l.get("location") or "")) if x]
    if "degrees" not in l:
        l["degrees"] = degrees_of(l)
    for k in ("v", "penalty"):
        l.pop(k, None)
    return l


# ---------------------------------------------------------------- refresh
def refresh(user, listings_state=None, log=print, progress=None):
    """Download, gate, read and describe listings. Reads your data but never changes it.
    Returns data for apply()."""
    user = user or {}
    listings_state = listings_state or {}
    settings = user.get("settings") or {}
    window = int(_num(settings.get("windowDays"), 10) or 10)
    progress = progress or (lambda step, done=0, total=0: None)
    progress("Downloading the feed")
    feed_meta = {}
    feed = load_feed(log, feed_meta)
    progress("Filtering listings")
    h1b = H1B(log)
    lca = LCA(log)
    now = now_local()
    excluded = {}
    degree_hidden = []  # kept so the page can show what the degree gate left out, for a spot check

    def drop(reason):
        excluded[reason] = excluded.get(reason, 0) + 1

    flt = filters_of(settings)
    pre = []
    for it in feed:
        if not it.get("active") or not it.get("is_visible", True):
            continue
        if not set(flt["terms"]) & set(it.get("terms") or []):
            drop("Not " + " / ".join(flt["terms"]))
            continue
        if wrong_dates(it, flt["terms"]):
            drop("Dates outside " + " / ".join(flt["terms"]))
            continue
        if YEAR_ROUND.search(title_words(it)):
            drop("Year-round program")
            continue
        posted = dt.datetime.fromtimestamp(it.get("date_posted") or 0).astimezone()
        if (now - posted).days > window:
            continue  # outside the window: not counted as excluded
        if not region_ok(it.get("locations"), flt["regions"]):
            drop("Outside the US" if not flt["regions"] else "Outside your regions")
            continue
        # Only real degree levels count: a tag like "Incomplete" (degree unknown) never hides a listing.
        degrees = [d for d in (it.get("degrees") or []) if d in KNOWN_DEGREES]
        if not degrees and UNDERGRAD_ONLY.search(it.get("title") or ""):
            degrees = ["Bachelor's"]  # "Sophomore Intern", "Placement Student": undergraduates only
        if degrees and not (flt["degrees"] & set(degrees)):
            degree_hidden.append({"company": it.get("company_name") or "", "role": it.get("title") or "", "url": it.get("url") or "", "degrees": list(degrees),
                                  "posted": posted.date().isoformat(), "location": (it.get("locations") or [""])[0]})
            drop("Bachelor's only" if set(degrees) <= {"Bachelor's", "Associate"} else "PhD/MBA only" if set(degrees) <= {"PhD", "MBA"} else "Degree level not yours")
            continue
        if not flt["citizen"] and (it.get("sponsorship") == "U.S. Citizenship is Required" or re.search(r"clearance|u\.?s\.? citizen", it.get("title", ""), re.I)):
            drop("Citizenship or clearance required")
            continue
        if infer_track(it.get("title", ""), it.get("category", "")) == "Other":
            drop("Not a target field")
            continue
        pre.append((it, posted))

    # The feed lists one entry per location; merge entries with the same company and title.
    groups = {}
    for it, posted in sorted(pre, key=lambda x: x[1], reverse=True):
        k = norm_company(it.get("company_name")) + "|" + norm_strict(it.get("title"))
        if k in groups and not same_req(groups[k][0].get("url"), it.get("url")):
            k = k + "|" + it["id"]  # same title, different requisition: keep both
        if k in groups:
            g = groups[k][0]
            g["locations"] = list(dict.fromkeys((g.get("locations") or []) + (it.get("locations") or [])))
            if it.get("url") and url_key(it.get("url")) != url_key(g.get("url")):
                g["altUrls"] = list(dict.fromkeys((g.get("altUrls") or []) + [it["url"]]))
        else:
            first = dict(it)
            first["locations"] = list(it.get("locations") or [])
            groups[k] = (first, posted)
    pre = list(groups.values())

    cache_path = os.path.join(CACHE, "postings.json")
    cache = _read_json(cache_path) or {}
    today = now.date().isoformat()
    # New postings first, then a once-a-day recheck so closed postings drop out.
    new = [it for it, _ in pre if it["id"] not in cache]
    stale = [it for it, _ in pre if it["id"] in cache and (cache[it["id"]].get("at") or "") < today]
    # A read that failed for a passing reason (429, timeout) is tried again on the next refresh, up to 3 times a day.
    # A page that cannot be read is not: it waits for the daily recheck, or for a newer READER.
    retry = [it for it, _ in pre if it["id"] in cache and cache[it["id"]].get("at") == today
             and (cache[it["id"]].get("reader") != READER
                  or (not cache[it["id"]].get("read") and not cache[it["id"]].get("closed") and cache[it["id"]].get("again") and (cache[it["id"]].get("tries") or 1) < 3))]
    stale += retry
    todo = (new + stale)[:MAX_TEXT_READS]
    if todo:
        progress("Reading postings", 0, len(todo))
        with ThreadPoolExecutor(max_workers=8) as ex:
            for n, (it, res) in enumerate(zip(todo, ex.map(lambda x: analyze_text(x.get("url", "")), todo)), 1):
                progress("Reading postings", n, len(todo))
                old = cache.get(it["id"])
                res["reader"] = READER  # an earlier read kept below stays marked as older, so it is read again
                # Keep what an earlier read learned if today's recheck could not read the page.
                if old and old.get("read") and not res.get("read") and not res.get("closed"):
                    old["at"] = res["at"]
                    res = old
                if not res.get("read") and not res.get("closed"):
                    res["tries"] = ((old or {}).get("tries") or 0) + 1 if (old or {}).get("at") == res.get("at") else 1
                cache[it["id"]] = res
    keep_ids = {it["id"] for it, _ in pre}
    cache = {k: v for k, v in cache.items() if k in keep_ids}
    _write_json(cache_path, cache)

    out, read = [], 0
    for it, posted in pre:
        ana = cache.get(it["id"])
        if ana and ana.get("closed"):
            drop("Posting closed")
            continue
        if ana and ana.get("deadline") and ana["deadline"] < today:
            drop("Deadline passed")
            continue
        if ana and ana.get("read"):
            read += 1
            if ana.get("yearRound"):
                drop("Year-round program")
                continue
            if not flt["citizen"] and (ana.get("citizen") or ana.get("clearance")):
                drop("Citizenship or clearance required")
                continue
        rec = record(it, posted, ana, h1b.lookup(it.get("company_name")), lca.lookup_both(it.get("company_name")), lca.lookup_levels(it.get("company_name")), flt["terms"])
        if getattr(h1b, "last_how", None) == "approx":
            rec["h1bApprox"] = True  # matched on a shortened name: shown as approximate
        if rec["lca"] is not None and lca.last_how == "approx":
            rec["lcaApprox"] = True
        out.append(rec)

    # Saved (not yet applied) applications: is the posting still open? Checked once a day.
    inactive = {url_key(it.get("url")) for it in feed if not it.get("active")} - {""}
    active = {url_key(it.get("url")) for it in feed if it.get("active")} - {""}
    live = dict(listings_state.get("liveChecked") or {})
    saved = [a for a in user.get("apps") or [] if a.get("status") == "saved" and url_key(a.get("url")) and not a.get("keepOpen")]
    closures, to_check = [], []
    for a in saved:
        k = url_key(a["url"])
        if k in inactive and k not in active:
            closures.append({"id": a["id"], "company": a.get("company", ""), "why": "Marked closed on SimplifyJobs", "day": today})
        elif (live.get(a["id"]) or "") < today:
            to_check.append(a)
    deadlines = dict(listings_state.get("savedDeadlines") or {})
    was_down, down = listings_state.get("linkDown") or {}, {}
    online = not feed_meta.get("usingCache")  # the lists were read, so a site that does not answer is that site's problem
    if to_check:
        progress("Checking saved applications", 0, len(to_check))
        with ThreadPoolExecutor(max_workers=8) as ex:
            for a, res in zip(to_check, ex.map(lambda x: analyze_text(x["url"]), to_check)):
                if online and SITE_DOWN.search(res.get("error") or ""):
                    down[a["id"]] = {"since": (was_down.get(a["id"]) or {}).get("since") or today, "host": urllib.parse.urlsplit(a["url"]).hostname or ""}
                    continue  # not checked: try again at the next refresh, so it is noticed when the site is back
                live[a["id"]] = today
                if res.get("closed"):
                    closures.append({"id": a["id"], "company": a.get("company", ""), "why": res.get("why") or "Posting closed", "day": today})
                elif res.get("deadline"):
                    deadlines[a["id"]] = res["deadline"]
    for a in saved:  # a saved application whose deadline (found in the posting or entered by you) has passed
        d = a.get("deadline") or deadlines.get(a["id"]) or ""
        if d and d < today and not any(c["id"] == a["id"] for c in closures):
            closures.append({"id": a["id"], "company": a.get("company", ""), "why": f"deadline {d} passed", "day": today})
    app_ids = {a.get("id") for a in user.get("apps") or []}
    live = {k: v for k, v in live.items() if k in app_ids}
    deadlines = {k: v for k, v in deadlines.items() if k in app_ids}

    info = {"at": now.isoformat(timespec="seconds"), "feed": len(feed), "window": window,
            "excluded": excluded, "textRead": read, "h1b": h1b_label() if h1b.counts else None, "lca": lca_meta().get("label") if lca.counts else None, "error": None,
            "usingCache": bool(feed_meta.get("usingCache"))}
    info["deadlines"] = sum(1 for l in out if l["deadline"])
    degree_hidden.sort(key=lambda x: x["posted"], reverse=True)
    return {"listings": out, "fetch": info, "closures": closures, "liveChecked": live, "savedDeadlines": deadlines, "linkDown": down, "degreeHidden": degree_hidden[:200]}


def tracked_keys(user):
    """Links of tracked applications, plus strict company|title keys (season and year kept)."""
    apps = (user or {}).get("apps") or []
    keys = {url_key(a.get("url")) for a in apps} | {"s:" + strict_key(a) for a in apps}
    keys.discard("")
    return keys


def _tracked_by_title_only(user):
    return {"s:" + strict_key(a) for a in (user or {}).get("apps") or [] if not url_key(a.get("url"))}


def apply(user, listings_state, result):
    """Build the new listings.json content from a refresh result. Does not modify `user`."""
    listings_state = listings_state or {}
    tracked = tracked_keys(user)
    title_only = _tracked_by_title_only(user)
    dismissed = set((user or {}).get("dismissed") or [])
    previous = {l.get("id") for l in listings_state.get("listings") or []}
    info = dict(result["fetch"])
    excluded = dict(info.get("excluded") or {})
    fresh = []
    for l in result["listings"]:
        k = listing_key(l)
        has_url = bool(url_key(l.get("url")))
        alt = "k:" + norm_text(l["company"]) + "|" + norm_text(l["role"])
        strict = "s:" + strict_key(l)
        if k in dismissed or (not has_url and alt in dismissed):
            excluded["Dismissed"] = excluded.get("Dismissed", 0) + 1
            continue
        # A link match, or the same title (season and year included) when one side has no link to compare.
        if k in tracked or strict in title_only or (not has_url and strict in tracked):
            excluded["Already tracking"] = excluded.get("Already tracking", 0) + 1
            continue
        l["isNew"] = bool(previous) and l["id"] not in previous
        fresh.append(l)
    fresh_ids = {l["id"] for l in fresh}
    info["removed"] = sum(1 for l in listings_state.get("listings") or [] if l.get("id") not in fresh_ids
                          and listing_key(l) not in tracked and listing_key(l) not in dismissed)
    info["excluded"] = excluded
    info["matched"] = len(fresh)
    info["new"] = sum(1 for l in fresh if l["isNew"])
    info["savedClosed"] = [c["company"] for c in result.get("closures") or []]
    return {
        "lrev": int(listings_state.get("lrev", 0) or 0) + 1,
        "listings": fresh,
        "fetch": info,
        "closures": result.get("closures") or [],
        "liveChecked": result.get("liveChecked") or {},
        # Deadlines found in the postings of saved applications; the page fills an empty deadline, never overwrites yours.
        "savedDeadlines": result.get("savedDeadlines") or {},
        "linkDown": result.get("linkDown") or {},
        "degreeHidden": result.get("degreeHidden") or [],  # left out for degree level; shown on request for a spot check
    }


def failed(listings_state, error):
    """listings.json content after a refresh that failed: keep the listings, record the error."""
    out = dict(listings_state or {})
    info = dict(out.get("fetch") or {})
    info.update({"error": str(error)[:300], "at": now_local().isoformat(timespec="seconds")})
    out["fetch"] = info
    out["closures"] = []
    out["lrev"] = int(out.get("lrev", 0) or 0) + 1
    return out


if __name__ == "__main__":
    import sys
    data = os.path.join(ROOT, "data")
    user = _read_json(os.path.join(data, "tracker.json")) or {}
    with refresh_lock(data) as got:
        if not got:
            sys.exit("A refresh is already running (the tracker server is refreshing). Try again in a minute.")
        res = refresh(user, _read_json(os.path.join(data, "listings.json")) or {}, log=lambda m: print(m, file=sys.stderr))
    print(json.dumps(res["fetch"], indent=2))
    print("kept:", len(res["listings"]))
    st = user.get("settings") or {}
    for l in sorted(res["listings"], key=lambda x: x.get("posted") or "", reverse=True)[:25]:
        c = signals(l, st)
        print(f"{l.get('posted', ''):10s}  {c['track']:5s} {l['company'][:22]:22s} {l['role'][:46]:46s} h1b={l['h1b']} sk={len(c['matched'])}/{len(l['skillsFound'])}")
