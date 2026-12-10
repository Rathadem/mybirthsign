#!/usr/bin/env python3
"""Check Chinese (Simplified) article versions against their English specs (nothing is written).

    python3 scripts/content/zh-check.py <slug> [<slug> ...]      # or: --all

English spec: scripts/content/weekly/<slug>.json or scripts/content/years/<slug>.json
Chinese version: the spec's own "zh" field, else scripts/content/zh/<slug>.json

The same checks as km-check.py (structure, links, pictures, every number of the English text also in the Chinese
text, no English month names, tags opened and closed, nothing left untranslated), with Chinese in place of Khmer.
Dates in Chinese are written 2027年2月6日 (or dd/mm/yyyy).
"""
import glob, importlib.util, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("kmcheck", os.path.join(HERE, "km-check.py"))
K = importlib.util.module_from_spec(spec)
spec.loader.exec_module(K)

K.KHMER = re.compile(r"[㐀-鿿]")   # "translated" means: has Chinese characters


def load(slug):
    for d in ("weekly", "years"):
        p = os.path.join(HERE, d, slug + ".json")
        if os.path.exists(p):
            en = json.load(open(p, encoding="utf-8"))
            break
    else:
        return None, None, f"no English spec for {slug}"
    zh = en.get("zh")
    if zh is None:
        zp = os.path.join(HERE, "zh", slug + ".json")
        if not os.path.exists(zp):
            return en, None, f"no Chinese version (scripts/content/zh/{slug}.json)"
        try:
            zh = json.load(open(zp, encoding="utf-8"))
        except json.JSONDecodeError as x:
            return en, None, f"scripts/content/zh/{slug}.json is not valid JSON: {x}"
    return en, zh, None


K.load = load


def say(x):
    return x.replace("Khmer", "Chinese")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--all"]:
        args = sorted({os.path.basename(p)[:-5] for p in glob.glob(os.path.join(HERE, "zh", "*.json"))})
    if not args:
        print(__doc__); sys.exit(2)
    bad = 0
    for slug in args:
        errs, warns = K.check(slug)
        # Chinese text has no spaces between words: the "English words left" test looks for 5+ Latin words in a row,
        # which still works; month names and digits are checked as for Khmer.
        print(f"{slug}: {'OK' if not errs else str(len(errs)) + ' ERROR'}{', ' + str(len(warns)) + ' WARN' if warns else ''}")
        for x in errs: print("  ERROR", say(x))
        for x in warns: print("  WARN ", say(x))
        bad += bool(errs)
    sys.exit(1 if bad else 0)
