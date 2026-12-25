"""Build a tiny offline lexical-relations index from WordNet's lexical pointers."""
import json
import re
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DICT = ROOT / "node_modules/wordnet-db/dict"
known = json.loads((ROOT / "src/lexicon-data.json").read_text(encoding="utf-8"))["entries"]
POS = {"noun": "n", "verb": "v", "adj": "a", "adv": "r"}
synsets = {}

for name, p in POS.items():
    for line in (DICT / f"data.{name}").read_text(encoding="latin-1").splitlines():
        if not line or not line[0].isdigit():
            continue
        left = line.split(" | ", 1)[0].split()
        offset, count = left[0], int(left[3], 16)
        words = left[4:4 + count * 2]
        ptrs = []
        i = 4 + count * 2
        for _ in range(int(left[i])):
            # symbol, destination offset, destination POS, source/target word numbers (hex).
            sym, target, tpos, st = left[i + 1:i + 5]
            i += 4
            ptrs.append((sym, (tpos, target.zfill(8)), int(st[:2], 16) - 1, int(st[2:], 16) - 1))
        synsets[(p, offset)] = {"words": [w.replace("_", " ") for w in words[::2]], "ptrs": ptrs}

def allowed(word):
    w = word.lower()
    return w in known and " " not in w and w != "n't" and not known[w][1].startswith("[")

relations = {}
limit = {"derived": 2, "similar": 2, "antonym": 2}
frequency = {}
with (ROOT / "tools/.cache/ecdict.csv").open(encoding="utf-8", newline="") as f:
    for row in csv.DictReader(f):
        w = row["word"].lower()
        if w not in known:
            continue
        nums = [int(row[k]) for k in ("frq", "bnc") if row[k].isdigit() and int(row[k]) > 0]
        frequency[w] = min(nums) if nums else 100000

def add(word, kind, other):
    word, other = word.lower(), other.lower()
    if word == other or not allowed(word) or not allowed(other) or len(other) < 2:
        return
    row = relations.setdefault(word, {"derived": [], "similar": [], "antonym": []})
    if other not in row[kind]:
        row[kind].append(other)

for (pos, _), syn in synsets.items():
    members = [w.lower() for w in syn["words"] if allowed(w)]
    for a in members:
        for b in members:
            if len(members) <= 3 and len(syn["words"]) <= 3 and b != a:
                # Keep lists compact: less useful rare forms enter after common words.
                other = b
                if a not in relations or "similar" not in relations[a] or len(relations[a]["similar"]) < 2:
                    add(a, "similar", other)
    for sym, target, source, other_num in syn["ptrs"]:
        if sym not in ("+", "!", "&", "="):
            continue
        t = synsets.get(target)
        if not t or not (0 <= source < len(syn["words"])) or not (0 <= other_num < len(t["words"])):
            continue
        s_word, t_word = syn["words"][source], t["words"][other_num]
        kind = {"+": "derived", "!": "antonym"}.get(sym)
        if not kind:
            continue
        add(s_word, kind, t_word)
        if sym in ("+", "!"):
            add(t_word, kind, s_word)

# Keep lists tiny and prefer useful, frequent words over obscure dictionary cousins.
out = {}
for w, r in relations.items():
    cleaned = {}
    for kind, candidates in r.items():
        cleaned[kind] = sorted(set(candidates), key=lambda x: (frequency.get(x, 100000), x))[:limit[kind]]
    if any(cleaned.values()):
        out[w] = cleaned
path = ROOT / "public/lexicon/relations.json"
path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{len(out):,} words with relations · {path.stat().st_size / 1e6:.2f} MB")
