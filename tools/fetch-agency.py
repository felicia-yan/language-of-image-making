#!/usr/bin/env python3
"""
fetch-agency.py — collect subject nouns for more verbs from Google Books Ngrams
and append them to data/human or machine.csv.

It runs the same four wildcard templates the existing rows were built from:

    *_NOUN  <form>_VERB          *_PRON  <form>_VERB
    *_NOUN  <form>_VERB a        *_PRON  <form>_VERB a

and keeps the same conventions as the rows already in the file, so new verbs
are directly comparable with the old ones:

  * one row per (verb, form, query, returned word)
  * `frequency` is the mean over 2010–2019 by default: the recent decade
    rather than the single final year, so a subject does not hang on one
    year's sampling. --freq last reproduces the original convention (the
    2019 value alone) and --freq mean averages the whole 1800–2019 window.
  * nouns are lowercased

Agent types come first from the file itself — every noun already tagged in
data/human or machine.csv keeps the tag it has — then from the word lists
below. Anything still unknown is written as `other` with type_source
`review`, and printed at the end so it can be tagged by hand.

    python3 tools/fetch-agency.py --list          # what would be fetched
    python3 tools/fetch-agency.py                 # fetch and append
    python3 tools/fetch-agency.py --rebuild       # refetch every verb, rewrite
    python3 tools/fetch-agency.py --verbs map,plot
    python3 tools/fetch-agency.py --dry-run       # fetch, print, write nothing

Then rebuild the JSON:  python3 tools/build-data.py
"""

import argparse
import csv
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV = ROOT / "data" / "human or machine.csv"
# the same queries, kept as a series instead of one number; a separate file
# so the hand-tagged agent types in the CSV above are never rewritten
DEC_CSV = ROOT / "data" / "agency-decades.csv"

API = "https://books.google.com/ngrams/json"
CORPUS = "en-2019"
YEAR_START, YEAR_END = 1800, 2019
PAUSE = 0.7                      # seconds between calls, to stay polite

TEMPLATES = [
    ("NOUN", "*_NOUN {form}_VERB"),
    ("PRON", "*_PRON {form}_VERB"),
    ("NOUN", "*_NOUN {form}_VERB a"),
    ("PRON", "*_PRON {form}_VERB a"),
]

# ------------------------------------------------------------------ verbs --
# Verbs of image-making from the project's term list that the agency table
# does not cover yet. Forms are the two the existing rows use: simple past
# and third-person singular.
VERBS = {
    "caricature":   ["caricatured", "caricatures"],
    "chart":        ["charted", "charts"],
    "craft":        ["crafted", "crafts"],
    "design":       ["designed", "designs"],
    "doodle":       ["doodled", "doodles"],
    "draught":      ["draughted", "draughts"],
    "figure":       ["figured", "figures"],
    "graph":        ["graphed", "graphs"],
    "image":        ["imaged", "images"],
    "map":          ["mapped", "maps"],
    "picture":      ["pictured", "pictures"],
    "plan":         ["planned", "plans"],
    "plot":         ["plotted", "plots"],
    "print":        ["printed", "prints"],
    "scheme":       ["schemed", "schemes"],
    # vanishingly rare, but they are in the term list; expect empty results
    "artify":       ["artified", "artifies"],
    "pictorialize": ["pictorialized", "pictorializes"],
    "picturize":    ["picturized", "picturizes"],
}

