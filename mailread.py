"""One email, read by rules: what it says about an application, and which application it is about.

The Chrome extension sends the message you have open. Nothing here is stored or sent to Claude. The answer is a
suggestion with the sentence it came from. "sure" is set only when the employer itself wrote, exactly one application
fits, and the stage moves that application on; with "Update from email" on, the extension then applies it, with Undo.
"""
import datetime as dt
import re

import clips
import fetcher

# "If you are not selected, we will..." and "due to the volume we unfortunately cannot reply" say nothing about you.
CONDITIONAL = re.compile(r"\bif\s+(?:you(?:r|'re|\s+are)?|we|selected|there)\b|\bwhether or not\b|\bshould you\b|\bmay (?:be|also be) (?:asked|invited|contacted)\b"
                         r"|\b(?:volume|number) of applica|\bunable to (?:respond|reply)|\bcannot (?:respond|reply)|\bnext steps? (?:may|might|could)\b|\bonly (?:those|candidates)\b", re.I)
RULES = (
    ("rejected", re.compile(
        r"\b(?:not|won['’]t) (?:to |be |going to be )?(?:mov(?:e|ing)|proceed(?:ing)?|progress(?:ing)?|continu(?:e|ing)|advanc(?:e|ing))\b|\b(?:decided|chosen|elected) (?:not )?to (?:move|proceed|pursue|continue|go)\b[^.]{0,40}\b(?:other|another|different) (?:candidate|applicant)"
        r"|\b(?:pursue|selected|move forward with|proceed with|focus on|considering) (?:other|another) (?:candidate|applicant)|\bother (?:candidates|applicants) (?:whose|who|that)\b|\b(?:mov(?:e|ing)|proceed(?:ing)?|pursu(?:e|ing)|go(?:ing)?)\b[^.]{0,30}\bcandidates (?:whose|who|that)\b"
        r"|\b(?:have|has|were|was|are|been)(?:\s+not|n['’]t) (?:been )?(?:selected|met the|chosen|successful)|\bno longer (?:under consideration|being considered|considering)|\bnot (?:been )?selected\b|\bunable to offer you\b"
        r"|\b(?:position|role|requisition|opening) (?:has been|was|is now|is) (?:filled|closed|cancell?ed)|\bnot (?:a|the right) (?:fit|match)\b|\bwill not be (?:considered|moving|proceeding|extending)|\bregret to inform", re.I)),
    ("offer", re.compile(r"\b(?:pleased|excited|happy|delighted|thrilled) to (?:offer you|extend)|\b(?:your|an|the) offer letter\b|\bextend(?:ing)? (?:you )?an offer\b|\boffer of (?:employment|internship)\b", re.I)),
    ("oa", re.compile(r"\b(?:online|coding|technical|skills?|programming|cognitive|candidate|hiring|virtual job) (?:assessment|challenge|test|tryout)\b|\b(?:complete|take|start|finish|begin)\b[^.]{0,40}\b(?:assessment|challenge|questionnaire)\b"
                      r"|\b(?:hackerrank|codesignal|codility|hirevue|testgorilla|pymetrics|coderpad|byteboard|hackerearth|karat)\b|\btake[- ]home\b", re.I)),
    ("interview", re.compile(r"\b(?:schedule|set up|arrange|book|invit\w+)\b[^.]{0,60}\b(?:interview|phone screen|call|conversation|chat)\b|\binterview (?:invitation|confirmation|details|scheduled)\b|\b(?:your|share|provide|send)\b[^.]{0,25}\bavailability\b"
                             r"|\blike to (?:speak|talk|chat|meet) with you\b|\bmove (?:you )?(?:forward )?to the (?:next|first|final) (?:round|stage)\b", re.I)),
    ("applied", re.compile(r"\b(?:thank you|thanks) for (?:applying|your application|submitting|taking the time to (?:apply|submit))|\b(?:received|submitted) your application\b|\bapplication (?:has been |was |is )?(?:successfully )?(?:received|submitted)\b"
                           r"|\bappreciate you taking the time to apply\b|\bthank you for your interest in the\b", re.I)),
)
ORDER = ("saved", "applied", "oa", "interview", "offer")
OPEN = ("saved", "applied", "oa", "interview")
DUE = re.compile(r"\b(?:complete[d]?|due|submit(?:ted)?|finish(?:ed)?|expires?|deadline|by|before|until|no later than)\b[^.\n]{0,60}?" + fetcher.DATE_PAT, re.I)
WITHIN = re.compile(r"\bwithin (?:the next )?(\d{1,2}|two|three|five|seven|ten|fourteen) (?:calendar |business )?(day|hour|week)s?\b", re.I)
WORDNUM = {"two": 2, "three": 3, "five": 5, "seven": 7, "ten": 10, "fourteen": 14}
ROLE = (
    re.compile(r"\b(?:applying|applied|application|applications|interest|interested|consideration|considered|candidacy)\b[^.\n]{0,45}?\b(?:for|in|to)\s+(?:the |our |a |an )?(?:position|role|job|opening) (?:of|as|for)\s+(?P<r>[^\n.;!?]{4,140})", re.I),
    re.compile(r"\b(?:applying|applied|application|applications|interest|interested|consideration|considered|candidacy)\b[^.\n]{0,45}?\b(?:for|in|to)\s+(?:the |our |a |an )(?P<r>[^\n.;!?]{4,140}?)\s+(?:position|role|job|opening|opportunity|internship program)\b", re.I),
    re.compile(r"\bapplication (?:for|to)\s+(?:the |our )?(?P<r>[^\n.;!?]{4,140})", re.I),
    re.compile(r"\bapplication (?:update|status|received|confirmation)\s*[:|-]\s*(?P<r>[^\n;!?]{4,140})", re.I),
)
ROLE_END = re.compile(r"\s*(?:[,(]?\s*(?i:job|req(?:uisition)?)\s*(?i:number|id|#|no\.?).*|,?\s*\(?\b(?:R|JR|REQ)?-?\d{5,}\b\)?.*|\s+(?:at|with|here at)\s+[A-Z].*|\s+(?:and|but|we|which|has|was|is)\s.*)$")
JOBLIKE = re.compile(r"\bintern(?:ship)?\b|\bco-?op\b|engineer|developer|analyst|scientist|research|data|software|program", re.I)


