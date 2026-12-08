#!/usr/bin/env python3
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
import extract_hymnal_lyrics as extractor  # noqa: E402

CACHE_PATH = Path("docs/hymnal-migration/.ocr-cache/covers_reocr.json")
OUT_REFS_PATH = Path("scripts/cover_bible_refs.json")
REVIEW_PATH = Path("docs/hymnal-migration/ocr-review.md")
MANIFEST_PATH = Path("src/data/hymnal_manifest.json")
PS_SCRIPT = Path("scripts/win_ocr_covers.ps1")
SOURCE_DIR = Path(r"d:\HIMNARIO")

# Strict pattern: chapter + explicit colon/dot/semicolon/prime separator + verse(s).
# Rejects ambiguous unseparated digits like "2912" so we never guess.
REF_NUM_RE = re.compile(
    r"(?<!\d)(\d{1,3})\s*(?:['’]\s*[.,]|[:;.'’])\s*(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?(?:\s*,\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)*)(?!\d)"
)

EXTRA_BOOK_OCR_FIXES = {
    "salnno": "salmo",
    "salmnos": "salmos",
    "salrno": "salmo",
    "sahno": "salmo",
    "salhid": "salmo",
    "apocali": "apocalipsis",
    "acronicas": "1 cronicas",
    "efesios": "efesios",
    "isaias": "isaias",
    "jeremias": "jeremias",
}


def fold(text: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFKD", text) if not unicodedata.combining(ch)
    ).lower()


def extract_book_name(raw_text: str) -> Optional[Tuple[str, int]]:
    folded = fold(raw_text)
    for bad, good in EXTRA_BOOK_OCR_FIXES.items():
        folded = re.sub(rf"\b{re.escape(bad)}\b", good, folded)
    for alias, canonical in extractor.BIBLE_BOOK_ALIASES:
        m = re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z])", folded)
        if m:
            return canonical, m.end()
    return None


def clean_verse_part(chap: str, verses: str) -> Optional[str]:
    c_int = int(chap)
    if c_int < 1 or c_int > 150:
        return None
    # Reject OCR artifact like "29.02" where verse has leading zero.
    parts = re.split(r"[-–—,]", verses)
    for p in parts:
        p_s = p.strip()
        if not p_s or (len(p_s) > 1 and p_s.startswith("0")):
            return None
        v_int = int(p_s)
        if v_int < 1 or v_int > 176:
            return None
    norm_verses = re.sub(r"\s*[-–—]\s*", "-", verses)
    norm_verses = re.sub(r"\s*,\s*", ", ", norm_verses)
    return f"{c_int}:{norm_verses}"


def parse_variants(variants: Dict[str, str]) -> Optional[str]:
    order = ("white_soft", "white_text", "raw3x", "dark_text")

    # Pass 1: single variant has both valid book name AND valid chapter:verse right after it.
    for key in order:
        txt = (variants.get(key) or "").strip()
        if not txt:
            continue
        book_hit = extract_book_name(txt)
        if not book_hit:
            continue
        canonical, end_pos = book_hit
        folded_tail = fold(txt)[end_pos:]
        m_num = REF_NUM_RE.search(folded_tail)
        if m_num:
            cv = clean_verse_part(m_num.group(1), m_num.group(2))
            if cv:
                return f"{canonical} {cv}"

    # Pass 2: combine clean book name from white_soft/white_text with exact colon ref from raw3x/dark_text.
    book_canonical = None
    for key in ("white_soft", "white_text", "raw3x", "dark_text"):
        hit = extract_book_name(variants.get(key) or "")
        if hit:
            book_canonical = hit[0]
            break

    if book_canonical:
        for key in ("raw3x", "white_soft", "white_text", "dark_text"):
            txt = (variants.get(key) or "").strip()
            m_colon = re.search(
                r"(?<!\d)(\d{1,3})\s*:\s*(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?(?:\s*,\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)*)(?!\d)",
                txt,
            )
            if m_colon:
                cv = clean_verse_part(m_colon.group(1), m_colon.group(2))
                if cv:
                    return f"{book_canonical} {cv}"

    return None


def main() -> int:
    review_txt = REVIEW_PATH.read_text(encoding="utf-8")
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    by_num = {h["number"]: h for h in manifest["hymns"]}

    target_nums: List[int] = []
    cur: Optional[int] = None
    for line in review_txt.splitlines():
        mh = re.match(r"^### #(\d+)", line)
        if mh:
            cur = int(mh.group(1))
            continue
        if cur is not None and "missing_bible_ref_on_cover" in line:
            if cur not in (1, 150):
                target_nums.append(cur)

    target_nums = sorted(set(target_nums))
    print(f"Flagged covers to re-OCR: {len(target_nums)}")

    items = []
    for num in target_nums:
        slide0 = by_num[num]["slides"][0]["file"].replace("/", "\\")
        items.append({"id": f"{num:03d}", "path": str(SOURCE_DIR / slide0)})

    if not CACHE_PATH.exists():
        CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as td:
            inp = Path(td) / "covers_in.json"
            inp.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
            subprocess.check_call(
                [
                    "powershell",
                    "-NoProfile",
                    "-ExecutionPolicy",
                    "Bypass",
                    "-File",
                    str(PS_SCRIPT),
                    "-InputJson",
                    str(inp),
                    "-OutputJson",
                    str(CACHE_PATH),
                ]
            )

    raw_results = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    existing_refs: Dict[str, Optional[str]] = {}
    if OUT_REFS_PATH.exists():
        existing_refs = json.loads(OUT_REFS_PATH.read_text(encoding="utf-8"))

    resolved: Dict[str, str] = {}
    unresolved: List[Tuple[int, Dict[str, str], str]] = []

    for row in raw_results:
        num = int(row["id"])
        variants = row.get("variants") or {}
        ref = parse_variants(variants)
        if ref:
            resolved[str(num)] = ref
        else:
            slide0 = by_num[num]["slides"][0]["file"].replace("/", "\\")
            unresolved.append((num, variants, str(SOURCE_DIR / slide0)))

    merged = dict(existing_refs)
    merged.update(resolved)
    OUT_REFS_PATH.write_text(
        json.dumps(merged, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )

    print(f"Resolved automatically: {len(resolved)} / {len(target_nums)}")
    print(f"Unresolved for visual check: {len(unresolved)}")
    for num, variants, path in unresolved:
        print(f"  #{num:03d} | {variants} | {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
