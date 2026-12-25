"""Build the shipped dictionary from ECDICT. No network access in this step."""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "lexicon"
OUT.mkdir(parents=True, exist_ok=True)

# Start with exam and high-frequency vocabulary; inflections point to the same
# record, so a learner can still look up uncommon words from any reading paper.
rows = []
with (ROOT / "tools/.cache/ecdict.csv").open(encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        w, tr = r["word"], r["translation"]
        ranked = any(r[k] not in ("", "0") for k in ("frq", "bnc", "oxford", "collins")) or bool(r["tag"])
        if not ranked or not tr or not re.fullmatch(r"[A-Za-z][A-Za-z'-]*", w) or len(w) > 36:
            continue
        if tr.startswith(("[网络]", "[人名]")) or len(tr) > 520:
            continue
        rows.append(r)

rows.sort(key=lambda r: (r["word"].lower(), -int(r["frq"] or 1000000) if r["frq"].isdigit() else 0))
out = {"source": "ECDICT · MIT · github.com/skywind3000/ECDICT", "mode": "entry", "entries": {}}
for r in rows:
    w = r["word"].lower()
    if w in out["entries"]:
        continue
    out["entries"][w] = [r["phonetic"], r["translation"], r["exchange"], r["tag"]]

inline = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
(OUT / "core.json").write_text(inline, encoding="utf-8")
# Vite carries the dictionary inside the versioned entry bundle, so it works
# under any GitHub Pages subpath without a second copy or a runtime fetch.
(OUT / "core.js").unlink(missing_ok=True)
(OUT / "core.json").unlink(missing_ok=True)
# This compact export is committed alongside the source so Pages builds need no
# Python or 63 MB dictionary download; it is also the input to relation building.
(ROOT / "src/lexicon-data.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
(OUT / "core.js").write_text("window.__CIJIAN_LEXICON__ = null;\n", encoding="utf-8")
print(f"{len(out['entries']):,} entries · {len(inline.encode()) / 1e6:.2f} MB")
