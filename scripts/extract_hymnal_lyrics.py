#!/usr/bin/env python3
import argparse
import concurrent.futures
import copy
import datetime
import json
import os
import posixpath
import re
import subprocess
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple


SCHEMA_VERSION = "2.0.0"
PROTECTED_SEED_NUMBERS = {1, 150}
VALID_SYNC_STATUSES = {"ok", "repaired_from_mp3_tag", "incomplete_timestamps"}
VALID_SLIDE_KINDS = {"cover", "stanza", "chorus", "bridge", "ending"}

DEFAULT_SOURCE_DIR = Path(r"d:\HIMNARIO")
DEFAULT_MANIFEST_PATH = Path("src/data/hymnal_manifest.json")
DEFAULT_SEED_PATH = Path("src/data/hymnal_lyrics_sample.json")
DEFAULT_HYMNS_DIR = Path("src/data/hymns")
DEFAULT_MASTER_OUT = Path("src/data/hymnal_lyrics_sample.json")
DEFAULT_REVIEW_OUT = Path("docs/hymnal-migration/ocr-review.md")
DEFAULT_CACHE_DIR = Path("docs/hymnal-migration/.ocr-cache")
DEFAULT_TMP_DIR = Path("scripts/.ocr_tmp")
DEFAULT_PS_WORKER = Path("scripts/win_ocr_batch.ps1")
DEFAULT_MANUAL_OVERRIDES_PATH = Path("scripts/manual_slide_overrides.json")
DEFAULT_COVER_REFS_PATH = Path("scripts/cover_bible_refs.json")


def _load_json_dict(path: Path) -> Dict[str, Any]:
    if path.exists():
        try:
            with path.open("r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict):
                return data
        except Exception:
            return {}
    return {}


MANUAL_SLIDE_OVERRIDES: Dict[str, Any] = _load_json_dict(DEFAULT_MANUAL_OVERRIDES_PATH)
COVER_BIBLE_REFS: Dict[str, str] = _load_json_dict(DEFAULT_COVER_REFS_PATH)

FORBIDDEN_PATH_TOKENS = (
    ":\\",
    ":/",
    "himnario",
    "musica/",
    "musica\\",
    "letra/",
    "letra\\",
)

WEIRD_CHAR_RE = re.compile(r"[~^_|{}\[\]\\=+<>@#$%/]")
DIGIT_RE = re.compile(r"\d")
ALLOWED_TEXT_CHARS = set(
    "abcdefghijklmnopqrstuvwxyz"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "áéíóúüñÁÉÍÓÚÜÑ"
    " \t\n.,;:!?¡¿'\"“”‘’«»()-–—…°"
)

# Canonical Spanish Bible book names mapped from accent-folded aliases/abbreviations.
BIBLE_BOOK_ALIASES: List[Tuple[str, str]] = [
    ("cantar de los cantares", "Cantar de los Cantares"),
    ("hechos de los apostoles", "Hechos"),
    ("1 tesalonicenses", "1 Tesalonicenses"),
    ("2 tesalonicenses", "2 Tesalonicenses"),
    ("1 corintios", "1 Corintios"),
    ("2 corintios", "2 Corintios"),
    ("1 cronicas", "1 Crónicas"),
    ("2 cronicas", "2 Crónicas"),
    ("1 timoteo", "1 Timoteo"),
    ("2 timoteo", "2 Timoteo"),
    ("1 samuel", "1 Samuel"),
    ("2 samuel", "2 Samuel"),
    ("1 reyes", "1 Reyes"),
    ("2 reyes", "2 Reyes"),
    ("1 pedro", "1 Pedro"),
    ("2 pedro", "2 Pedro"),
    ("1 juan", "1 Juan"),
    ("2 juan", "2 Juan"),
    ("3 juan", "3 Juan"),
    ("deuteronomio", "Deuteronomio"),
    ("lamentaciones", "Lamentaciones"),
    ("eclesiastes", "Eclesiastés"),
    ("apocalipsis", "Apocalipsis"),
    ("proverbios", "Proverbios"),
    ("filipenses", "Filipenses"),
    ("colosenses", "Colosenses"),
    ("nehemias", "Nehemías"),
    ("santiago", "Santiago"),
    ("cantares", "Cantares"),
    ("jeremias", "Jeremías"),
    ("ezequiel", "Ezequiel"),
    ("levitico", "Levítico"),
    ("sofonias", "Sofonías"),
    ("zacarias", "Zacarías"),
    ("malaquias", "Malaquías"),
    ("romanos", "Romanos"),
    ("galatas", "Gálatas"),
    ("efesios", "Efesios"),
    ("hebreos", "Hebreos"),
    ("genesis", "Génesis"),
    ("numeros", "Números"),
    ("isaias", "Isaías"),
    ("miqueas", "Miqueas"),
    ("habacuc", "Habacuc"),
    ("filemon", "Filemón"),
    ("salmos", "Salmos"),
    ("salmo", "Salmo"),
    ("exodo", "Éxodo"),
    ("josue", "Josué"),
    ("jueces", "Jueces"),
    ("esdras", "Esdras"),
    ("daniel", "Daniel"),
    ("abdias", "Abdías"),
    ("mateo", "Mateo"),
    ("marcos", "Marcos"),
    ("lucas", "Lucas"),
    ("hechos", "Hechos"),
    ("ester", "Ester"),
    ("oseas", "Oseas"),
    ("nahum", "Nahúm"),
    ("hageo", "Hageo"),
    ("jonas", "Jonás"),
    ("judas", "Judas"),
    ("juan", "Juan"),
    ("joel", "Joel"),
    ("amos", "Amós"),
    ("tito", "Tito"),
    ("rut", "Rut"),
    ("job", "Job"),
    ("san mateo", "Mateo"),
    ("s. mateo", "Mateo"),
    ("san marcos", "Marcos"),
    ("s. marcos", "Marcos"),
    ("san lucas", "Lucas"),
    ("s. lucas", "Lucas"),
    ("san juan", "Juan"),
    ("s. juan", "Juan"),
    ("1 tes.", "1 Tesalonicenses"),
    ("2 tes.", "2 Tesalonicenses"),
    ("1 cor.", "1 Corintios"),
    ("2 cor.", "2 Corintios"),
    ("1 cron.", "1 Crónicas"),
    ("2 cron.", "2 Crónicas"),
    ("1 cr.", "1 Crónicas"),
    ("2 cr.", "2 Crónicas"),
    ("1 tim.", "1 Timoteo"),
    ("2 tim.", "2 Timoteo"),
    ("1 sam.", "1 Samuel"),
    ("2 sam.", "2 Samuel"),
    ("1 rey.", "1 Reyes"),
    ("2 rey.", "2 Reyes"),
    ("1 ped.", "1 Pedro"),
    ("2 ped.", "2 Pedro"),
    ("1 jn.", "1 Juan"),
    ("2 jn.", "2 Juan"),
    ("3 jn.", "3 Juan"),
    ("apoc.", "Apocalipsis"),
    ("deut.", "Deuteronomio"),
    ("prov.", "Proverbios"),
    ("sant.", "Santiago"),
    ("cant.", "Cantares"),
    ("is.", "Isaías"),
    ("isa.", "Isaías"),
    ("jer.", "Jeremías"),
    ("rom.", "Romanos"),
    ("gal.", "Gálatas"),
    ("fil.", "Filipenses"),
    ("col.", "Colosenses"),
    ("heb.", "Hebreos"),
    ("gen.", "Génesis"),
    ("ex.", "Éxodo"),
    ("sal.", "Salmo"),
    ("mat.", "Mateo"),
    ("mar.", "Marcos"),
    ("luc.", "Lucas"),
    ("jn.", "Juan"),
    ("ef.", "Efesios"),
]

# Sort longest aliases first so "1 Juan" matches before "Juan" and "Salmos" before "Salmo".
BIBLE_BOOK_ALIASES.sort(key=lambda pair: len(pair[0]), reverse=True)


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def strip_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def read_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    with tmp_path.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp_path, path)


