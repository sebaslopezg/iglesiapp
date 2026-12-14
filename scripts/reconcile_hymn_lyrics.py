#!/usr/bin/env python3
import argparse
import copy
import datetime
import json
import os
import re
import sqlite3
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple


DEFAULT_DB_PATH = Path(
    r"C:\Users\Sebas\.gemini\antigravity\brain\58047a9a-c47e-49b3-8f8d-d4ca4665cabf\scratch\himnario_ref.db"
)
DEFAULT_HYMNS_DIR = Path("src/data/hymns")
DEFAULT_REPORT_PATH = Path(
    r"C:\Users\Sebas\.gemini\antigravity\brain\58047a9a-c47e-49b3-8f8d-d4ca4665cabf\scratch\reconcile_report.json"
)

LEADING_PUNCT = set("¡¿“‘(\"'«")
TRAILING_PUNCT = set(".,;:!?!”’)\"'»…")
SPANISH_DIACRITICS = set("áéíóúüñÁÉÍÓÚÜÑ")
WORD_RE = re.compile(r"[A-Za-záéíóúüñÁÉÍÓÚÜÑ]+")

OCR_CHAR_MAP = str.maketrans(
    {
        "v": "r",
        "m": "n",
        "w": "rv",
        "l": "i",
        "t": "l",
        "g": "q",
    }
)


@dataclass
class RefToken:
    tok_idx: int
    seq_idx: int
    verse_num: int
    line_idx: int
    local_line_idx: int
    char_start: int
    char_end: int
    orig: str
    folded: str


@dataclass
class RefStream:
    hymn_number: int
    title: str
    seq_items: List[Tuple[int, int, int, str]]
    lines: List[Tuple[int, int, int, str]]
    tokens: List[RefToken]
    seq_token_bounds: List[Tuple[int, int]]
    compact: str
    char_to_tok: List[int]


