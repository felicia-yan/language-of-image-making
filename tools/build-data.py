#!/usr/bin/env python3
"""
build-data.py — turn the three source CSVs in data/ into the JSON the
visualizations read.

    data/senses.csv            ->  data/senses.json
    data/ngrams.csv            ->  data/ngrams.json
    data/human or machine.csv  ->  data/agency.json

Run from anywhere:   python3 tools/build-data.py
"""

import csv
import json
import re
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

# ---------------------------------------------------------------- senses ----
# The piece colors senses by one of seven broad domains (the --cat-* tokens in
# styles.css). The CSV carries a USAS semantic field letter per sense; this is
# the map from that letter to our domain. Fields that do not belong to any of
# the seven (general/abstract, movement, psychological, emotional, time) stay
# unmapped, fall into "other", and render grey.
USAS_DOMAIN = {
    "C": "arts",      # Arts & Crafts
    # Entertainment, Sports & Games is its own field, not visual art: this is
    # where the theatre senses live (show "stage a drama", produce "bring a
    # performance before the public", tableau). Folding it into arts made
    # staging a play read as making a picture. A sense hand-tagged
    # art_related still counts as arts whatever its field says.
    "K": "stage",
    "Q": "language",  # Linguistic Actions, States & Processes
    # Science and technology are one category. Split, the line between
    # them fell in an arbitrary place — a bitmap is equipment and a scan
    # is a measurement — and the two read as one idea on the page anyway.
    "Y": "science",   # Science & Technology
    "N": "science",   # Numbers & Measurement
    "O": "science",   # Substances, Materials, Objects & Equipment
    "S": "society",   # Social Actions, States & Processes
    "G": "society",   # Govt. & The Public Domain
    "P": "society",   # Education
    "I": "trade",     # Money & Commerce
    # Body & environment: the lived world rather than the studied one.
    # The world we live in and the buildings we live in sit here with the
    # body and what it eats, not with the instruments and measurements.
    "B": "body",      # The Body & The Individual
    "L": "body",      # Life & Living Things
    "F": "body",      # Food & Farming
    "W": "body",      # The World & Our Environment
    "H": "body",      # Architecture, Buildings, Houses & The Home
}

# "other" is listed with the rest: it is a named category now, not a
# leftover, and the legend has to be able to say what the grey means
# The field NAME is the authority, not the letter. The letters came out of
# the automatic tagger; the names are where the hand re-coding was written,
# so where the two disagree the name is the corrected one and the letter is
# stale. Everything below keys off the letter, so a recognised name is read
# back to its letter first.
FIELD_BY_NAME = {
    "arts & crafts": "C",
    "entertainment, sports & games": "K",
    "linguistic actions, states & processes": "Q",
    "science & technology": "Y",
    "numbers & measurement": "N",
    "substances, materials, objects & equipment": "O",
    "social actions, states & processes": "S",
    "govt. & the public domain": "G",
    "education": "P",
    "money & commerce": "I",
    "the body & the individual": "B",
    "life & living things": "L",
    "food & farming": "F",
    "the world & our environment": "W",
    "architecture, buildings, houses & the home": "H",
    "general & abstract terms": "A",
    "movement, location, travel & transport": "M",
    "psychological actions, states & processes": "X",
    "emotional actions, states & processes": "E",
    "time": "T",
}


def usas_field(row):
    """The semantic field this sense belongs to, as a USAS letter."""
    name = " ".join((row.get("usas_field_name") or "").split()).lower()
    return FIELD_BY_NAME.get(name) or (row.get("usas_field") or "").strip()


DOMAINS = ["arts", "stage", "science", "language", "society", "trade",
           "body", "other"]


def truthy(v):
    return str(v).strip().lower() in ("true", "1", "yes")


def as_int(v):
    v = (v or "").strip()
    try:
        return int(float(v))
    except ValueError:
        return None


# an entry that says only that it has nothing to say. The note is worded
# a few ways — "no definition text given in the entry", "no definition
# text in the entry" — so match the part they share.
NO_DEF = re.compile(r"no definition text", re.I)


def build_senses():
    rows = list(csv.DictReader(open(DATA / "senses.csv", newline="", encoding="utf-8")))
    words = {}

    for r in rows:
        year = as_int(r.get("year_plot")) or as_int(r.get("year_first"))
        if year is None:
            continue
        term = r["term"].strip()
        # a sense flagged as art-related is inked as "arts" whatever its USAS
        # field says; otherwise fall back to the field map.
        domain = "arts" if truthy(r.get("art_related")) \
            else USAS_DOMAIN.get(usas_field(r), "other")

        # Some OED entries carry a grammatical label and nothing else —
        # "absol. or intransitive (no definition text given in the entry)".
        # There is no meaning to read there, so the square would be a mark
        # the reader can hover and learn nothing from. Leave them out.
        gloss = (r.get("definition") or "").strip()
        if not gloss or NO_DEF.search(gloss):
            continue
        w = words.setdefault(term, {"word": term, "senses": []})
        w["senses"].append({
            "id": int(r["sense_id"]),
            "year": year,
            "domain": domain,
            "gloss": gloss,
            "pos": (r.get("pos") or "").strip(),
            "current": truthy(r.get("is_current")),
        })
        first = as_int(r.get("word_first_year"))
        if first is not None:
            w["first"] = min(w.get("first", first), first)

    for w in words.values():
        w["senses"].sort(key=lambda s: (s["year"], s["id"]))
        w.setdefault("first", w["senses"][0]["year"])
        w["first"] = min(w["first"], w["senses"][0]["year"])
        w["count"] = len(w["senses"])

    out = {"domains": DOMAINS, "words": dict(sorted(words.items()))}
    write("senses.json", out)
    return out