def audio_basename(raw_path: Optional[str]) -> Optional[str]:
    if not raw_path:
        return None
    normalized = raw_path.replace("\\", "/").strip()
    if "/" in normalized:
        return posixpath.basename(normalized)
    return normalized


def build_audio_block(raw_audio: Dict[str, Any]) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    for key in ("sung", "instrumental"):
        track = raw_audio.get(key)
        if isinstance(track, dict) and track.get("file"):
            result[key] = {
                "file": audio_basename(track["file"]),
                "durationMs": track.get("durationMs"),
            }
        else:
            result[key] = None
    return result


def parse_hymn_filter(raw_filter: Optional[str]) -> Optional[Set[int]]:
    if not raw_filter:
        return None
    selected: Set[int] = set()
    for part in raw_filter.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            bounds = token.split("-", 1)
            start = int(bounds[0].strip())
            end = int(bounds[1].strip())
            if end < start:
                start, end = end, start
            selected.update(range(start, end + 1))
        else:
            selected.add(int(token))
    return selected


def normalize_for_similarity(text: str) -> str:
    folded = strip_accents(text).lower()
    return re.sub(r"[^a-z0-9]+", "", folded)


def is_aces_watermark(text: str) -> bool:
    compact = re.sub(r"[^a-z0-9]", "", strip_accents(text).lower())
    if not compact:
        return False
    if compact in {"aces", "a6es", "abes", "ages", "aees", "ares", "a0es"}:
        return True
    return len(compact) == 4 and compact.startswith("a") and compact.endswith("es")


def strip_cover_icon_prefix(text: str) -> str:
    cleaned = text.strip()
    if "|" in cleaned:
        left, right = cleaned.split("|", 1)
        if len(left.strip()) <= 6:
            cleaned = right.strip()
    cleaned = re.sub(r"^[^\wÁÉÍÓÚÜÑáéíóúüñ]+", "", cleaned).strip()
    return cleaned


def normalize_bible_ref_suffix(suffix: str) -> str:
    s = re.sub(r"\s+", " ", suffix).strip()
    s = s.replace("—", "-").replace("–", "-")
    # OCR sometimes misreads the chapter:verse colon as ';' or '.' right after chapter digits.
    s = re.sub(r"^(\d{1,3})\s*[;.]\s*(\d{1,3})", r"\1:\2", s)
    s = re.sub(r"\s*:\s*", ":", s)
    s = re.sub(r"\s*-\s*", "-", s)
    s = re.sub(r"\s*,\s*", ", ", s)
    s = re.sub(r"\s*;\s*", "; ", s)
    s = s.rstrip(".,;:")
    return s.strip()


def match_bible_reference(candidate: str) -> Optional[str]:
    if not candidate:
        return None
    cleaned = strip_cover_icon_prefix(candidate)
    folded = strip_accents(cleaned).lower()
    folded = re.sub(r"\b([123])\s*[ªa°o.]\s+", r"\1 ", folded)
    folded = re.sub(r"\biii\s+(juan)\b", r"3 \1", folded)
    folded = re.sub(
        r"\bii\s+(samuel|reyes|cronicas|corintios|tesalonicenses|timoteo|pedro|juan)\b",
        r"2 \1",
        folded,
    )
    folded = re.sub(
        r"\bi\s+(samuel|reyes|cronicas|corintios|tesalonicenses|timoteo|pedro|juan)\b",
        r"1 \1",
        folded,
    )

    tail_digits_pattern = (
        r"(\d{1,3}"
        r"(?:\s*[:;.]\s*\d{1,3}(?:\s*[-–—,]\s*\d{1,3})*"
        r"(?:\s*[;,]\s*\d{1,3}(?:\s*[:.]\s*\d{1,3})?(?:\s*[-–—,]\s*\d{1,3})*)*)?)"
    )

    for alias, canonical in BIBLE_BOOK_ALIASES:
        sep = r"\s*" if alias.endswith(".") else r"\s+"
        pattern = re.compile(
            r"(?:^|[\s|])" + re.escape(alias) + sep + tail_digits_pattern + r"(?=$|[\s.,;])"
        )
        m = pattern.search(folded)
        if m:
            tail = normalize_bible_ref_suffix(m.group(1))
            if tail:
                return f"{canonical} {tail}"
    return None


def extract_bible_reference_from_cover(
    ocr_result: Dict[str, Any],
    manifest_title: str,
) -> Tuple[Optional[str], bool, str]:
    width = float(ocr_result.get("width") or 1024.0)
    height = float(ocr_result.get("height") or 768.0)
    lines = ocr_result.get("lines") or []

    bottom_candidates: List[Dict[str, Any]] = []
    other_candidates: List[Dict[str, Any]] = []

    title_norm = normalize_for_similarity(manifest_title)

    for line in lines:
        raw_text = (line.get("text") or "").strip()
        if not raw_text:
            continue
        nx = float(line.get("x") or 0.0) / width
        ny = float(line.get("y") or 0.0) / height
        if ny >= 0.78 and nx >= 0.70 and is_aces_watermark(raw_text):
            continue
        if ny >= 0.65:
            bottom_candidates.append(line)
        else:
            other_candidates.append(line)

    bottom_candidates.sort(key=lambda item: (float(item.get("y") or 0.0), float(item.get("x") or 0.0)))
    bottom_texts = [(item.get("text") or "").strip() for item in bottom_candidates]

    for text in bottom_texts:
        ref = match_bible_reference(text)
        if ref:
            return ref, False, ""

    if len(bottom_texts) > 1:
        joined = " ".join(strip_cover_icon_prefix(t) for t in bottom_texts if t)
        ref = match_bible_reference(joined)
        if ref:
            return ref, False, ""

    for item in other_candidates:
        text = (item.get("text") or "").strip()
        if normalize_for_similarity(text) == title_norm:
            continue
        ref = match_bible_reference(text)
        if ref:
            return ref, False, ""

    meaningful_bottom = []
    for text in bottom_texts:
        stripped = strip_cover_icon_prefix(text)
        alpha_count = sum(1 for ch in stripped if ch.isalpha())
        if alpha_count >= 4 and not is_aces_watermark(stripped):
            meaningful_bottom.append(text)

    if meaningful_bottom:
        return None, True, " | ".join(meaningful_bottom)
    return None, False, ""