# ------------------------------------------------------------ agent types --
# Only words the corpus actually returns need to be here; anything missing
# lands in the review list rather than being guessed at.
HUMAN = set("""
artist artists author authors student students designer designers engineer
engineers architect architects scientist scientists researcher researchers
writer writers painter painters photographer photographers illustrator
illustrators cartoonist cartoonists draughtsman draughtsmen draftsman
draftsmen craftsman craftsmen workman workmen editor editors publisher
publishers teacher teachers pupil pupils child children man men woman women
people person persons boy boys girl girls member members user users planner
planners builder builders maker makers creator creators inventor inventors
investigator investigators analyst analysts surveyor surveyors cartographer
cartographers geographer geographers historian historians philosopher
philosophers critic critics reader readers observer observers participant
participants patient patients nurse nurses doctor doctors lawyer lawyers
judge judges king kings queen queens soldier soldiers worker workers
sculptor sculptors engraver engravers printer_person draftsperson
colleague colleagues friend friends father mother brother sister parents
assistant assistants clerk clerks secretary nurse technician technicians
operator operators pilot pilots driver drivers farmer farmers merchant
merchants officer officers master masters apprentice apprentices
leader leaders poet poets geologist geologists companion companions
helper helpers navigator earl earls lord lords defendant defendants
attacker attackers
""".split())

# named individuals the corpus turns up as subjects; the file already tags
# bach, freud, kant and nast this way
HUMAN |= set("""
dickens gillray stalin alexander william xerxes cayley hogarth
aristophanes roosevelt president presidents
""".split())

MACHINE = set("""
computer computers machine machines program programs software algorithm
algorithms system systems model models network networks camera cameras
scanner scanners printer printers plotter plotters device devices robot
robots satellite satellites telescope telescopes sensor sensors app apps
ai gpu processor processors engine engines screen screens website websites
compiler compilers
server servers bot bots simulator simulators microscope microscopes
instrument instruments radar sonar mri scanner spectrometer
""".split())

COLLECTIVE = set("""
company companies government governments committee committees team teams
board boards firm firms society societies university universities agency
agencies school schools department departments office offices ministry
commission commissions council councils group groups organization
organizations community communities public press media industry industries
association associations institute institutes bureau bureaus club clubs
army navy church churches state states nation nations city cities
newspaper newspapers press herald tribune co. corp. shop shops
""".split())

WORK = set("""
book books paper papers article articles report reports chart charts
figure figures table tables study studies novel novels film films
painting paintings photograph photographs picture pictures drawing drawings
diagram diagrams image images text texts document documents work works
map maps plan plans print prints sketch sketches poem poems play plays
magazine magazines journal journals catalogue catalogues atlas
copy copies poster posters card cards advertisement advertisements census
""".split())

NATURAL = set("""
god gods nature sun moon light time fire water wind rain earth heaven
spirit spirits soul souls sea sky star stars tree trees river
""".split())