# ---------------------------------------------------------------- ngrams ----
DECADE = 10


def build_ngrams():
    rows = csv.DictReader(open(DATA / "ngrams.csv", newline="", encoding="utf-8"))
    # noun -> verb -> decade -> [sum, n]
    acc = collections.defaultdict(lambda: collections.defaultdict(
        lambda: collections.defaultdict(lambda: [0.0, 0])))
    decades = set()

    for r in rows:
        year = as_int(r["year"])
        if year is None:
            continue
        dec = (year // DECADE) * DECADE
        decades.add(dec)
        cell = acc[r["object"].strip()][r["verb"].strip()][dec]
        cell[0] += float(r["frequency"] or 0)
        cell[1] += 1

    decades = sorted(decades)
    data = {}
    for noun, verbs in acc.items():
        series = []
        for verb, byDec in verbs.items():
            values = []
            for d in decades:
                s, n = byDec.get(d, (0.0, 0))
                values.append(s / n if n else 0.0)   # mean frequency in the decade
            series.append({"verb": verb, "values": values})
        # steadiest-first is not useful; rank by overall weight so the default
        # slice in each scene is the busy end of the table
        series.sort(key=lambda s: -sum(s["values"]))
        data[noun] = series

    out = {
        "decades": decades,
        "nouns": sorted(data.keys()),
        "data": data,
        "unit": "share of all bigrams in the Google Books corpus",
    }
    write("ngrams.json", out)
    return out


# ---------------------------------------------------------------- agency ----
MACHINE_TYPES = {"machine"}
HUMAN_TYPES = {"human"}
SUBJECTS_PER_VERB = 10


# Google's tagger calls these NOUN and lowercases them, but "hogarth painted"
# is one man, not a kind of person, so they tell the reader nothing about who
# does the verb. They stay in the shares — a named painter is still a human
# subject — and are only kept out of the words the chart prints.
PERSON_NAMES = {
    "alexander", "amy", "aristophanes", "campbell", "cayley", "dickens",
    "gillray", "hogarth", "holmes", "joseph", "midge", "nast", "paul",
    "roosevelt", "stalin", "vinci", "william", "xerxes",
}


DEC0, DECN = 1800, 2010
DECADES = list(range(DEC0, DECN + 10, 10))


def top_sides(freq, types, forms, per_side):
    """the loudest human and machine subjects in one bag of frequencies

    Nouns for preference, and a side's pronouns only where it has no nouns
    at all, so the words never contradict the percentage above them."""
    order = sorted(freq.items(), key=lambda kv: -kv[1])

    def loudest(kinds, form):
        return [n for n, f in order
                if f > 0 and types.get(n) in kinds and forms.get(n) == form]

    def side(kinds):
        nouns = loudest(kinds, "noun")
        return (nouns or loudest(kinds, "pronoun"))[:per_side]

    return side(HUMAN_TYPES), side(MACHINE_TYPES)


def agency_decades(types, forms):
    """per-verb, per-decade human and machine share

    The decade file carries the same (verb, form, query, noun) keys as the
    table of totals but keeps the years instead of collapsing them, so the
    agent type each subject was given by hand is looked up from the table
    rather than worked out again here. A decade with nothing recorded in
    it is written as null, not zero: no subjects at all and an even split
    between none of them are different things, and a line should break
    rather than dive to the floor."""
    path = DATA / "agency-decades.csv"
    if not path.exists():
        return {}
    acc = collections.defaultdict(
        lambda: [collections.defaultdict(float) for _ in DECADES])
    # the same frequencies again, kept by subject rather than by type, so
    # each decade can name the subjects it actually had: "algorithm" has
    # no business standing beside a verb in the 1830s
    nouns = collections.defaultdict(
        lambda: [collections.defaultdict(float) for _ in DECADES])
    for r in csv.DictReader(open(path, newline="", encoding="utf-8")):
        noun = (r["noun"] or "").strip()
        verb = r["verb"].strip()
        kind = types.get((verb, noun))
        if kind is None:
            continue
        lanes = acc[verb]
        bags = nouns[verb]
        for i, v in enumerate(r["decades"].split(";")):
            if i >= len(DECADES):
                break
            f = float(v or 0)
            lanes[i][kind] += f
            if noun:
                bags[i][noun] += f

    # (verb, noun) -> kind / form, flattened for the picker
    kind_of = {verb: {} for verb in acc}
    for (verb, noun), kind in types.items():
        if verb in kind_of:
            kind_of[verb][noun] = kind

    out = {}
    for verb, lanes in acc.items():
        series = []
        bags = nouns[verb]
        for i, by_type in enumerate(lanes):
            total = sum(by_type.values())
            if total <= 0:
                series.append(None)
                continue
            human, machine = top_sides(
                bags[i], kind_of[verb], forms, SUBJECTS_PER_VERB // 2)
            series.append({
                "human": round(sum(by_type[t] for t in HUMAN_TYPES) / total, 4),
                "machine": round(sum(by_type[t] for t in MACHINE_TYPES) / total, 4),
                "total": total,
                "subjects": human + machine,
                "subject_types": {n: kind_of[verb].get(n, "other")
                                  for n in human + machine},
            })
        out[verb] = series
    return out


def build_agency():
    rows = list(csv.DictReader(open(DATA / "human or machine.csv", newline="", encoding="utf-8")))
    acc = collections.defaultdict(lambda: {
        "total": 0.0,
        "by_type": collections.defaultdict(float),
        "subjects": collections.defaultdict(float),
        "subject_type": {},
        "subject_form": {},
    })

    for r in rows:
        verb = r["verb"].strip()
        f = float(r["frequency"] or 0)
        a = acc[verb]
        a["total"] += f
        a["by_type"][r["agent_type"].strip()] += f
        # Pronouns count towards the shares — "he drew" is a human subject —
        # but the chart prefers nouns for the subjects it shows. English
        # gives people pronouns and machines names, so a list topped by
        # he/she/I says nothing a reader cannot already guess, while the
        # nouns (artist, painter / system, algorithm) are the interesting
        # half. Dropping pronouns from the *shares* would be a different
        # and much worse idea: it strips out most human subjects while
        # leaving every machine one in place.
        noun = (r["noun"] or "").strip()
        if noun:
            slot = r.get("slot", "").strip()
            a["subjects"][noun] += f
            a["subject_type"][noun] = r["agent_type"].strip()
            a["subject_form"][noun] = (
                "pronoun" if slot == "PRON"
                else "name" if noun in PERSON_NAMES
                else "noun")

    # (verb, noun) -> the agent type the table gives it, for the decade file
    tagged = {(r["verb"].strip(), (r["noun"] or "").strip()): r["agent_type"].strip()
              for r in rows}
    # noun / pronoun / name per subject, shared with the decade picker
    all_forms = {}
    for a in acc.values():
        all_forms.update(a["subject_form"])
    timelines = agency_decades(tagged, all_forms)

    verbs = []
    for verb, a in acc.items():
        total = a["total"] or 1.0
        human = sum(a["by_type"][t] for t in HUMAN_TYPES) / total
        machine = sum(a["by_type"][t] for t in MACHINE_TYPES) / total
        top = sorted(a["subjects"].items(), key=lambda kv: -kv[1])

        # the callout row reads as "human subjects … machine subjects", so keep
        # the loudest of each labelled kind rather than the loudest overall —
        # nouns for preference, and that side's pronouns only where it has no
        # nouns at all, so the words never contradict the percentage above
        # them (generate, for one, is 57% human entirely through he/we/I)
        def loudest(types, n, form):
            return [noun for noun, f in top
                    if f > 0 and a["subject_type"].get(noun) in types
                    and a["subject_form"].get(noun) == form][:n]

        def side(types, n):
            nouns = loudest(types, n, "noun")
            return nouns or loudest(types, n, "pronoun")

        picked = side(HUMAN_TYPES, SUBJECTS_PER_VERB // 2) + \
                 side(MACHINE_TYPES, SUBJECTS_PER_VERB // 2)

        verbs.append({
            "verb": verb,
            "human": round(human, 4),
            "machine": round(machine, 4),
            "shares": {k: round(v / total, 4) for k, v in sorted(a["by_type"].items())},
            "subjects": picked[:SUBJECTS_PER_VERB],
            # agent_type per subject, so the chart can split the callout row the
            # way the corpus labelled it instead of guessing from a word list
            "subject_types": {n: a["subject_type"].get(n, "other")
                              for n in picked[:SUBJECTS_PER_VERB]},
            # so the chart can mark the fallback cases as pronouns
            "subject_forms": {n: a["subject_form"].get(n, "noun")
                              for n in picked[:SUBJECTS_PER_VERB]},
            # one entry per decade, or null where the corpus has nothing
            "timeline": timelines.get(verb),
        })

    verbs.sort(key=lambda v: -v["machine"])
    out = {
        "verbs": verbs,
        "types": ["human", "collective", "work", "machine", "natural/divine", "other"],
        "decades": DECADES if timelines else None,
    }
    write("agency.json", out)
    return out


def write(name, obj):
    p = DATA / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {p.relative_to(ROOT)}  ({p.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    s = build_senses()
    n = build_ngrams()
    a = build_agency()
    print(f"  senses: {len(s['words'])} words")
    print(f"  ngrams: {len(n['nouns'])} phrases, {len(n['decades'])} decades "
          f"({n['decades'][0]}–{n['decades'][-1]})")
    print(f"  agency: {len(a['verbs'])} verbs")