def parse_corner_marker(corner_lines: List[Dict[str, Any]]) -> Tuple[Optional[str], Optional[int]]:
    if not corner_lines:
        return None, None

    all_words: List[Dict[str, Any]] = []
    for line in corner_lines:
        words = line.get("words") or []
        if words:
            all_words.extend(words)
        else:
            all_words.append(
                {
                    "text": line.get("text") or "",
                    "x": line.get("x") or 0.0,
                    "y": line.get("y") or 0.0,
                }
            )

    all_words.sort(key=lambda w: (float(w.get("y") or 0.0), float(w.get("x") or 0.0)))
    combined_raw = " ".join(str(w.get("text") or "").strip() for w in all_words).strip()
    combined_folded = strip_accents(combined_raw).lower()
    compact_folded = re.sub(r"[^a-z0-9]", "", combined_folded)

    if re.search(r"\b(coro|coros|c0ro|cor0|c0r0|estribillo)\b", combined_folded) or compact_folded in {
        "coro",
        "coros",
        "c0ro",
        "cor0",
        "c0r0",
        "estribillo",
    }:
        return "chorus", None

    pipe_seen = False
    after_pipe_nums: List[int] = []
    any_nums: List[int] = []

    for word in all_words:
        raw_tok = str(word.get("text") or "").strip()
        if not raw_tok:
            continue
        if "|" in raw_tok or raw_tok in {"I", "l", "!"}:
            pipe_seen = True

        folded_tok = strip_accents(raw_tok).lower().strip("|.,:;•·")
        if folded_tok in {"coro", "coros", "c0ro", "cor0", "c0r0", "estribillo"}:
            return "chorus", None

        num_tok = raw_tok.strip("|.,:;()[] ")
        if re.match(r"^[Il!]\d$", num_tok):
            pipe_seen = True
            num_tok = num_tok[1:]

        if num_tok.isdigit():
            val = int(num_tok)
            if 1 <= val <= 25:
                any_nums.append(val)
                if pipe_seen:
                    after_pipe_nums.append(val)

    if after_pipe_nums:
        return "stanza", after_pipe_nums[-1]
    if any_nums:
        return "stanza", any_nums[-1]
    return None, None


def is_explicit_corner_artifact(text: str) -> bool:
    stripped = text.strip()
    if not stripped:
        return True
    if is_aces_watermark(stripped):
        return True
    folded = strip_accents(stripped).lower()
    if re.match(r"^[^\w]*(?:coro|coros|c0ro|cor0|c0r0|estribillo)[^\w]*$", folded):
        return True
    if re.match(r"^[^\w]*(?:\|\s*\d{1,2}|\d{1,2}\s*\|)[^\w]*$", stripped):
        return True
    if re.match(r"^[\W\d]+$", stripped):
        return True
    if len(stripped) <= 3 and sum(1 for c in stripped if c.isalpha()) <= 1:
        return True
    return False


def merge_row_fragments(lines: List[Dict[str, Any]]) -> List[str]:
    if not lines:
        return []
    ordered = sorted(lines, key=lambda l: (float(l.get("y") or 0.0), float(l.get("x") or 0.0)))
    rows: List[List[Dict[str, Any]]] = []

    for line in ordered:
        ly = float(line.get("y") or 0.0)
        lh = max(1.0, float(line.get("h") or 24.0))
        lcy = ly + lh / 2.0

        placed = False
        for row in reversed(rows):
            ref = row[0]
            ry = float(ref.get("y") or 0.0)
            rh = max(1.0, float(ref.get("h") or 24.0))
            rcy = ry + rh / 2.0
            if abs(lcy - rcy) < 0.45 * min(lh, rh):
                row.append(line)
                placed = True
                break
        if not placed:
            rows.append([line])

    merged_texts: List[str] = []
    for row in rows:
        row.sort(key=lambda item: float(item.get("x") or 0.0))
        joined = " ".join(str(item.get("text") or "").strip() for item in row if str(item.get("text") or "").strip())
        if joined:
            merged_texts.append(joined)
    return merged_texts


def clean_lyric_line(line: str) -> Optional[str]:
    s = re.sub(r"[ \t]+", " ", line).strip()
    if not s:
        return None
    s = re.sub(r"^[|•©·]+\s*", "", s)
    s = re.sub(r"\s*[|•©·]+$", "", s).strip()
    if not s or is_aces_watermark(s):
        return None

    folded = strip_accents(s).lower()
    if re.match(r"^(?:coro|estribillo)\s*:?$", folded):
        return None

    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    s = re.sub(r"([¡¿])\s+", r"\1", s)
    s = re.sub(r"([,;:])([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])", r"\1 \2", s)
    s = re.sub(r"[ \t]+", " ", s).strip()

    if not s or not any(ch.isalpha() for ch in s):
        return None
    return s


def extract_lyrics_from_slide(
    ocr_result: Dict[str, Any],
    manifest_width: Optional[int],
    manifest_height: Optional[int],
) -> Dict[str, Any]:
    error = ocr_result.get("error")
    if error:
        return {
            "marker": (None, None),
            "lines": [],
            "text": "",
            "rawText": "",
            "flags": ["ocr_error", "empty_lyrics"],
            "error": str(error),
        }

    width = float(ocr_result.get("width") or manifest_width or 1024.0)
    height = float(ocr_result.get("height") or manifest_height or 768.0)
    raw_lines = ocr_result.get("lines") or []
    raw_text = "\n".join(
        str(item.get("text") or "").strip()
        for item in raw_lines
        if str(item.get("text") or "").strip()
    )

    corner_lines: List[Dict[str, Any]] = []
    body_lines: List[Dict[str, Any]] = []
    explicit_chorus_header = False

    for line in raw_lines:
        txt = str(line.get("text") or "").strip()
        if not txt:
            continue
        x = float(line.get("x") or 0.0)
        y = float(line.get("y") or 0.0)
        w = float(line.get("w") or 0.0)
        nx = x / width
        ny = y / height
        nx2 = (x + w) / width

        if ny >= 0.78 and nx >= 0.70 and (is_aces_watermark(txt) or len(txt) <= 8):
            continue

        if (ny >= 0.82 and nx2 <= 0.40) or (
            ny >= 0.75 and nx2 <= 0.38 and is_explicit_corner_artifact(txt)
        ):
            corner_lines.append(line)
            continue

        folded = strip_accents(txt).lower()
        if (ny <= 0.14 or ny >= 0.75) and re.match(
            r"^[^\w]*(?:coro|coros|estribillo)\s*:?[^\w]*$", folded
        ):
            explicit_chorus_header = True
            continue

        if (ny <= 0.12 or ny >= 0.78) and is_explicit_corner_artifact(txt):
            continue

        body_lines.append(line)

    marker = parse_corner_marker(corner_lines)
    if marker[0] is None and explicit_chorus_header:
        marker = ("chorus", None)

    merged_rows = merge_row_fragments(body_lines)
    cleaned_lines: List[str] = []
    for row_text in merged_rows:
        cleaned = clean_lyric_line(row_text)
        if cleaned:
            cleaned_lines.append(cleaned)

    flags: List[str] = []
    if not cleaned_lines and raw_lines:
        fallback_lines = []
        for row_text in merge_row_fragments(raw_lines):
            cleaned = clean_lyric_line(row_text)
            if cleaned:
                fallback_lines.append(cleaned)
        if fallback_lines:
            cleaned_lines = fallback_lines
            flags.append("empty_after_clean")

    if not cleaned_lines:
        flags.append("empty_lyrics")

    text = "\n".join(cleaned_lines)
    return {
        "marker": marker,
        "lines": cleaned_lines,
        "text": text,
        "rawText": raw_text,
        "flags": flags,
        "error": None,
    }


def detect_text_quality_flags(
    hymn_number: int,
    slide_index: int,
    lines: List[str],
    text: str,
    existing_flags: List[str],
) -> List[str]:
    if f"{hymn_number}:{slide_index}" in MANUAL_SLIDE_OVERRIDES:
        return []
    flags = list(existing_flags)
    if slide_index < 2:
        return flags

    if not lines or not text.strip():
        if "empty_lyrics" not in flags:
            flags.append("empty_lyrics")
        return flags

    if hymn_number != 614 and (len(text) < 20 or len(lines) < 2):
        flags.append("very_short_slide")

    has_weird = bool(WEIRD_CHAR_RE.search(text)) or bool(DIGIT_RE.search(text))
    if not has_weird:
        for ch in text:
            if ch not in ALLOWED_TEXT_CHARS:
                has_weird = True
                break
    if has_weird:
        flags.append("weird_chars")

    deduped: List[str] = []
    for flag in flags:
        if flag not in deduped:
            deduped.append(flag)
    return deduped