@dataclass
class SpanCandidate:
    seq_start: int
    seq_end: int
    verse_num: int
    raw_tok_start: int
    raw_tok_end: int
    precision: float
    recall: float
    density: float
    trigram_sim: float
    score: float
    method: str


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fold_text(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def read_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    with tmp_path.open("w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    os.replace(tmp_path, path)


def parse_hymn_filter(raw_filter: Optional[str]) -> Optional[Set[int]]:
    if not raw_filter:
        return None
    selected: Set[int] = set()
    for part in raw_filter.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            left, right = token.split("-", 1)
            start, end = int(left.strip()), int(right.strip())
            if end < start:
                start, end = end, start
            selected.update(range(start, end + 1))
        else:
            selected.add(int(token))
    return selected


def sanitize_db_text(text: str) -> str:
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in cleaned.split("\n")]
    cleaned = "\n".join(ln for ln in lines if ln)
    cleaned = re.sub(r"([,;])([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])", r"\1 \2", cleaned)
    cleaned = re.sub(
        r",\s*derramo su sangre,\s*(?=\nsu sangre allí derramó)",
        ",",
        cleaned,
    )
    cleaned = re.sub(r"\bal a (?=mansión\b)", "a la ", cleaned)
    cleaned = re.sub(r"\s*\(\*\)", "", cleaned)
    return cleaned


def preclean_for_matching(text: str) -> str:
    s = text.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    s = re.sub(r"(?<!\w)[ij](?=[A-ZÁÉÍÓÚÜÑ])", "", s)
    s = re.sub(r"(?<!\w)[(|\[](?=[A-Za-zÁÉÍÓÚÜÑ])", "", s)
    s = re.sub(r"([A-Za-záéíóúüñÁÉÍÓÚÜÑ])\)([A-Za-záéíóúüñÁÉÍÓÚÜÑ])", r"\1 \2", s)
    return s


def compact_letters(text: str) -> str:
    folded = fold_text(preclean_for_matching(text))
    return re.sub(r"[^a-z]", "", folded)


def char_trigrams(text: str) -> Counter:
    if len(text) < 3:
        return Counter({text: 1}) if text else Counter()
    return Counter(text[i : i + 3] for i in range(len(text) - 2))


def trigram_containment(query: str, target: str) -> float:
    if not query or not target:
        return 0.0
    cq = char_trigrams(query)
    ct = char_trigrams(target)
    inter = sum((cq & ct).values())
    total = sum(cq.values())
    return inter / max(1, total)


def build_ref_stream(hymn_number: int, title: str, raw_seq: List[Tuple[int, int, int, str]]) -> RefStream:
    seq_items: List[Tuple[int, int, int, str]] = []
    lines: List[Tuple[int, int, int, str]] = []
    tokens: List[RefToken] = []
    seq_token_bounds: List[Tuple[int, int]] = []
    compact_parts: List[str] = []
    char_to_tok: List[int] = []

    for seq_idx, (pos, verse_num, ordering, raw_content) in enumerate(raw_seq):
        clean_text = sanitize_db_text(raw_content)
        seq_items.append((pos, verse_num, ordering, clean_text))
        first_tok = len(tokens)
        for local_line_idx, line_str in enumerate(clean_text.split("\n")):
            global_line_idx = len(lines)
            lines.append((seq_idx, verse_num, local_line_idx, line_str))
            for m in WORD_RE.finditer(line_str):
                orig = m.group(0)
                folded = fold_text(orig)
                tok_idx = len(tokens)
                tokens.append(
                    RefToken(
                        tok_idx=tok_idx,
                        seq_idx=seq_idx,
                        verse_num=verse_num,
                        line_idx=global_line_idx,
                        local_line_idx=local_line_idx,
                        char_start=m.start(),
                        char_end=m.end(),
                        orig=orig,
                        folded=folded,
                    )
                )
                letters = re.sub(r"[^a-z]", "", folded)
                compact_parts.append(letters)
                char_to_tok.extend([tok_idx] * len(letters))
        last_tok = len(tokens) - 1
        seq_token_bounds.append((first_tok, last_tok))

    return RefStream(
        hymn_number=hymn_number,
        title=title,
        seq_items=seq_items,
        lines=lines,
        tokens=tokens,
        seq_token_bounds=seq_token_bounds,
        compact="".join(compact_parts),
        char_to_tok=char_to_tok,
    )


def load_reference_db(db_path: Path) -> Tuple[Dict[int, RefStream], Set[str]]:
    if not db_path.exists():
        raise FileNotFoundError(f"Reference database not found: {db_path}")
    conn = sqlite3.connect(str(db_path))
    cur = conn.cursor()
    hymns = cur.execute("SELECT id, number, title FROM hymn ORDER BY number").fetchall()
    streams: Dict[int, RefStream] = {}
    vocab: Set[str] = set()
    for hid, number, title in hymns:
        seq_rows = cur.execute(
            """
            SELECT vs.position, v.number, vc.ordering, vc.content
            FROM verseSequence vs
            JOIN verseContent vc ON vc.id = vs.verseContentId
            JOIN verse v ON v.id = vc.verseId
            WHERE v.hymnId = ?
            ORDER BY vs.position
            """,
            (hid,),
        ).fetchall()
        st = build_ref_stream(int(number), str(title or ""), seq_rows)
        streams[int(number)] = st
        for tok in st.tokens:
            vocab.add(tok.folded)
    conn.close()
    return streams, vocab


def gst_blocks(
    s_ns: str,
    r_ns: str,
    min_len: int = 4,
    r_range: Optional[Tuple[int, int]] = None,
) -> List[Tuple[int, int, int]]:
    n, m = len(s_ns), len(r_ns)
    if n < min_len or m < min_len:
        return []
    used_s = [False] * n
    used_r = [False] * m
    lo = max(0, r_range[0]) if r_range is not None else 0
    hi = min(m, r_range[1]) if r_range is not None else m
    for k in range(0, lo):
        used_r[k] = True
    for k in range(hi, m):
        used_r[k] = True

    kmer_pos: Dict[str, List[int]] = defaultdict(list)
    for j in range(lo, hi - min_len + 1):
        sub = r_ns[j : j + min_len]
        if "!" not in sub:
            kmer_pos[sub].append(j)

    blocks: List[Tuple[int, int, int]] = []
    while True:
        best_len = 0
        best_i = -1
        best_j = -1
        for i in range(n - min_len + 1):
            if used_s[i]:
                continue
            key = s_ns[i : i + min_len]
            if "?" in key or key not in kmer_pos:
                continue
            for j in kmer_pos[key]:
                if used_r[j]:
                    continue
                k = 0
                while (
                    i + k < n
                    and j + k < hi
                    and not used_s[i + k]
                    and not used_r[j + k]
                    and s_ns[i + k] == r_ns[j + k]
                ):
                    k += 1
                if k > best_len:
                    best_len = k
                    best_i = i
                    best_j = j
        if best_len < min_len:
            break
        for k in range(best_len):
            used_s[best_i + k] = True
            used_r[best_j + k] = True
        blocks.append((best_i, best_j, best_len))
    return blocks


def cluster_blocks(blocks: List[Tuple[int, int, int]], max_gap: int = 24) -> List[Tuple[int, int, int]]:
    if not blocks:
        return []
    ordered = sorted(blocks, key=lambda b: b[1])
    clusters: List[List[Tuple[int, int, int]]] = [[ordered[0]]]
    for blk in ordered[1:]:
        prev_end = max(x[1] + x[2] for x in clusters[-1])
        if blk[1] - prev_end <= max_gap:
            clusters[-1].append(blk)
        else:
            clusters.append([blk])
    return max(clusters, key=lambda cl: sum(x[2] for x in cl))


def score_blocks_in_window(
    s_ns: str,
    win_ns: str,
    win_char_to_tok: List[int],
    stream: RefStream,
    use_blocks: List[Tuple[int, int, int]],
    method: str,
) -> Optional[SpanCandidate]:
    if not use_blocks:
        return None
    matched_chars = sum(b[2] for b in use_blocks)
    precision = matched_chars / len(s_ns)
    recall = matched_chars / len(win_ns)
    r_start = min(b[1] for b in use_blocks)
    r_end = max(b[1] + b[2] for b in use_blocks)
    span_len = max(1, r_end - r_start)
    density = matched_chars / span_len

    tok_start = win_char_to_tok[r_start]
    tok_end = win_char_to_tok[r_end - 1]
    actual_seq_start = stream.tokens[tok_start].seq_idx
    actual_seq_end = stream.tokens[tok_end].seq_idx
    actual_verse = stream.tokens[tok_start].verse_num

    tri = trigram_containment(s_ns, win_ns[max(0, r_start - 10) : min(len(win_ns), r_end + 10)])
    score = 0.65 * precision + 0.20 * tri + 0.10 * density + 0.05 * recall

    return SpanCandidate(
        seq_start=actual_seq_start,
        seq_end=actual_seq_end,
        verse_num=actual_verse,
        raw_tok_start=tok_start,
        raw_tok_end=tok_end,
        precision=precision,
        recall=recall,
        density=density,
        trigram_sim=tri,
        score=score,
        method=method,
    )


def match_slide_to_window(
    s_ns: str,
    s_trigrams: Counter,
    s_tri_total: int,
    win_ns: str,
    win_trigrams: Counter,
    win_char_to_tok: List[int],
    stream: RefStream,
    pair_cache: Dict[
        Tuple[str, str],
        List[Tuple[int, int, float, float, float, float, float, str]],
    ],
) -> List[SpanCandidate]:
    if not s_ns or not win_ns:
        return []

    tri_pre = sum((s_trigrams & win_trigrams).values()) / max(1, s_tri_total)
    if len(s_ns) >= 12 and tri_pre < 0.25:
        return []

    cache_key = (s_ns, win_ns)
    if cache_key in pair_cache:
        results: List[SpanCandidate] = []
        for r_start, r_end, precision, recall, density, tri, score, method in pair_cache[cache_key]:
            tok_start = win_char_to_tok[r_start]
            tok_end = win_char_to_tok[r_end - 1]
            results.append(
                SpanCandidate(
                    seq_start=stream.tokens[tok_start].seq_idx,
                    seq_end=stream.tokens[tok_end].seq_idx,
                    verse_num=stream.tokens[tok_start].verse_num,
                    raw_tok_start=tok_start,
                    raw_tok_end=tok_end,
                    precision=precision,
                    recall=recall,
                    density=density,
                    trigram_sim=tri,
                    score=score,
                    method=method,
                )
            )
        return results

    def find_best_in_slice(sub_win: str, offset: int) -> Optional[Tuple[int, int, float, float, float, float, float, str]]:
        if len(sub_win) < max(6, len(s_ns) // 2):
            return None
        sm = SequenceMatcher(None, s_ns, sub_win, autojunk=False)
        raw_ord = [(b.a, b.b + offset, b.size) for b in sm.get_matching_blocks() if b.size >= 3]
        ord_clustered = cluster_blocks(raw_ord, max_gap=22)
        ord_chars = sum(b[2] for b in ord_clustered)
        ord_prec = ord_chars / len(s_ns)

        use_blocks = ord_clustered
        method = "ordered"

        if ord_prec < 0.90 and (tri_pre >= 0.35 or len(s_ns) < 12):
            g_blocks = gst_blocks(s_ns, sub_win, min_len=4)
            g_blocks = [(bi, bj + offset, bl) for bi, bj, bl in g_blocks]
            g_clustered = cluster_blocks(g_blocks, max_gap=24)
            if g_clustered:
                c_lo = min(b[1] - offset for b in g_clustered) - 12
                c_hi = max(b[1] - offset + b[2] for b in g_clustered) + 12
                s_used = [False] * len(s_ns)
                r_used = [False] * len(sub_win)
                for bi, bj, bl in g_clustered:
                    for k in range(bl):
                        s_used[bi + k] = True
                        r_used[bj - offset + k] = True
                rem_s = "".join("?" if s_used[i] else s_ns[i] for i in range(len(s_ns)))
                rem_r = "".join("!" if r_used[j] else sub_win[j] for j in range(len(sub_win)))
                extra_3 = gst_blocks(rem_s, rem_r, min_len=3, r_range=(c_lo, c_hi))
                g_all = g_clustered + [(bi, bj + offset, bl) for bi, bj, bl in extra_3]
            else:
                g_all = []

            g_chars = sum(b[2] for b in g_all)
            g_prec = g_chars / len(s_ns)
            if g_prec > ord_prec + 0.03:
                use_blocks = g_all
                method = "gst"

        if not use_blocks:
            return None

        matched_chars = sum(b[2] for b in use_blocks)
        precision = matched_chars / len(s_ns)
        recall = matched_chars / len(win_ns)
        r_start = min(b[1] for b in use_blocks)
        r_end = max(b[1] + b[2] for b in use_blocks)
        span_len = max(1, r_end - r_start)
        density = matched_chars / span_len
        tri = trigram_containment(s_ns, win_ns[max(0, r_start - 10) : min(len(win_ns), r_end + 10)])
        score = 0.65 * precision + 0.20 * tri + 0.10 * density + 0.05 * recall
        return (r_start, r_end, precision, recall, density, tri, score, method)

    found_entries: List[Tuple[int, int, float, float, float, float, float, str]] = []
    first = find_best_in_slice(win_ns, 0)
    if first is not None:
        found_entries.append(first)
        # Search remainder of window when a verse repeats phrases across split slides.
        r_end_first = first[1]
        if first[3] < 0.72 and len(win_ns) - r_end_first >= max(8, int(len(s_ns) * 0.6)):
            second = find_best_in_slice(win_ns[r_end_first:], r_end_first)
            if second is not None and second[2] >= 0.70:
                found_entries.append(second)

    pair_cache[cache_key] = found_entries
    out: List[SpanCandidate] = []
    for r_start, r_end, precision, recall, density, tri, score, method in found_entries:
        tok_start = win_char_to_tok[r_start]
        tok_end = win_char_to_tok[r_end - 1]
        out.append(
            SpanCandidate(
                seq_start=stream.tokens[tok_start].seq_idx,
                seq_end=stream.tokens[tok_end].seq_idx,
                verse_num=stream.tokens[tok_start].verse_num,
                raw_tok_start=tok_start,
                raw_tok_end=tok_end,
                precision=precision,
                recall=recall,
                density=density,
                trigram_sim=tri,
                score=score,
                method=method,
            )
        )
    return out


def build_window_slices(stream: RefStream) -> List[Tuple[str, Counter, List[int]]]:
    p_count = len(stream.seq_items)
    if p_count == 0 or not stream.tokens:
        return []

    tok_char_starts: Dict[int, int] = {}
    tok_char_ends: Dict[int, int] = {}
    for c_idx, t_idx in enumerate(stream.char_to_tok):
        if t_idx not in tok_char_starts:
            tok_char_starts[t_idx] = c_idx
        tok_char_ends[t_idx] = c_idx + 1

    tri_cache: Dict[str, Counter] = {}
    windows: List[Tuple[str, Counter, List[int]]] = []
    for p in range(p_count):
        for span_sz in (1, 2, 3):
            p_end = p + span_sz - 1
            if p_end >= p_count:
                break
            t_first = stream.seq_token_bounds[p][0]
            t_last = stream.seq_token_bounds[p_end][1]
            if t_first > t_last or t_first not in tok_char_starts or t_last not in tok_char_ends:
                continue
            c_lo = tok_char_starts[t_first]
            c_hi = tok_char_ends[t_last]
            win_ns = stream.compact[c_lo:c_hi]
            if win_ns not in tri_cache:
                tri_cache[win_ns] = char_trigrams(win_ns)
            windows.append((win_ns, tri_cache[win_ns], stream.char_to_tok[c_lo:c_hi]))
    return windows


def align_hymn_slides(
    slides: List[Dict[str, Any]],
    stream: RefStream,
) -> List[Optional[SpanCandidate]]:
    lyric_slides = [s for s in slides if s.get("kind") != "cover"]
    m_count = len(lyric_slides)
    if m_count == 0:
        return []

    windows = build_window_slices(stream)
    if not windows:
        return [None] * m_count

    pair_cache: Dict[
        Tuple[str, str],
        List[Tuple[int, int, float, float, float, float, float, str]],
    ] = {}
    slide_cands: List[List[Optional[SpanCandidate]]] = []

    for s in lyric_slides:
        s_ns = compact_letters(str(s.get("text") or ""))
        dedup: Dict[Tuple[int, int, int, int], SpanCandidate] = {}
        if s_ns:
            s_trigrams = char_trigrams(s_ns)
            s_tri_total = sum(s_trigrams.values())
            for win_ns, win_trigrams, win_c2t in windows:
                for cand in match_slide_to_window(
                    s_ns,
                    s_trigrams,
                    s_tri_total,
                    win_ns,
                    win_trigrams,
                    win_c2t,
                    stream,
                    pair_cache,
                ):
                    if cand.precision >= 0.65 or (cand.precision >= 0.56 and cand.trigram_sim >= 0.56):
                        key = (cand.seq_start, cand.seq_end, cand.raw_tok_start, cand.raw_tok_end)
                        if key not in dedup or cand.score > dedup[key].score:
                            dedup[key] = cand
        cands = sorted(dedup.values(), key=lambda c: c.score, reverse=True)
        kept: List[Optional[SpanCandidate]] = list(cands[:20])
        kept.append(None)
        slide_cands.append(kept)

    unmatched_baseline = 0.72
    dp: List[List[Tuple[float, int]]] = []

    first_row: List[Tuple[float, int]] = []
    for c in slide_cands[0]:
        if c is None:
            first_row.append((unmatched_baseline, -1))
        else:
            start_bonus = 0.03 if c.seq_start == 0 else -0.02 * c.seq_start
            first_row.append((c.score + start_bonus, -1))
    dp.append(first_row)

    for i in range(1, m_count):
        curr_row: List[Tuple[float, int]] = []
        prev_cands = slide_cands[i - 1]
        for c in slide_cands[i]:
            best_val = -1e9
            best_prev = -1
            for j, prev_c in enumerate(prev_cands):
                prev_val = dp[i - 1][j][0]
                if prev_val < -1e8:
                    continue
                if c is None:
                    val = prev_val + unmatched_baseline
                elif prev_c is None:
                    bonus = 0.02 if c.verse_num == 0 else -0.02
                    val = prev_val + c.score + bonus
                else:
                    trans = None
                    if c.seq_start == prev_c.seq_end and c.raw_tok_end > prev_c.raw_tok_end:
                        if c.raw_tok_start > prev_c.raw_tok_end:
                            trans = 0.05
                        elif c.raw_tok_start >= prev_c.raw_tok_end - 1:
                            trans = 0.01
                    elif c.seq_start == prev_c.seq_end + 1:
                        trans = 0.05
                    elif c.seq_start > prev_c.seq_end + 1:
                        trans = -0.02 * (c.seq_start - prev_c.seq_end - 1)
                    if trans is None:
                        continue
                    val = prev_val + c.score + trans
                if val > best_val:
                    best_val = val
                    best_prev = j
            curr_row.append((best_val, best_prev))
        dp.append(curr_row)

    last_idx = max(range(len(dp[-1])), key=lambda k: dp[-1][k][0])
    chosen: List[Optional[SpanCandidate]] = [None] * m_count
    idx = last_idx
    for i in range(m_count - 1, -1, -1):
        chosen[i] = slide_cands[i][idx]
        idx = dp[i][idx][1]

    last_seq_end = -1
    for i, c in enumerate(chosen):
        if c is None:
            continue
        if c.seq_start < last_seq_end and c.verse_num != 0:
            chosen[i] = None
        else:
            last_seq_end = max(last_seq_end, c.seq_end)

    return chosen


def partition_boundary(
    stream: RefStream,
    prev_end: int,
    next_start: int,
) -> Tuple[int, int]:
    if next_start == prev_end + 1:
        return prev_end, next_start

    if next_start <= prev_end:
        mid = (prev_end + next_start) // 2
        for t in range(max(0, mid - 3), min(len(stream.tokens) - 1, mid + 3)):
            if stream.tokens[t].line_idx != stream.tokens[t + 1].line_idx:
                return t, t + 1
        return mid, mid + 1

    line_prev = stream.tokens[prev_end].line_idx
    line_next = stream.tokens[next_start].line_idx
    if line_prev == line_next:
        line_str = stream.lines[line_prev][3]
        for t in range(prev_end + 1, next_start):
            after = line_str[stream.tokens[t].char_end : stream.tokens[t].char_end + 2]
            if any(p in after for p in ",;:.!?"):
                return t, t + 1
        return next_start - 1, next_start

    split_tok = prev_end
    for t in range(prev_end + 1, next_start):
        if stream.tokens[t].line_idx == line_prev:
            split_tok = t
        elif stream.tokens[t].line_idx == line_next:
            break
        else:
            prev_line_str = stream.lines[stream.tokens[split_tok].line_idx][3].rstrip()
            if not prev_line_str.endswith((".", "!", "?")):
                split_tok = t
            else:
                break
    return split_tok, split_tok + 1


def resolve_slide_spans(
    chosen: List[Optional[SpanCandidate]],
    stream: RefStream,
) -> List[Optional[Tuple[int, int, SpanCandidate]]]:
    m_count = len(chosen)
    if m_count == 0 or not stream.tokens:
        return [None] * m_count

    bounds: List[Optional[List[int]]] = []
    for c in chosen:
        bounds.append(None if c is None else [c.raw_tok_start, c.raw_tok_end])

    for i, c in enumerate(chosen):
        if c is None or bounds[i] is None:
            continue
        seq_first = stream.seq_token_bounds[c.seq_start][0]
        seq_last = stream.seq_token_bounds[c.seq_end][1]

        prev_shares = (
            i > 0
            and chosen[i - 1] is not None
            and chosen[i - 1].seq_end == c.seq_start
            and bounds[i - 1][1] < bounds[i][1]
        )
        if not prev_shares:
            bounds[i][0] = seq_first

        next_shares = (
            i + 1 < m_count
            and chosen[i + 1] is not None
            and chosen[i + 1].seq_start == c.seq_end
            and bounds[i + 1][0] > bounds[i][0]
        )
        if not next_shares:
            bounds[i][1] = seq_last

    for i in range(m_count - 1):
        c1, c2 = chosen[i], chosen[i + 1]
        if c1 is None or c2 is None or bounds[i] is None or bounds[i + 1] is None:
            continue
        if c1.seq_end == c2.seq_start and bounds[i][1] < bounds[i + 1][1]:
            new_end, new_start = partition_boundary(stream, bounds[i][1], bounds[i + 1][0])
            if new_end >= bounds[i][0] and new_start <= bounds[i + 1][1]:
                bounds[i][1] = new_end
                bounds[i + 1][0] = new_start

    resolved: List[Optional[Tuple[int, int, SpanCandidate]]] = []
    for i, c in enumerate(chosen):
        if c is None or bounds[i] is None:
            resolved.append(None)
        else:
            resolved.append((bounds[i][0], bounds[i][1], c))
    return resolved


def slice_lines_from_span(stream: RefStream, tok_start: int, tok_end: int) -> List[str]:
    t0 = stream.tokens[tok_start]
    t1 = stream.tokens[tok_end]
    result: List[str] = []

    for line_idx in range(t0.line_idx, t1.line_idx + 1):
        line_str = stream.lines[line_idx][3]
        c_start = 0
        c_end = len(line_str)

        if line_idx == t0.line_idx:
            first_on_line = (tok_start == 0) or (stream.tokens[tok_start - 1].line_idx != line_idx)
            if not first_on_line:
                c_start = t0.char_start
                while c_start > 0 and line_str[c_start - 1] in LEADING_PUNCT:
                    c_start -= 1

        if line_idx == t1.line_idx:
            last_on_line = (tok_end + 1 >= len(stream.tokens)) or (
                stream.tokens[tok_end + 1].line_idx != line_idx
            )
            if not last_on_line:
                c_end = t1.char_end
                while c_end < len(line_str) and line_str[c_end] in TRAILING_PUNCT:
                    c_end += 1

        piece = re.sub(r"[ \t]+", " ", line_str[c_start:c_end]).strip()
        if piece:
            result.append(piece)

    return result


def is_clean_spanish_token(tok: str, db_vocab: Set[str]) -> bool:
    if len(tok) < 2 or not tok.isalpha() or tok.isupper():
        return False
    if tok[0] in ("i", "j", "Y") and tok[1].isupper():
        return False
    if len(tok) <= 3 and tok[0] in ("i", "j") and tok.lower() not in db_vocab:
        return False
    folded = fold_text(tok)
    if folded in db_vocab:
        return True
    # Reject invalid Spanish orthotactics produced by OCR noise (ff, pp, trailing h/rr/ai).
    if len(folded) <= 3:
        return False
    if re.search(r"(ff|pp|tt|hh|mm|gg)", folded) or re.search(r"(rr|h|ai)$", folded):
        return False
    return True


def is_ocr_confusion(w_json: str, w_db: str, db_vocab: Set[str]) -> bool:
    fj = fold_text(w_json)
    fd = fold_text(w_db)
    if fj == fd:
        return True
    if (len(fj) >= 2 and fj in fd) or (len(fd) >= 2 and fd in fj):
        return True
    if w_json[0].isupper() != w_db[0].isupper():
        return True
    if fj.translate(OCR_CHAR_MAP) == fd.translate(OCR_CHAR_MAP):
        return True
    if fj.replace("t", "l") == fd or fj.replace("l", "t") == fd:
        return True
    if "rn" in fd and fj == fd.replace("rn", "m"):
        return True
    if "m" in fd and fj == fd.replace("m", "rn"):
        return True
    if "rv" in fd and fj == fd.replace("rv", "w"):
        return True
    if "ll" in fd and fj == fd.replace("ll", "tl"):
        return True
    if "q" in fd and fj == fd.replace("q", "g"):
        return True
    if fj[:-1] == fd[:-1] and any(c in SPANISH_DIACRITICS for c in w_db) and not any(
        c in SPANISH_DIACRITICS for c in w_json
    ):
        return True
    # Reject single-vowel OCR swaps (sante/santa, podereso/poderoso) when word is absent from hymnal vocab.
    if fj not in db_vocab and len(fj) == len(fd):
        diffs = [(a, b) for a, b in zip(fj, fd) if a != b]
        if len(diffs) == 1 and diffs[0][0] in "aeiou" and diffs[0][1] in "aeiou":
            return True
    return False


def preserve_db_variants(
    orig_lines: List[str],
    db_lines: List[str],
    db_vocab: Set[str],
) -> Tuple[List[str], List[Dict[str, str]]]:
    preserved_notes: List[Dict[str, str]] = []
    out_lines = list(db_lines)

    orig_last_fold = fold_text(orig_lines[-1]).strip(" .!¡") if orig_lines else ""
    db_last_fold = fold_text(out_lines[-1]).strip(" .!¡") if out_lines else ""
    if orig_last_fold == "amen" and db_last_fold != "amen":
        out_lines.append("Amén.")
        preserved_notes.append({"kind": "trailing_amen", "kept": "Amén.", "db": ""})

    orig_text = "\n".join(orig_lines)
    db_text = "\n".join(out_lines)
    orig_toks = [m.group(0) for m in WORD_RE.finditer(orig_text)]
    db_toks = [(m.start(), m.end(), m.group(0)) for m in WORD_RE.finditer(db_text)]

    sm = SequenceMatcher(
        None,
        [fold_text(w) for w in orig_toks],
        [fold_text(t[2]) for t in db_toks],
        autojunk=False,
    )

    replacements: List[Tuple[int, int, str]] = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag != "replace" or (i2 - i1) != 1 or (j2 - j1) != 1:
            continue
        wj = orig_toks[i1]
        d_start, d_end, wd = db_toks[j1]
        if not is_clean_spanish_token(wj, db_vocab):
            continue
        if is_ocr_confusion(wj, wd, db_vocab):
            continue
        left_ok = i1 > 0 and j1 > 0 and fold_text(orig_toks[i1 - 1]) == fold_text(db_toks[j1 - 1][2])
        right_ok = (
            i1 + 1 < len(orig_toks)
            and j1 + 1 < len(db_toks)
            and fold_text(orig_toks[i1 + 1]) == fold_text(db_toks[j1 + 1][2])
        )
        if not (left_ok or right_ok):
            continue
        kept_word = wj
        if wd[0].isupper() and wj[0].islower() and d_start == 0:
            kept_word = wj[0].upper() + wj[1:]
        replacements.append((d_start, d_end, kept_word))
        preserved_notes.append({"kind": "db_typo_guard", "kept": kept_word, "db": wd})

    if replacements:
        chars = list(db_text)
        for d_start, d_end, kept_word in reversed(replacements):
            chars[d_start:d_end] = list(kept_word)
        out_lines = [ln.strip() for ln in "".join(chars).split("\n") if ln.strip()]

    if len(out_lines) > 1:
        fixed_lines: List[str] = [out_lines[0]]
        for idx in range(1, len(out_lines)):
            prev_ln = fixed_lines[-1]
            curr_ln = out_lines[idx]
            first_alpha = next((ch for ch in curr_ln if ch.isalpha()), "")
            if prev_ln.endswith(".") and first_alpha and first_alpha.islower():
                fixed_lines[-1] = prev_ln[:-1] + ","
                preserved_notes.append(
                    {"kind": "db_period_before_lower", "kept": fixed_lines[-1], "db": prev_ln}
                )
            fixed_lines.append(curr_ln)
        out_lines = fixed_lines

    if out_lines and orig_lines and out_lines[-1][-1].isalnum() and orig_lines[-1][-1] in ".!?":
        out_lines[-1] = out_lines[-1] + orig_lines[-1][-1]
        preserved_notes.append({"kind": "terminal_punct_preserved", "kept": out_lines[-1], "db": ""})

    if len(orig_lines) == len(out_lines):
        orig_joined = "\n".join(orig_lines)
        out_joined = "\n".join(out_lines)
        strip_p = lambda s: re.sub(r"\s+", " ", re.sub(r"[^\w\sáéíóúüñÁÉÍÓÚÜÑ]", "", s.lower())).strip()
        has_ocr_punct = (
            "—" in orig_joined
            or bool(re.search(r"[-']\s*$", orig_joined, re.M))
            or (orig_joined.count('"') % 2 == 1)
        )
        if (
            not has_ocr_punct
            and strip_p(orig_joined) == strip_p(out_joined)
            and orig_joined.count("¡") == out_joined.count("¡")
            and orig_joined.count("¿") == out_joined.count("¿")
            and len(out_joined) < len(orig_joined)
        ):
            preserved_notes.append({"kind": "clean_punct_preserved", "kept": orig_joined, "db": out_joined})
            return list(orig_lines), preserved_notes

    return out_lines, preserved_notes


def clean_unmatched_spanish(lines: List[str]) -> List[str]:
    out: List[str] = []
    for ln in lines:
        s = re.sub(r"[ \t]+", " ", ln).strip()
        s = re.sub(r"\bAmen\b", "Amén", s)
        s = re.sub(r"\bYfiel\b", "y fiel", s)
        s = re.sub(r"(?<!\w)[ij](?=[A-ZÁÉÍÓÚÜÑ])", "¡", s)
        if s:
            out.append(s)
    return out


def reconcile_title(json_title: str, db_title: Optional[str]) -> Tuple[str, bool]:
    if not db_title:
        return json_title, False
    jt = re.sub(r"\s+", " ", json_title).strip()
    dt = re.sub(r"\s+", " ", db_title).strip()
    if jt == dt:
        return jt, False

    if SequenceMatcher(None, fold_text(jt), fold_text(dt)).ratio() < 0.85:
        return jt, False

    j_words = WORD_RE.findall(jt)
    d_words = WORD_RE.findall(dt)
    if len(j_words) != len(d_words):
        return jt, False

    j_matches = list(WORD_RE.finditer(jt))
    chars = list(jt)
    changed = False
    for idx in range(len(j_words) - 1, -1, -1):
        wj = j_words[idx]
        wd = d_words[idx]
        if wj == wd:
            continue
        fj, fd = fold_text(wj), fold_text(wd)
        is_accent_fix = fj == fd and any(c in SPANISH_DIACRITICS for c in wd) and not any(
            c in SPANISH_DIACRITICS for c in wj
        )
        is_obvious_ocr = (
            SequenceMatcher(None, fj, fd).ratio() >= 0.70
            and (
                re.search(r"([a-z])\1", fj) is not None
                or "íuo" in wj.lower()
                or "bíl" in wj.lower()
            )
        )
        if is_accent_fix or is_obvious_ocr:
            if fj == "da" and wd.lower() == "dá":
                continue
            replacement = wd
            if wj[0].isupper() and wd[0].islower():
                replacement = wd[0].upper() + wd[1:]
            elif wj[0].islower() and wd[0].isupper():
                replacement = wd[0].lower() + wd[1:]
            m = j_matches[idx]
            chars[m.start() : m.end()] = list(replacement)
            changed = True

    new_title = "".join(chars)
    return (new_title, new_title != json_title) if changed else (json_title, False)


def reconcile_hymn(
    hymn_data: Dict[str, Any],
    stream: Optional[RefStream],
    db_vocab: Set[str],
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    updated = copy.deepcopy(hymn_data)
    num = int(updated["number"])
    title_before = str(updated["title"])
    title_after, title_changed = reconcile_title(
        title_before, stream.title if stream else None
    )
    if title_changed:
        updated["title"] = title_after

    lyric_indices = [i for i, s in enumerate(updated["slides"]) if s.get("kind") != "cover"]
    lyric_slides = [updated["slides"][i] for i in lyric_indices]

    slide_logs: List[Dict[str, Any]] = []
    flagged_slides: List[Dict[str, Any]] = []
    db_variants: List[Dict[str, Any]] = []

    if stream is None:
        for slide in lyric_slides:
            before_lines = list(slide["lines"])
            after_lines = clean_unmatched_spanish(before_lines)
            if after_lines != before_lines:
                slide["lines"] = after_lines
                slide["text"] = "\n".join(after_lines)
                slide_logs.append(
                    {
                        "hymn": num,
                        "slideIndex": slide["index"],
                        "status": "orthography_cleaned_no_db",
                        "confidence": None,
                        "before": "\n".join(before_lines),
                        "after": slide["text"],
                    }
                )
            else:
                flagged_slides.append(
                    {
                        "hymn": num,
                        "slideIndex": slide["index"],
                        "reason": "hymn_not_in_reference_db",
                        "text": slide["text"],
                    }
                )
        return updated, {
            "hymn": num,
            "titleChanged": title_changed,
            "titleBefore": title_before,
            "titleAfter": title_after,
            "modifiedSlides": slide_logs,
            "flaggedSlides": flagged_slides,
            "dbVariantsPreserved": db_variants,
        }

    chosen = align_hymn_slides(updated["slides"], stream)
    resolved = resolve_slide_spans(chosen, stream)

    for pos, slide in enumerate(lyric_slides):
        before_lines = list(slide["lines"])
        before_text = str(slide["text"])
        res = resolved[pos]

        if res is None:
            after_lines = clean_unmatched_spanish(before_lines)
            if after_lines != before_lines:
                slide["lines"] = after_lines
                slide["text"] = "\n".join(after_lines)
                slide_logs.append(
                    {
                        "hymn": num,
                        "slideIndex": slide["index"],
                        "status": "unmatched_orthography_cleaned",
                        "confidence": 0.0,
                        "before": before_text,
                        "after": slide["text"],
                    }
                )
            flagged_slides.append(
                {
                    "hymn": num,
                    "slideIndex": slide["index"],
                    "reason": "unmatched_in_reference_db",
                    "confidence": 0.0,
                    "text": slide["text"],
                }
            )
            continue

        tok_start, tok_end, cand = res
        db_lines = slice_lines_from_span(stream, tok_start, tok_end)
        after_lines, preserved = preserve_db_variants(before_lines, db_lines, db_vocab)
        after_text = "\n".join(after_lines)

        if preserved:
            db_variants.append(
                {
                    "hymn": num,
                    "slideIndex": slide["index"],
                    "notes": preserved,
                }
            )

        if cand.precision < 0.85:
            flagged_slides.append(
                {
                    "hymn": num,
                    "slideIndex": slide["index"],
                    "reason": "low_confidence_match",
                    "confidence": round(cand.precision, 4),
                    "score": round(cand.score, 4),
                    "method": cand.method,
                    "before": before_text,
                    "after": after_text,
                }
            )

        if after_lines != before_lines or after_text != before_text:
            slide["lines"] = after_lines
            slide["text"] = after_text
            slide_logs.append(
                {
                    "hymn": num,
                    "slideIndex": slide["index"],
                    "status": "reconciled",
                    "method": cand.method,
                    "verse": cand.verse_num,
                    "confidence": round(cand.precision, 4),
                    "score": round(cand.score, 4),
                    "before": before_text,
                    "after": after_text,
                }
            )

    return updated, {
        "hymn": num,
        "titleChanged": title_changed,
        "titleBefore": title_before,
        "titleAfter": title_after,
        "modifiedSlides": slide_logs,
        "flaggedSlides": flagged_slides,
        "dbVariantsPreserved": db_variants,
    }


def verify_preserved_structure(before: Dict[str, Any], after: Dict[str, Any]) -> List[str]:
    errors: List[str] = []
    for key in ("schemaVersion", "number", "paddedNumber", "bibleReference", "syncStatus", "audio"):
        if before.get(key) != after.get(key):
            errors.append(f"Hymn {before.get('number')}: field '{key}' changed")

    b_slides = before.get("slides") or []
    a_slides = after.get("slides") or []
    if len(b_slides) != len(a_slides):
        errors.append(f"Hymn {before.get('number')}: slide count changed")
        return errors

    for bs, as_ in zip(b_slides, a_slides):
        for skey in ("index", "kind", "label", "rawTimestamp", "startMs", "endMs", "durationMs"):
            if bs.get(skey) != as_.get(skey):
                errors.append(f"Hymn {before.get('number')} slide {bs.get('index')}: '{skey}' changed")
        if bs.get("kind") == "cover" and (bs.get("lines") != as_.get("lines") or bs.get("text") != as_.get("text")):
            errors.append(f"Hymn {before.get('number')} cover slide modified")
        lines = as_.get("lines") or []
        if not lines or any(not isinstance(ln, str) or not ln.strip() for ln in lines):
            errors.append(f"Hymn {before.get('number')} slide {as_.get('index')}: empty lines")
        if as_.get("text") != "\n".join(lines):
            errors.append(f"Hymn {before.get('number')} slide {as_.get('index')}: text != joined lines")
    return errors


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Reconcile hymn lyric JSON files against the reference SQLite database."
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument("--dry-run", action="store_true", help="Inspect changes without modifying JSON files")
    mode_group.add_argument("--apply", action="store_true", help="Write reconciled changes to hymn JSON files")
    parser.add_argument("--hymn", type=str, default=None, help="Filter hymn number(s), e.g. 8 or 8,613 or 1-20")
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT_PATH, help="Output JSON report path")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Reference SQLite database path")
    parser.add_argument("--hymns-dir", type=Path, default=DEFAULT_HYMNS_DIR, help="Directory with hymn JSON files")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    apply_changes = bool(args.apply)
    scoped = parse_hymn_filter(args.hymn)

    streams, db_vocab = load_reference_db(args.db)
    hymn_files = sorted(p for p in args.hymns_dir.glob("*.json") if re.match(r"^\d{3}\.json$", p.name))

    total_hymns = 0
    total_slides = 0
    total_lyric_slides = 0
    modified_hymns = 0
    title_changes: List[Dict[str, Any]] = []
    modified_slides: List[Dict[str, Any]] = []
    flagged_slides: List[Dict[str, Any]] = []
    db_variants_preserved: List[Dict[str, Any]] = []
    validation_errors: List[str] = []

    for path in hymn_files:
        original = read_json(path)
        num = int(original["number"])
        if scoped is not None and num not in scoped:
            continue

        total_hymns += 1
        total_slides += len(original["slides"])
        total_lyric_slides += sum(1 for s in original["slides"] if s.get("kind") != "cover")

        updated, info = reconcile_hymn(original, streams.get(num), db_vocab)
        errs = verify_preserved_structure(original, updated)
        validation_errors.extend(errs)

        if info["titleChanged"]:
            title_changes.append(
                {"hymn": num, "before": info["titleBefore"], "after": info["titleAfter"]}
            )
        modified_slides.extend(info["modifiedSlides"])
        flagged_slides.extend(info["flaggedSlides"])
        db_variants_preserved.extend(info["dbVariantsPreserved"])

        if original != updated:
            modified_hymns += 1
            if apply_changes and not errs:
                write_json_atomic(path, updated)

    report = {
        "generatedAt": utc_now_iso(),
        "mode": "apply" if apply_changes else "dry-run",
        "hymnsProcessed": total_hymns,
        "hymnsModified": modified_hymns,
        "totalSlides": total_slides,
        "totalLyricSlides": total_lyric_slides,
        "slidesModified": len(modified_slides),
        "slidesFlagged": len(flagged_slides),
        "titlesUpdated": len(title_changes),
        "dbVariantsPreservedCount": len(db_variants_preserved),
        "validationErrors": validation_errors,
        "titleChanges": title_changes,
        "flaggedSlides": flagged_slides,
        "dbVariantsPreserved": db_variants_preserved,
        "modifiedSlides": modified_slides,
    }
    write_json_atomic(args.report, report)

    print(
        f"[{'APPLIED' if apply_changes else 'DRY-RUN'}] "
        f"hymns={total_hymns} modified_hymns={modified_hymns} "
        f"lyric_slides={total_lyric_slides} slides_modified={len(modified_slides)} "
        f"titles_updated={len(title_changes)} flagged={len(flagged_slides)} "
        f"db_variants={len(db_variants_preserved)} errors={len(validation_errors)}"
    )
    print(f"Report written to: {args.report}")
    return 1 if validation_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