def seed_types():
    """every noun already tagged in the CSV keeps the tag it has"""
    known, pronouns = {}, {}
    with CSV.open(newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            n = (r["noun"] or "").strip().lower()
            if not n:
                continue
            if r["type_source"] == "pronoun":
                pronouns[n] = r["agent_type"]
            else:
                known.setdefault(n, r["agent_type"])
    return known, pronouns


def classify(word, slot, known, pronouns):
    """-> (agent_type, type_source)"""
    w = word.lower()
    if slot == "PRON":
        if w in pronouns:
            return pronouns[w], "pronoun"
        return "other", "pronoun"
    if w in known:
        return known[w], "csv"
    for words, kind in ((HUMAN, "human"), (MACHINE, "machine"),
                        (COLLECTIVE, "collective"), (WORK, "work"),
                        (NATURAL, "natural/divine")):
        if w in words:
            return kind, "list"
    return "other", "review"


def fetch(content):
    url = API + "?" + urllib.parse.urlencode({
        "content": content, "year_start": YEAR_START, "year_end": YEAR_END,
        "corpus": CORPUS, "smoothing": 0,
    })
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


RECENT = 10          # years in the "recent decade" window


def value(ts, how):
    if not ts:
        return 0.0
    if how == "last":
        return ts[-1]
    if how == "mean":
        return sum(ts) / len(ts)
    tail = ts[-RECENT:]                      # "recent": 2010-2019
    return sum(tail) / len(tail)


DEC0, DECN = 1800, 2010          # first and last decade, inclusive
DECADES = list(range(DEC0, DECN + 10, 10))


def by_decade(ts):
    """the 1800-2019 series, averaged down to one value per decade

    Google returns one value per year in order, so the decade a value
    belongs to is its offset from 1800 and nothing has to be looked up."""
    if not ts:
        return [0.0] * len(DECADES)
    out = []
    for d in DECADES:
        a = d - YEAR_START
        chunk = [v for v in ts[a:a + 10] if v is not None]
        out.append(sum(chunk) / len(chunk) if chunk else 0.0)
    return out


def series(payload, content):
    """the wildcard's replacements, as (word, [per-decade frequency])"""
    out = []
    for e in payload:
        if e.get("parent") != content:
            continue
        head = e["ngram"].split(" ", 1)[0]
        word = head.rsplit("_", 1)[0].lower()
        out.append((word, by_decade(e.get("timeseries"))))
    return out


def fetch_decades(pairs, dry):
    """refetch every query the CSV already covers, keeping the years"""
    calls = sum(len(f) for f in pairs.values()) * len(TEMPLATES)
    print(f"{len(pairs)} verbs, {calls} calls, about "
          f"{calls * PAUSE / 60:.0f} min", file=sys.stderr)
    rows, seen = [], set()
    for verb, forms in sorted(pairs.items()):
        got = 0
        for form in forms:
            for slot, tpl in TEMPLATES:
                content = tpl.format(form=form)
                try:
                    payload = fetch(content)
                except Exception as e:                  # noqa: BLE001
                    print(f"  ! {content}: {e}", file=sys.stderr)
                    time.sleep(PAUSE)
                    continue
                for word, vals in series(payload, content):
                    key = (verb, form, content, word)
                    if key in seen:
                        continue
                    seen.add(key)
                    rows.append({
                        "verb": verb, "form": form, "query": content,
                        "noun": word, "slot": slot,
                        "decades": ";".join(repr(v) for v in vals),
                    })
                    got += 1
                time.sleep(PAUSE)
        print(f"  {verb:14s} {got:4d} rows", file=sys.stderr)

    if dry:
        print(f"\n{len(rows)} rows (not written)", file=sys.stderr)
        return
    with DEC_CSV.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=[
            "verb", "form", "query", "noun", "slot", "decades"])
        w.writeheader()
        w.writerows(rows)
    print(f"\nwrote {len(rows)} rows to {DEC_CSV.relative_to(ROOT)}",
          file=sys.stderr)
    print("now run: python3 tools/build-data.py", file=sys.stderr)


def expansions(payload, content, how):
    """the wildcard's replacements, as (word, frequency)"""
    out = []
    for e in payload:
        if e.get("parent") != content:
            continue                      # the parent row itself
        head = e["ngram"].split(" ", 1)[0]       # "authors_NOUN"
        word = head.rsplit("_", 1)[0].lower()
        out.append((word, value(e.get("timeseries"), how)))
    return out