def assemble_hymn_from_ocr(
    raw_hymn: Dict[str, Any],
    ocr_by_slide_index: Dict[int, Dict[str, Any]],
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    number = int(raw_hymn["number"])
    padded = str(raw_hymn["paddedNumber"])
    title = str(raw_hymn["title"])
    sync_status = str(raw_hymn.get("syncStatus") or "ok")
    audio = build_audio_block(raw_hymn.get("audio") or {})

    bible_reference: Optional[str] = None
    slides_out: List[Dict[str, Any]] = []
    slide_reviews: List[Dict[str, Any]] = []

    stanza_counter = 0
    current_kind: Optional[str] = None
    current_label: Optional[str] = None
    chorus_signatures: List[str] = []

    raw_slides = raw_hymn.get("slides") or []
    for idx_pos, raw_slide in enumerate(raw_slides):
        slide_index = int(raw_slide.get("index") or (idx_pos + 1))
        slide_file_name = posixpath.basename(str(raw_slide.get("file") or f"{slide_index:02d}.jpg"))
        ocr_res = ocr_by_slide_index.get(slide_index) or {
            "width": raw_slide.get("width") or 1024,
            "height": raw_slide.get("height") or 768,
            "error": "Missing OCR result",
            "lines": [],
        }

        if slide_index == 1:
            cover_flags: List[str] = []
            cover_override = COVER_BIBLE_REFS.get(str(number))
            if cover_override:
                bible_reference = cover_override
                raw_cover_note = ""
            elif ocr_res.get("error"):
                cover_flags.append("ocr_error")
                raw_cover_note = str(ocr_res["error"])
            else:
                bib_ref, missing_ref_flag, raw_bottom = extract_bible_reference_from_cover(
                    ocr_res, title
                )
                bible_reference = bib_ref
                raw_cover_note = raw_bottom
                if missing_ref_flag:
                    cover_flags.append("missing_bible_ref_on_cover")

            slides_out.append(
                {
                    "index": 1,
                    "kind": "cover",
                    "label": "Portada",
                    "lines": [title],
                    "text": title,
                    "rawTimestamp": raw_slide.get("rawTimestamp"),
                    "startMs": raw_slide.get("startMs"),
                    "endMs": raw_slide.get("endMs"),
                    "durationMs": raw_slide.get("durationMs"),
                }
            )
            if cover_flags:
                slide_reviews.append(
                    {
                        "index": 1,
                        "file": slide_file_name,
                        "kind": "cover",
                        "label": "Portada",
                        "flags": cover_flags,
                        "text": title,
                        "rawText": raw_cover_note,
                    }
                )
            continue

        extracted = extract_lyrics_from_slide(
            ocr_res,
            raw_slide.get("width"),
            raw_slide.get("height"),
        )
        override_key = f"{number}:{slide_index}"
        manual_override = MANUAL_SLIDE_OVERRIDES.get(override_key)
        if manual_override:
            lines = list(manual_override["lines"])
            text = "\n".join(lines)
            override_kind = manual_override.get("kind")
            override_label = manual_override.get("label")
            if override_kind == "chorus":
                marker_kind, marker_num = "chorus", None
            elif override_kind == "stanza":
                m_st = re.search(r"(\d+)", str(override_label or ""))
                marker_kind = "stanza"
                marker_num = int(m_st.group(1)) if m_st else None
            else:
                marker_kind, marker_num = extracted["marker"]
            extracted["flags"] = []
        else:
            marker_kind, marker_num = extracted["marker"]
            lines = extracted["lines"]
            text = extracted["text"]
        norm_text = normalize_for_similarity(text)

        if marker_kind == "chorus":
            kind = "chorus"
            label = "Coro"
            current_kind = "chorus"
            current_label = "Coro"
            if len(norm_text) >= 15 and norm_text not in chorus_signatures:
                chorus_signatures.append(norm_text)
        elif marker_kind == "stanza" and marker_num is not None:
            stanza_counter = marker_num
            kind = "stanza"
            label = f"Estrofa {stanza_counter}"
            current_kind = "stanza"
            current_label = label
        else:
            is_repeated_chorus = len(norm_text) >= 15 and any(
                SequenceMatcher(None, norm_text, sig).ratio() >= 0.85
                for sig in chorus_signatures
            )
            if is_repeated_chorus:
                kind = "chorus"
                label = "Coro"
                current_kind = "chorus"
                current_label = "Coro"
            elif current_kind == "stanza" and current_label is not None and slides_out:
                prev_text = slides_out[-1].get("text", "").strip()
                first_alpha = next((ch for ch in text if ch.isalpha()), "")
                is_continuation = bool(first_alpha and first_alpha.islower()) and not prev_text.endswith((".", "!", "?"))
                if is_continuation:
                    kind = "stanza"
                    label = current_label
                else:
                    stanza_counter += 1
                    kind = "stanza"
                    label = f"Estrofa {stanza_counter}"
                    current_kind = "stanza"
                    current_label = label
            elif current_kind == "chorus" and slides_out:
                prev_text = slides_out[-1].get("text", "").strip()
                first_alpha = next((ch for ch in text if ch.isalpha()), "")
                is_continuation = bool(first_alpha and first_alpha.islower()) and not prev_text.endswith((".", "!", "?"))
                if is_continuation:
                    kind = "chorus"
                    label = "Coro"
                else:
                    stanza_counter += 1
                    kind = "stanza"
                    label = f"Estrofa {stanza_counter}"
                    current_kind = "stanza"
                    current_label = label
            else:
                stanza_counter = max(1, stanza_counter + 1)
                kind = "stanza"
                label = f"Estrofa {stanza_counter}"
                current_kind = "stanza"
                current_label = label

        flags = (
            []
            if manual_override
            else detect_text_quality_flags(
                number, slide_index, lines, text, extracted["flags"]
            )
        )

        slides_out.append(
            {
                "index": slide_index,
                "kind": kind,
                "label": label,
                "lines": lines,
                "text": text,
                "rawTimestamp": raw_slide.get("rawTimestamp"),
                "startMs": raw_slide.get("startMs"),
                "endMs": raw_slide.get("endMs"),
                "durationMs": raw_slide.get("durationMs"),
            }
        )

        if flags:
            slide_reviews.append(
                {
                    "index": slide_index,
                    "file": slide_file_name,
                    "kind": kind,
                    "label": label,
                    "flags": flags,
                    "text": text,
                    "rawText": extracted["rawText"],
                    "error": extracted["error"],
                }
            )

    hymn_entry = {
        "number": number,
        "paddedNumber": padded,
        "title": title,
        "bibleReference": bible_reference,
        "syncStatus": sync_status,
        "audio": audio,
        "slides": slides_out,
    }
    return hymn_entry, slide_reviews


def to_individual_hymn_payload(hymn_entry: Dict[str, Any]) -> Dict[str, Any]:
    payload = {"schemaVersion": SCHEMA_VERSION}
    for key in (
        "number",
        "paddedNumber",
        "title",
        "bibleReference",
        "syncStatus",
        "audio",
        "slides",
    ):
        payload[key] = copy.deepcopy(hymn_entry[key])
    return payload


def to_master_hymn_payload(hymn_entry: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "number": hymn_entry["number"],
        "paddedNumber": hymn_entry["paddedNumber"],
        "title": hymn_entry["title"],
        "bibleReference": hymn_entry["bibleReference"],
        "syncStatus": hymn_entry["syncStatus"],
        "audio": hymn_entry["audio"],
        "slides": hymn_entry["slides"],
    }


def find_forbidden_paths(obj: Any, path_prefix: str = "$") -> List[str]:
    hits: List[str] = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            hits.extend(find_forbidden_paths(v, f"{path_prefix}.{k}"))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            hits.extend(find_forbidden_paths(v, f"{path_prefix}[{i}]"))
    elif isinstance(obj, str):
        lower = obj.lower()
        for token in FORBIDDEN_PATH_TOKENS:
            if token in lower:
                hits.append(f"{path_prefix} contains forbidden token '{token}': {obj!r}")
    return hits


def validate_hymn_entry(
    hymn: Any,
    expected_manifest_hymn: Optional[Dict[str, Any]] = None,
    require_schema_version: bool = False,
) -> List[str]:
    errors: List[str] = []
    if not isinstance(hymn, dict):
        return ["Hymn entry is not a JSON object"]

    if require_schema_version and hymn.get("schemaVersion") != SCHEMA_VERSION:
        errors.append(
            f"schemaVersion expected '{SCHEMA_VERSION}', got {hymn.get('schemaVersion')!r}"
        )

    number = hymn.get("number")
    padded = hymn.get("paddedNumber")
    if not isinstance(number, int) or isinstance(number, bool) or number <= 0:
        errors.append(f"Invalid number: {number!r}")
        return errors

    expected_padded = f"{number:03d}"
    if padded != expected_padded:
        errors.append(f"#{expected_padded}: paddedNumber expected '{expected_padded}', got {padded!r}")

    title = hymn.get("title")
    if not isinstance(title, str) or not title.strip():
        errors.append(f"#{expected_padded}: title must be a non-empty string")

    bible_ref = hymn.get("bibleReference")
    if bible_ref is not None and (not isinstance(bible_ref, str) or not bible_ref.strip()):
        errors.append(f"#{expected_padded}: bibleReference must be null or non-empty string")

    sync_status = hymn.get("syncStatus")
    if sync_status not in VALID_SYNC_STATUSES:
        errors.append(f"#{expected_padded}: invalid syncStatus {sync_status!r}")

    audio = hymn.get("audio")
    if not isinstance(audio, dict):
        errors.append(f"#{expected_padded}: audio must be an object")
    else:
        for track_key in ("sung", "instrumental"):
            track = audio.get(track_key)
            if track is not None:
                if not isinstance(track, dict):
                    errors.append(f"#{expected_padded}: audio.{track_key} must be object or null")
                else:
                    file_val = track.get("file")
                    if not isinstance(file_val, str) or not file_val.strip():
                        errors.append(f"#{expected_padded}: audio.{track_key}.file must be non-empty")
                    elif "/" in file_val or "\\" in file_val:
                        errors.append(f"#{expected_padded}: audio.{track_key}.file must be basename only: {file_val!r}")
                    dur = track.get("durationMs")
                    if dur is not None and (not isinstance(dur, (int, float)) or isinstance(dur, bool) or dur < 0):
                        errors.append(f"#{expected_padded}: audio.{track_key}.durationMs invalid: {dur!r}")

    slides = hymn.get("slides")
    if not isinstance(slides, list) or len(slides) == 0:
        errors.append(f"#{expected_padded}: slides must be a non-empty list")
    else:
        if expected_manifest_hymn is not None:
            expected_count = int(expected_manifest_hymn.get("slideCount") or len(expected_manifest_hymn.get("slides") or []))
            if len(slides) != expected_count:
                errors.append(f"#{expected_padded}: expected {expected_count} slides, got {len(slides)}")

        for idx, slide in enumerate(slides):
            if not isinstance(slide, dict):
                errors.append(f"#{expected_padded} slide[{idx}]: not an object")
                continue
            s_index = slide.get("index")
            if s_index != idx + 1:
                errors.append(f"#{expected_padded} slide[{idx}]: index expected {idx + 1}, got {s_index!r}")
            kind = slide.get("kind")
            if kind not in VALID_SLIDE_KINDS:
                errors.append(f"#{expected_padded} slide {s_index}: invalid kind {kind!r}")
            label = slide.get("label")
            if not isinstance(label, str) or not label.strip():
                errors.append(f"#{expected_padded} slide {s_index}: empty label")
            lines = slide.get("lines")
            text = slide.get("text")
            if not isinstance(lines, list) or len(lines) == 0 or any(not isinstance(l, str) or not l.strip() for l in lines):
                errors.append(f"#{expected_padded} slide {s_index}: lines must be a non-empty list of non-empty strings")
            if not isinstance(text, str) or not text.strip():
                errors.append(f"#{expected_padded} slide {s_index}: text must be a non-empty string")
            elif isinstance(lines, list) and text != "\n".join(str(l) for l in lines):
                errors.append(f"#{expected_padded} slide {s_index}: text does not match joined lines")

            raw_ts = slide.get("rawTimestamp")
            if raw_ts is not None and not isinstance(raw_ts, str):
                errors.append(f"#{expected_padded} slide {s_index}: invalid rawTimestamp {raw_ts!r}")

            start_ms = slide.get("startMs")
            end_ms = slide.get("endMs")
            duration_ms = slide.get("durationMs")
            for t_name, t_val in (("startMs", start_ms), ("endMs", end_ms), ("durationMs", duration_ms)):
                if t_val is not None and (not isinstance(t_val, (int, float)) or isinstance(t_val, bool) or t_val < 0):
                    errors.append(f"#{expected_padded} slide {s_index}: negative/invalid {t_name}: {t_val!r}")
            if (
                isinstance(start_ms, (int, float))
                and isinstance(end_ms, (int, float))
                and end_ms < start_ms
            ):
                errors.append(
                    f"#{expected_padded} slide {s_index}: inverted timing endMs ({end_ms}) < startMs ({start_ms})"
                )

    errors.extend(find_forbidden_paths(hymn, f"#{expected_padded}"))
    return errors


def load_seed_entries(seed_path: Path) -> Dict[int, Dict[str, Any]]:
    if not seed_path.exists():
        return {}
    data = read_json(seed_path)
    entries: Dict[int, Dict[str, Any]] = {}
    for item in data.get("hymns") or []:
        if isinstance(item, dict) and isinstance(item.get("number"), int):
            num = item["number"]
            if num in PROTECTED_SEED_NUMBERS:
                entries[num] = to_master_hymn_payload(item)
    return entries


def save_seed_reference_snapshot(cache_dir: Path, seed_entries: Dict[int, Dict[str, Any]]) -> None:
    if not seed_entries:
        return
    ref_path = cache_dir / "seed_reference.json"
    if ref_path.exists():
        return
    write_json_atomic(
        ref_path,
        {
            "schemaVersion": SCHEMA_VERSION,
            "hymns": [seed_entries[n] for n in sorted(seed_entries)],
        },
    )


def run_ps_ocr_batch(
    ps_worker: Path,
    batch_items: List[Dict[str, str]],
    batch_in_path: Path,
    batch_out_path: Path,
    language: str,
) -> Dict[str, Dict[str, Any]]:
    write_json_atomic(batch_in_path, batch_items)
    cmd = [
        "powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        str(ps_worker.resolve()),
        "-InputJson",
        str(batch_in_path.resolve()),
        "-OutputJson",
        str(batch_out_path.resolve()),
        "-Language",
        language,
    ]
    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"PowerShell OCR worker failed (exit {proc.returncode}):\n"
            f"STDOUT: {proc.stdout.strip()}\nSTDERR: {proc.stderr.strip()}"
        )
    if not batch_out_path.exists():
        raise RuntimeError(f"OCR worker did not create output JSON: {batch_out_path}")

    parsed = read_json(batch_out_path)
    results_by_id: Dict[str, Dict[str, Any]] = {}
    for item in parsed:
        if isinstance(item, dict) and "id" in item:
            results_by_id[str(item["id"])] = item
    return results_by_id