def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", re.sub(r"[ \t\u200b\ufeff\u034f\xad]+", " ", text or "")) if s.strip()]


def classify(subject, text):
    """(stage, sentence): the first rule in RULES that a plain statement meets. ("", "") when none does."""
    body = sentences(text)
    for stage, rx in RULES:
        for s in ([subject.strip()] if subject else []) + body:
            if rx.search(s) and not CONDITIONAL.search(s):
                return stage, s[:220]
    return "", ""


def due_date(text, today):
    """The day an assessment is due, when the email states one."""
    for s in sentences(text):
        m = DUE.search(s)
        d = m and fetcher.parse_date(m.group("date"), today)
        if d and today <= d <= today + dt.timedelta(days=90):
            return d.isoformat()
        m = WITHIN.search(s)
        if m:
            n = WORDNUM.get(m[1].lower()) or int(m[1])
            u = m[2].lower()
            return (today + dt.timedelta(days=n * 7 if u == "week" else n // 24 if u == "hour" else n)).isoformat()
    return ""


def role_in(subject, text):
    """The job title the email names, or ""."""
    for src in [subject or ""] + sentences(text)[:14]:
        for rx in ROLE:
            m = rx.search(src)
            if m:
                r = ROLE_END.sub("", m.group("r")).strip(" ,-–:\"'“”")
                if 3 < len(r) <= 120 and JOBLIKE.search(r):
                    return r
    return ""


def _words(s):
    return " " + re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip() + " "


def _company_in(company, hay, sender):
    """Is this employer the one writing? Its name as whole words in the email, or as part of the sender's address."""
    core = re.sub(r"\s+", " ", clips.CO_SUFFIX.sub(" ", re.sub(r"\([^)]*\)", " ", company or ""))).strip()
    w, k = _words(core), clips.co_key(company)
    if len(w.strip()) >= 2 and w in hay:
        return True
    return len(k) >= 5 and k in re.sub(r"[^a-z0-9]", "", sender.lower())


FREEMAIL = re.compile(r"@(?:gmail|googlemail|yahoo|outlook|hotmail|live|icloud|me|aol|proton(?:mail)?|qq|163)\.|@[\w.-]*\.edu\b", re.I)


# Application systems write for the employer from their own address (amfam@myworkday.com), often with no name shown.
ATS_MAIL = re.compile(r"@(?:[\w-]+\.)*(?:myworkday|myworkdayjobs|greenhouse|greenhouse-mail|lever|ashbyhq|icims|smartrecruiters|jobvite|workablemail|workable|successfactors|avature|eightfold|oraclecloud|taleo|brassring|bamboohr|breezy|applytojob|rippling|ultipro|paylocity)\.(?:com|io|co|eu|net|ai|hr)$", re.I)


def _wrote(a, body):
    """The employer sent this: its name is in the sender's name or address, or its application system sent it and the
    subject or the first lines name the employer. A personal address never counts."""
    addr = str(body.get("from") or "").strip()
    if "@" not in addr or FREEMAIL.search(addr):
        return False
    if _company_in(a.get("company"), _words(body.get("fromName")), f"{body.get('fromName') or ''} {addr}"):
        return True
    first = " ".join(sentences(str(body.get("text") or "")[:3000])[:6])
    return bool(ATS_MAIL.search(addr)) and _company_in(a.get("company"), _words(f"{body.get('subject') or ''} {first}"), "")


def _ids(s):
    return set(re.findall(r"\d{5,}", s or ""))


def _row(a, stage):
    hist = a.get("history") or []
    applied = next((h.get("d") for h in hist if h.get("s") == "applied"), "") or a.get("applied") or ""
    return {"id": a.get("id"), "company": a.get("company"), "role": a.get("role"), "status": a.get("status"), "applied": applied, "change": changes(a.get("status"), stage)}


def changes(now, stage):
    """Would this stage move the application? A confirmation never moves a job back, and the same stage is no news."""
    if not stage or now == stage:
        return False
    if stage in ORDER and now in ORDER:
        return ORDER.index(stage) > ORDER.index(now)
    return not (stage == "applied")  # a closed job can still be rejected or, rarely, reopened by an invitation


def read(state, body, today=None):
    """What the email says and which application it means.
    pick is set only when one application clearly fits: the same job number, or the only one at this company whose
    title agrees with the title in the email. Otherwise the person picks; why says what is unclear."""
    today = today or dt.date.today()
    subject, text = str(body.get("subject") or "")[:300], str(body.get("text") or "")[:30000]
    sender = f"{body.get('fromName') or ''} {body.get('from') or ''}"[:300]
    sent = clips._date(body.get("date")) or today.isoformat()
    stage, because = classify(subject, text)
    role = role_in(subject, text)
    hay = _words(f"{subject} {body.get('fromName') or ''} {text[:6000]}")
    apps = (state or {}).get("apps") or []
    ids = _ids(subject) | _ids(" ".join(sentences(text)[:14]))
    mine = [a for a in apps if _company_in(a.get("company"), hay, sender)]
    # A company named only in passing (a newsletter, a footer) loses to the one that is also the sender.
    from_sender = [a for a in mine if _company_in(a.get("company"), _words(f"{body.get('fromName') or ''} {subject}"), sender)]
    mine = from_sender or mine
    by_id = [a for a in apps if ids and ids & (_ids(a.get("url")) | _ids(a.get("notes")))]
    rw = clips.role_words(role)

    def fit(a):
        aw = clips.role_words(a.get("role"))
        return len(rw & aw) / max(1, len(rw | aw)) if rw else 0.0

    rows = sorted(by_id or mine, key=lambda a: (a.get("status") not in OPEN, -fit(a), a.get("company") or ""))[:8]
    pick, why = "", ""
    if len(by_id) == 1:
        pick = by_id[0]["id"]
    elif rows and rw:
        good = [a for a in rows if fit(a) >= 0.6]
        if len(good) == 1:
            pick = good[0]["id"]
        else:
            why = "several" if good else "other-role"
    elif rows:
        live = [a for a in rows if a.get("status") in OPEN]
        if len(live) == 1 and (from_sender or by_id) and len({clips.co_key(a.get("company")) for a in rows}) == 1:
            pick = live[0]["id"]
        else:
            why = "no-role" if from_sender else "passing"
    else:
        why = "not-tracked"
    shown = {a.get("id") for a in rows}
    chosen = next((a for a in rows if a.get("id") == pick), None)
    row = chosen and _row(chosen, stage)
    # An email older than the application itself is about an earlier one.
    sure = bool(row and stage and row["change"] and _wrote(chosen, body) and sent >= (row["applied"] or "0"))
    rest = [_row(a, stage) for a in apps if a.get("status") in OPEN and a.get("id") not in shown]
    return {"stage": stage, "because": because, "role": role, "date": sent, "due": due_date(text, dt.date.fromisoformat(sent)) if stage == "oa" else "",
            "pick": pick, "sure": sure, "why": why, "options": [_row(a, stage) for a in rows], "others": sorted(rest, key=lambda r: (r["company"] or "").lower())}