def pairs_in_csv():
    """every (verb, form) the file already covers"""
    seen = {}
    with CSV.open(newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            seen.setdefault(r["verb"], set()).add(r["form"])
    return {v: sorted(f) for v, f in seen.items()}


def retag(dry):
    """apply the word lists again to rows that no list covered last time"""
    with CSV.open(newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        fields, rows = reader.fieldnames, list(reader)
    known, pronouns = seed_types()
    changed, left = 0, {}
    for r in rows:
        if r["type_source"] != "review":
            continue
        word = (r["noun"] or "").lower()
        for words, kind in ((HUMAN, "human"), (MACHINE, "machine"),
                            (COLLECTIVE, "collective"), (WORK, "work"),
                            (NATURAL, "natural/divine")):
            if word in words:
                r["agent_type"], r["type_source"] = kind, "list"
                changed += 1
                break
        else:
            left[word] = left.get(word, 0) + 1
    print(f"retagged {changed} rows; {len(left)} words still uncovered",
          file=sys.stderr)
    for w, n in sorted(left.items(), key=lambda kv: -kv[1])[:40]:
        print(f"  {w:20s} ({n})", file=sys.stderr)
    if dry:
        return
    with CSV.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print(f"rewrote {CSV.relative_to(ROOT)}", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--verbs", help="comma-separated subset of the verb list")
    ap.add_argument("--freq", choices=["recent", "last", "mean"],
                    default="recent")
    ap.add_argument("--rebuild", action="store_true",
                    help="refetch every verb in the file and rewrite it")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--retag", action="store_true",
                    help="re-classify rows left as review, no fetching")
    ap.add_argument("--decades", action="store_true",
                    help="refetch every query in the CSV keeping the years, "
                         "into data/agency-decades.csv")
    args = ap.parse_args()

    if args.retag:
        retag(args.dry_run)
        return

    if args.decades:
        fetch_decades(pairs_in_csv(), args.dry_run)
        return

    verbs = dict(VERBS)
    if args.rebuild:
        verbs = dict(pairs_in_csv())
        for v, forms in VERBS.items():
            verbs.setdefault(v, forms)
    if args.verbs:
        want = {v.strip() for v in args.verbs.split(",")}
        verbs = {k: v for k, v in VERBS.items() if k in want}
        missing = want - set(verbs)
        if missing:
            sys.exit("not in the verb list: " + ", ".join(sorted(missing)))

    calls = sum(len(f) for f in verbs.values()) * len(TEMPLATES)
    if args.list:
        for v, forms in sorted(verbs.items()):
            print(f"{v:14s} {', '.join(forms)}")
        print(f"\n{len(verbs)} verbs, {calls} calls, about "
              f"{calls * PAUSE / 60:.0f} min")
        return

    known, pronouns = seed_types()
    have = set()
    if not args.rebuild:
        with CSV.open(newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                have.add((r["verb"], r["form"], r["query"], r["noun"]))

    rows, review = [], {}
    print(f"{len(verbs)} verbs, {calls} calls", file=sys.stderr)
    for verb, forms in sorted(verbs.items()):
        got = 0
        for form in forms:
            for slot, tpl in TEMPLATES:
                content = tpl.format(form=form)
                try:
                    payload = fetch(content)
                except Exception as e:                  # noqa: BLE001
                    print(f"  ! {content}: {e}", file=sys.stderr)
                    time.sleep(PAUSE)
                    continue
                for word, freq in expansions(payload, content, args.freq):
                    kind, src = classify(word, slot, known, pronouns)
                    if src == "review":
                        review[word] = review.get(word, 0) + 1
                    key = (verb, form, content, word)
                    if key in have:
                        continue
                    have.add(key)
                    rows.append({
                        "verb": verb, "form": form, "query": content,
                        "noun": word, "slot": slot,
                        "frequency": repr(freq), "agent_type": kind,
                        "type_source": src, "source": "ngram",
                    })
                    got += 1
                time.sleep(PAUSE)
        print(f"  {verb:14s} {got:4d} rows", file=sys.stderr)

    if review:
        print("\nwords no list covers — tag these by hand in the CSV:",
              file=sys.stderr)
        for w, n in sorted(review.items(), key=lambda kv: -kv[1]):
            print(f"  {w:20s} ({n})", file=sys.stderr)

    if args.dry_run:
        print(f"\n{len(rows)} rows (not written)", file=sys.stderr)
        w = csv.DictWriter(sys.stdout, fieldnames=list(rows[0].keys())) if rows else None
        if w:
            w.writeheader()
            w.writerows(rows)
        return

    if not rows:
        print("nothing new", file=sys.stderr)
        return

    with CSV.open("r", newline="", encoding="utf-8") as fh:
        fields = csv.DictReader(fh).fieldnames
    mode = "w" if args.rebuild else "a"
    with CSV.open(mode, newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        if args.rebuild:
            w.writeheader()
        w.writerows(rows)
    print(f"\n{'wrote' if args.rebuild else 'appended'} {len(rows)} rows "
          f"to {CSV.relative_to(ROOT)}", file=sys.stderr)
    print("now run: python3 tools/build-data.py", file=sys.stderr)


if __name__ == "__main__":
    main()