def chunk_hymns(hymns: List[Dict[str, Any]], batch_size: int) -> List[List[Dict[str, Any]]]:
    return [hymns[i : i + batch_size] for i in range(0, len(hymns), max(1, batch_size))]


def write_review_report(
    review_out: Path,
    manifest_hymns: List[Dict[str, Any]],
    hymns_dir: Path,
    cache_dir: Path,
    seed_numbers_preserved: Set[int],
) -> None:
    flag_counts: Dict[str, int] = {}
    total_slides_analyzed = 0
    processed_hymns = 0
    clean_hymns = 0
    incident_records: List[Dict[str, Any]] = []

    for raw_hymn in manifest_hymns:
        num = int(raw_hymn["number"])
        padded = str(raw_hymn["paddedNumber"])
        hymn_path = hymns_dir / f"{padded}.json"
        if not hymn_path.exists():
            continue

        processed_hymns += 1
        hymn_data = read_json(hymn_path)
        slides = hymn_data.get("slides") or []
        total_slides_analyzed += len(slides)

        if num in seed_numbers_preserved:
            clean_hymns += 1
            continue

        cache_path = cache_dir / f"{padded}.json"
        cached_reviews_by_idx: Dict[int, Dict[str, Any]] = {}
        if cache_path.exists():
            cached = read_json(cache_path)
            for rev in cached.get("reviews") or []:
                if isinstance(rev, dict) and isinstance(rev.get("index"), int):
                    cached_reviews_by_idx[rev["index"]] = rev

        hymn_incidents: List[Dict[str, Any]] = []
        raw_slides_by_idx = {
            int(s.get("index") or (i + 1)): s
            for i, s in enumerate(raw_hymn.get("slides") or [])
        }

        for slide in slides:
            s_idx = int(slide.get("index") or 0)
            cached_rev = cached_reviews_by_idx.get(s_idx)
            flags: List[str] = list(cached_rev.get("flags") or []) if cached_rev else []

            if s_idx >= 2:
                text = str(slide.get("text") or "")
                lines = slide.get("lines") or []
                recomputed = detect_text_quality_flags(num, s_idx, lines, text, [])
                for f in recomputed:
                    if f not in flags:
                        flags.append(f)
                flags = [
                    f
                    for f in flags
                    if f not in {"weird_chars", "very_short_slide", "empty_lyrics"}
                    or f in recomputed
                ]

            if flags:
                for f in flags:
                    flag_counts[f] = flag_counts.get(f, 0) + 1
                raw_slide_meta = raw_slides_by_idx.get(s_idx) or {}
                slide_file = posixpath.basename(
                    str(raw_slide_meta.get("file") or f"{s_idx:02d}.jpg")
                )
                hymn_incidents.append(
                    {
                        "index": s_idx,
                        "file": slide_file,
                        "label": slide.get("label") or "",
                        "flags": flags,
                        "text": str(slide.get("text") or ""),
                        "rawText": str(cached_rev.get("rawText") or "") if cached_rev else "",
                    }
                )

        if hymn_incidents:
            incident_records.append(
                {
                    "number": num,
                    "paddedNumber": padded,
                    "title": hymn_data.get("title") or raw_hymn.get("title") or "",
                    "incidents": hymn_incidents,
                }
            )
        else:
            clean_hymns += 1

    lines_md: List[str] = [
        "# Reporte de revisión OCR del himnario",
        "",
        f"- Generado: `{utc_now_iso()}`",
        f"- Total de himnos en manifiesto: **{len(manifest_hymns)}**",
        f"- Himnos procesados en `src/data/hymns`: **{processed_hymns}**",
        f"- Himnos semilla preservados: **{', '.join(f'#{n:03d}' for n in sorted(seed_numbers_preserved)) or 'ninguno'}**",
        f"- Total de diapositivas analizadas: **{total_slides_analyzed}**",
        f"- Himnos limpios sin incidencias: **{clean_hymns}**",
        f"- Himnos con incidencias para revisión: **{len(incident_records)}**",
        "",
        "## Desglose de incidencias",
        "",
    ]

    if flag_counts:
        for flag_name, count in sorted(flag_counts.items(), key=lambda kv: (-kv[1], kv[0])):
            lines_md.append(f"- `{flag_name}`: **{count}**")
    else:
        lines_md.append("- Sin incidencias detectadas.")

    lines_md.extend(["", "## Himnos y diapositivas para revisar", ""])

    if not incident_records:
        lines_md.append("No se detectaron incidencias de OCR en los himnos procesados.")
    else:
        for rec in incident_records:
            lines_md.append(f"### #{rec['paddedNumber']} — {rec['title']}")
            lines_md.append("")
            for inc in rec["incidents"]:
                flags_str = ", ".join(f"`{f}`" for f in inc["flags"])
                lines_md.append(
                    f"- **{inc['file']}** ({inc['label']}) — Banderas: {flags_str}"
                )
                snippet = inc["text"].strip()
                if snippet:
                    quoted = " / ".join(line.strip() for line in snippet.splitlines() if line.strip())
                    lines_md.append(f"  - Texto extraído: `{quoted}`")
                raw_snippet = inc.get("rawText", "").strip()
                if raw_snippet and raw_snippet != snippet:
                    raw_quoted = " / ".join(line.strip() for line in raw_snippet.splitlines() if line.strip())
                    lines_md.append(f"  - OCR crudo: `{raw_quoted}`")
            lines_md.append("")

    review_out.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = review_out.with_suffix(review_out.suffix + ".tmp")
    with tmp_path.open("w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines_md).rstrip() + "\n")
    os.replace(tmp_path, review_out)


def assemble_master_file(
    hymns_dir: Path,
    master_out: Path,
    seed_entries: Dict[int, Dict[str, Any]],
    preserve_seed: bool,
) -> int:
    by_number: Dict[int, Dict[str, Any]] = {}

    if hymns_dir.exists():
        for path in sorted(hymns_dir.glob("*.json")):
            if not re.match(r"^\d{3}\.json$", path.name):
                continue
            data = read_json(path)
            if isinstance(data, dict) and isinstance(data.get("number"), int):
                by_number[data["number"]] = to_master_hymn_payload(data)

    if preserve_seed:
        for num, seed_entry in seed_entries.items():
            by_number[num] = to_master_hymn_payload(seed_entry)

    ordered = [by_number[n] for n in sorted(by_number)]
    master_payload = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": utc_now_iso(),
        "hymns": ordered,
    }
    write_json_atomic(master_out, master_payload)
    return len(ordered)


def run_validation(
    manifest_hymns: List[Dict[str, Any]],
    hymns_dir: Path,
    master_out: Path,
    seed_path: Path,
    cache_dir: Path,
    scoped_numbers: Optional[Set[int]],
    allow_modified_seed: bool,
) -> bool:
    manifest_by_num = {int(h["number"]): h for h in manifest_hymns}
    all_errors: List[str] = []

    target_numbers = (
        sorted(scoped_numbers)
        if scoped_numbers is not None
        else sorted(manifest_by_num.keys())
    )

    individual_by_num: Dict[int, Dict[str, Any]] = {}
    for num in target_numbers:
        padded = f"{num:03d}"
        h_path = hymns_dir / f"{padded}.json"
        if not h_path.exists():
            all_errors.append(f"Missing individual hymn JSON: {h_path}")
            continue
        try:
            data = read_json(h_path)
        except Exception as exc:
            all_errors.append(f"Invalid JSON in {h_path}: {exc}")
            continue
        individual_by_num[num] = data
        all_errors.extend(
            validate_hymn_entry(
                data,
                expected_manifest_hymn=manifest_by_num.get(num),
                require_schema_version=True,
            )
        )

    if not master_out.exists():
        all_errors.append(f"Missing master JSON: {master_out}")
        master_data = None
    else:
        try:
            master_data = read_json(master_out)
        except Exception as exc:
            all_errors.append(f"Invalid JSON in {master_out}: {exc}")
            master_data = None

    master_by_num: Dict[int, Dict[str, Any]] = {}
    if isinstance(master_data, dict):
        if master_data.get("schemaVersion") != SCHEMA_VERSION:
            all_errors.append(
                f"Master schemaVersion expected '{SCHEMA_VERSION}', got {master_data.get('schemaVersion')!r}"
            )
        if not isinstance(master_data.get("generatedAt"), str) or not master_data["generatedAt"]:
            all_errors.append("Master generatedAt must be a non-empty string")
        master_hymns = master_data.get("hymns")
        if not isinstance(master_hymns, list):
            all_errors.append("Master hymns must be a list")
        else:
            prev_num = 0
            for item in master_hymns:
                num = item.get("number") if isinstance(item, dict) else None
                if isinstance(num, int):
                    if num <= prev_num:
                        all_errors.append(f"Master hymns not strictly sorted near #{num:03d}")
                    prev_num = num
                    master_by_num[num] = item
                if scoped_numbers is None or (isinstance(num, int) and num in scoped_numbers):
                    all_errors.extend(
                        validate_hymn_entry(
                            item,
                            expected_manifest_hymn=manifest_by_num.get(num) if isinstance(num, int) else None,
                            require_schema_version=False,
                        )
                    )

            if scoped_numbers is None and len(master_hymns) != len(manifest_hymns):
                all_errors.append(
                    f"Master contains {len(master_hymns)} hymns, expected {len(manifest_hymns)}"
                )

            for num, ind_data in individual_by_num.items():
                if num not in master_by_num:
                    all_errors.append(f"Hymn #{num:03d} present in hymns dir but missing from master")
                elif to_master_hymn_payload(ind_data) != master_by_num[num]:
                    all_errors.append(f"Hymn #{num:03d} in master differs from individual file")

    if not allow_modified_seed:
        ref_snapshot = cache_dir / "seed_reference.json"
        ref_entries: Dict[int, Dict[str, Any]] = {}
        if ref_snapshot.exists():
            ref_entries = load_seed_entries(ref_snapshot)
        elif seed_path.exists() and seed_path.resolve() != master_out.resolve():
            ref_entries = load_seed_entries(seed_path)

        for seed_num in sorted(PROTECTED_SEED_NUMBERS):
            if scoped_numbers is not None and seed_num not in scoped_numbers and seed_num not in master_by_num:
                continue
            if seed_num not in master_by_num:
                all_errors.append(f"Verified seed hymn #{seed_num:03d} missing from master")
            elif seed_num in ref_entries and master_by_num[seed_num] != ref_entries[seed_num]:
                all_errors.append(
                    f"Verified seed hymn #{seed_num:03d} in master does not match original seed sample"
                )

        if 1 in master_by_num:
            h1 = master_by_num[1]
            if h1.get("title") != "Cantad alegres al Señor" or h1.get("bibleReference") != "Salmo 100:1-5" or len(h1.get("slides") or []) != 4:
                all_errors.append("Seed hymn #001 failed canonical sample check")
        if 150 in master_by_num:
            h150 = master_by_num[150]
            if h150.get("title") != "A Cristo doy mi canto" or h150.get("bibleReference") != "Salmo 34:1-3" or len(h150.get("slides") or []) != 9:
                all_errors.append("Seed hymn #150 failed canonical sample check")

    checked_count = len(target_numbers)
    if all_errors:
        print(f"[VALIDATION FAILED] Checked {checked_count} hymn(s), found {len(all_errors)} error(s):")
        for err in all_errors[:50]:
            print(f"  - {err}")
        if len(all_errors) > 50:
            print(f"  ... and {len(all_errors) - 50} more error(s).")
        return False

    print(
        f"[VALIDATION PASSED] Verified {checked_count} individual hymn(s) and master output "
        f"({len(master_by_num)} hymn(s) in {master_out})."
    )
    return True


def is_existing_hymn_valid(
    hymn_path: Path,
    manifest_hymn: Dict[str, Any],
) -> bool:
    if not hymn_path.exists():
        return False
    try:
        data = read_json(hymn_path)
    except Exception:
        return False
    return len(validate_hymn_entry(data, manifest_hymn, require_schema_version=True)) == 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Resumable batch OCR extractor for legacy Flash hymnal slides."
    )
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE_DIR, help="Read-only source directory (default: d:\\HIMNARIO)")
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST_PATH, help="Input hymnal_manifest.json")
    parser.add_argument("--seed", type=Path, default=DEFAULT_SEED_PATH, help="Verified seed lyrics JSON (#001, #150)")
    parser.add_argument("--hymns-dir", type=Path, default=DEFAULT_HYMNS_DIR, help="Directory for per-hymn JSON files")
    parser.add_argument("--master-out", type=Path, default=DEFAULT_MASTER_OUT, help="Assembled master JSON output")
    parser.add_argument("--review-out", type=Path, default=DEFAULT_REVIEW_OUT, help="Markdown OCR review report")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR, help="Raw OCR & review cache directory")
    parser.add_argument("--ps-worker", type=Path, default=DEFAULT_PS_WORKER, help="Path to win_ocr_batch.ps1")
    parser.add_argument("--language", default="es-ES", help="Windows OCR language tag (default: es-ES)")
    parser.add_argument("--workers", type=int, default=4, help="Parallel PowerShell worker count (default: 4)")
    parser.add_argument("--batch-size", type=int, default=25, help="Hymns per worker batch (default: 25)")
    parser.add_argument("--limit", type=int, default=None, help="Maximum number of hymns to process")
    parser.add_argument("--hymns", type=str, default=None, help="Comma-separated hymn numbers/ranges (e.g. 1,2,150 or 1-20)")
    parser.add_argument("--force", action="store_true", help="Re-OCR hymns even if valid individual JSON already exists")
    parser.add_argument("--force-seed", action="store_true", help="Allow overwriting protected seed hymns (#001, #150)")
    parser.add_argument("--reclean", action="store_true", help="Re-clean from cached raw OCR without calling PowerShell")
    parser.add_argument("--validate-only", action="store_true", help="Validate existing outputs without running OCR")
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if not args.manifest.exists():
        print(f"Manifest not found: {args.manifest}", file=sys.stderr)
        return 1

    manifest_data = read_json(args.manifest)
    manifest_hymns: List[Dict[str, Any]] = manifest_data.get("hymns") or []
    if not manifest_hymns:
        print("Manifest contains no hymns.", file=sys.stderr)
        return 1

    selected_set = parse_hymn_filter(args.hymns)
    target_hymns = [
        h for h in manifest_hymns
        if selected_set is None or int(h["number"]) in selected_set
    ]
    if args.limit is not None:
        target_hymns = target_hymns[: max(0, args.limit)]

    scoped_numbers: Optional[Set[int]] = None
    if selected_set is not None or args.limit is not None:
        scoped_numbers = {int(h["number"]) for h in target_hymns}

    if args.validate_only:
        ok = run_validation(
            manifest_hymns=manifest_hymns,
            hymns_dir=args.hymns_dir,
            master_out=args.master_out,
            seed_path=args.seed,
            cache_dir=args.cache_dir,
            scoped_numbers=scoped_numbers,
            allow_modified_seed=args.force_seed,
        )
        return 0 if ok else 1

    if not args.source.exists():
        print(f"Source directory not found: {args.source}", file=sys.stderr)
        return 1
    if not args.ps_worker.exists() and not args.reclean:
        print(f"PowerShell OCR worker not found: {args.ps_worker}", file=sys.stderr)
        return 1

    args.hymns_dir.mkdir(parents=True, exist_ok=True)
    args.cache_dir.mkdir(parents=True, exist_ok=True)

    ref_snapshot_path = args.cache_dir / "seed_reference.json"
    if args.seed.resolve() == args.master_out.resolve() and ref_snapshot_path.exists():
        seed_entries = load_seed_entries(ref_snapshot_path)
    else:
        seed_entries = load_seed_entries(args.seed)
        save_seed_reference_snapshot(args.cache_dir, seed_entries)
    if not seed_entries and ref_snapshot_path.exists():
        seed_entries = load_seed_entries(ref_snapshot_path)

    preserved_seeds: Set[int] = set()
    if not args.force_seed:
        for seed_num, seed_entry in seed_entries.items():
            preserved_seeds.add(seed_num)
            seed_out = args.hymns_dir / f"{seed_num:03d}.json"
            if not seed_out.exists() or args.force:
                write_json_atomic(seed_out, to_individual_hymn_payload(seed_entry))

    hymns_to_ocr: List[Dict[str, Any]] = []
    skipped_resume = 0
    recleaned_count = 0

    for raw_hymn in target_hymns:
        num = int(raw_hymn["number"])
        padded = str(raw_hymn["paddedNumber"])
        hymn_out = args.hymns_dir / f"{padded}.json"
        cache_path = args.cache_dir / f"{padded}.json"

        if num in PROTECTED_SEED_NUMBERS and not args.force_seed and num in seed_entries:
            if not hymn_out.exists():
                write_json_atomic(hymn_out, to_individual_hymn_payload(seed_entries[num]))
            skipped_resume += 1
            continue

        if args.reclean and cache_path.exists():
            cached = read_json(cache_path)
            ocr_by_idx = {
                int(k): v for k, v in (cached.get("ocrSlides") or {}).items()
            }
            hymn_entry, reviews = assemble_hymn_from_ocr(raw_hymn, ocr_by_idx)
            write_json_atomic(hymn_out, to_individual_hymn_payload(hymn_entry))
            write_json_atomic(
                cache_path,
                {
                    "number": num,
                    "paddedNumber": padded,
                    "ocrSlides": cached.get("ocrSlides") or {},
                    "reviews": reviews,
                },
            )
            recleaned_count += 1
            continue

        if not args.force and is_existing_hymn_valid(hymn_out, raw_hymn):
            skipped_resume += 1
            continue

        hymns_to_ocr.append(raw_hymn)

    print(
        f"Hymns targeted: {len(target_hymns)} | Resumed/skipped: {skipped_resume} | "
        f"Recleaned: {recleaned_count} | Pending OCR: {len(hymns_to_ocr)}"
    )

    if hymns_to_ocr:
        DEFAULT_TMP_DIR.mkdir(parents=True, exist_ok=True)
        batches = chunk_hymns(hymns_to_ocr, args.batch_size)
        worker_count = max(1, min(args.workers, len(batches)))
        total_pending = len(hymns_to_ocr)
        completed_hymns = 0

        def process_batch(batch_idx: int, batch_hymns: List[Dict[str, Any]]) -> Tuple[int, int]:
            batch_items: List[Dict[str, str]] = []
            for raw_hymn in batch_hymns:
                padded = str(raw_hymn["paddedNumber"])
                for idx_pos, raw_slide in enumerate(raw_hymn.get("slides") or []):
                    slide_idx = int(raw_slide.get("index") or (idx_pos + 1))
                    rel_parts = str(raw_slide["file"]).replace("\\", "/").split("/")
                    img_path = args.source.joinpath(*rel_parts)
                    batch_items.append(
                        {
                            "id": f"{padded}:{slide_idx}",
                            "path": str(img_path),
                        }
                    )

            batch_in = DEFAULT_TMP_DIR / f"batch_{os.getpid()}_{batch_idx}_in.json"
            batch_out = DEFAULT_TMP_DIR / f"batch_{os.getpid()}_{batch_idx}_out.json"
            try:
                ocr_results = run_ps_ocr_batch(
                    ps_worker=args.ps_worker,
                    batch_items=batch_items,
                    batch_in_path=batch_in,
                    batch_out_path=batch_out,
                    language=args.language,
                )
            finally:
                for tmp_file in (batch_in, batch_out):
                    if tmp_file.exists():
                        try:
                            tmp_file.unlink()
                        except OSError:
                            pass

            for raw_hymn in batch_hymns:
                num = int(raw_hymn["number"])
                padded = str(raw_hymn["paddedNumber"])
                ocr_by_idx: Dict[int, Dict[str, Any]] = {}
                for idx_pos, raw_slide in enumerate(raw_hymn.get("slides") or []):
                    slide_idx = int(raw_slide.get("index") or (idx_pos + 1))
                    key = f"{padded}:{slide_idx}"
                    if key in ocr_results:
                        ocr_by_idx[slide_idx] = ocr_results[key]

                hymn_entry, reviews = assemble_hymn_from_ocr(raw_hymn, ocr_by_idx)
                write_json_atomic(
                    args.hymns_dir / f"{padded}.json",
                    to_individual_hymn_payload(hymn_entry),
                )
                write_json_atomic(
                    args.cache_dir / f"{padded}.json",
                    {
                        "number": num,
                        "paddedNumber": padded,
                        "ocrSlides": {str(k): v for k, v in ocr_by_idx.items()},
                        "reviews": reviews,
                    },
                )

            return len(batch_hymns), len(batch_items)

        with concurrent.futures.ThreadPoolExecutor(max_workers=worker_count) as executor:
            future_to_idx = {
                executor.submit(process_batch, idx, batch): idx
                for idx, batch in enumerate(batches)
            }
            for future in concurrent.futures.as_completed(future_to_idx):
                batch_hymn_count, batch_slide_count = future.result()
                completed_hymns += batch_hymn_count
                print(
                    f"  Progress: {completed_hymns}/{total_pending} hymn(s) OCR'd "
                    f"(batch of {batch_slide_count} slides completed)."
                )

        if DEFAULT_TMP_DIR.exists():
            try:
                DEFAULT_TMP_DIR.rmdir()
            except OSError:
                pass

    master_count = assemble_master_file(
        hymns_dir=args.hymns_dir,
        master_out=args.master_out,
        seed_entries=seed_entries,
        preserve_seed=not args.force_seed,
    )
    print(f"Assembled master file {args.master_out} with {master_count} hymn(s).")

    write_review_report(
        review_out=args.review_out,
        manifest_hymns=manifest_hymns,
        hymns_dir=args.hymns_dir,
        cache_dir=args.cache_dir,
        seed_numbers_preserved=preserved_seeds,
    )
    print(f"Wrote OCR review report: {args.review_out}")

    ok = run_validation(
        manifest_hymns=manifest_hymns,
        hymns_dir=args.hymns_dir,
        master_out=args.master_out,
        seed_path=args.seed,
        cache_dir=args.cache_dir,
        scoped_numbers=scoped_numbers,
        allow_modified_seed=args.force_seed,
    )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
