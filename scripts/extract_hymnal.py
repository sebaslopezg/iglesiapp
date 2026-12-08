from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from typing import Optional
import unicodedata
import xml.etree.ElementTree as ET
import zlib


def read_u30(buf: bytes, pos: int) -> tuple[int, int]:
    val = 0
    shift = 0
    for _ in range(5):
        b = buf[pos]
        pos += 1
        val |= (b & 0x7F) << shift
        if not (b & 0x80):
            return val, pos
        shift += 7
    return val, pos


def read_s32(buf: bytes, pos: int) -> tuple[int, int]:
    val, pos = read_u30(buf, pos)
    return (val - 0x100000000) if (val & 0x80000000) else val, pos


def parse_swf(swf_path: str) -> dict:
    with open(swf_path, "rb") as f:
        raw = f.read()

    sig = raw[:3].decode("ascii")
    if sig not in ("FWS", "CWS"):
        raise ValueError(f"Unsupported SWF signature: {sig}")

    swf_version = raw[3]
    payload = zlib.decompress(raw[8:]) if sig == "CWS" else raw[8:]

    nbits = payload[0] >> 3
    rect_len = (5 + nbits * 4 + 7) // 8
    bits = "".join(f"{b:08b}" for b in payload[:rect_len])

    def sbits(s: str) -> int:
        v = int(s, 2)
        return v - (1 << len(s)) if s[0] == "1" else v

    xmin = sbits(bits[5 : 5 + nbits]) / 20.0
    xmax = sbits(bits[5 + nbits : 5 + 2 * nbits]) / 20.0
    ymin = sbits(bits[5 + 2 * nbits : 5 + 3 * nbits]) / 20.0
    ymax = sbits(bits[5 + 3 * nbits : 5 + 4 * nbits]) / 20.0

    pos = rect_len
    fps = struct.unpack("<H", payload[pos : pos + 2])[0] / 256.0
    frame_count = struct.unpack("<H", payload[pos + 2 : pos + 4])[0]
    pos += 4

    abc_blocks = []
    symbol_names = {}
    image_tags = []

    while pos < len(payload):
        th = struct.unpack("<H", payload[pos : pos + 2])[0]
        pos += 2
        tag_type = th >> 6
        tag_len = th & 0x3F
        if tag_len == 0x3F:
            tag_len = struct.unpack("<I", payload[pos : pos + 4])[0]
            pos += 4
        tag_data = payload[pos : pos + tag_len]
        pos += tag_len

        if tag_type == 82:
            abc_blocks.append(tag_data)
        elif tag_type == 76:
            cnt = struct.unpack("<H", tag_data[:2])[0]
            p = 2
            for _ in range(cnt):
                cid = struct.unpack("<H", tag_data[p : p + 2])[0]
                p += 2
                end = tag_data.index(0, p)
                symbol_names[cid] = tag_data[p:end].decode("utf-8", errors="replace")
                p = end + 1
        elif tag_type in (21, 36):
            image_tags.append((tag_type, tag_data))
        elif tag_type == 0:
            break

    return {
        "signature": sig,
        "swfVersion": swf_version,
        "stageSize": {"width": round(xmax - xmin), "height": round(ymax - ymin)},
        "fps": fps,
        "frameCount": frame_count,
        "abcBlocks": abc_blocks,
        "symbolNames": symbol_names,
        "imageTags": image_tags,
    }


def extract_embedded_xml(abc_blocks: list[bytes]) -> str:
    for blk in abc_blocks:
        p = blk.index(0, 4) + 5
        int_cnt, p = read_u30(blk, p)
        for _ in range(max(0, int_cnt - 1)):
            _, p = read_s32(blk, p)
        uint_cnt, p = read_u30(blk, p)
        for _ in range(max(0, uint_cnt - 1)):
            _, p = read_u30(blk, p)
        dbl_cnt, p = read_u30(blk, p)
        p += max(0, dbl_cnt - 1) * 8
        str_cnt, p = read_u30(blk, p)
        for _ in range(max(0, str_cnt - 1)):
            slen, p = read_u30(blk, p)
            s = blk[p : p + slen].decode("utf-8", errors="replace")
            p += slen
            if "<himnos" in s and len(s) > 10000:
                return s
    raise RuntimeError("Embedded hymnal XML not found in DoABC2 tags")


def write_png_rgba(path: str, width: int, height: int, argb_bytes: bytes) -> None:
    # SWF DefineBitsLossless2 stores premultiplied ARGB; un-premultiply into straight RGBA PNG.
    rows = []
    stride = width * 4
    for y in range(height):
        row = bytearray([0])
        base = y * stride
        for x in range(base, base + stride, 4):
            a, r, g, b = argb_bytes[x], argb_bytes[x + 1], argb_bytes[x + 2], argb_bytes[x + 3]
            if 0 < a < 255:
                r = min(255, round(r * 255 / a))
                g = min(255, round(g * 255 / a))
                b = min(255, round(b * 255 / a))
            row.extend((r, g, b, a))
        rows.append(bytes(row))
    raw_img = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw_img, 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def extract_swf_images(swf_info: dict, out_dir: str) -> int:
    os.makedirs(out_dir, exist_ok=True)
    count = 0
    for tag_type, payload in swf_info["imageTags"]:
        cid = struct.unpack("<H", payload[:2])[0]
        raw_sym = swf_info["symbolNames"].get(cid, f"char_{cid}")
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", raw_sym).strip("_") or f"char_{cid}"
        if tag_type == 21:
            img = payload[2:]
            if img.startswith(b"\xff\xd9\xff\xd8"):
                img = img[2:]
            with open(os.path.join(out_dir, f"{cid:03d}_{safe_name}.jpg"), "wb") as f:
                f.write(img)
            count += 1
        elif tag_type == 36 and payload[2] == 5:
            w, h = struct.unpack("<HH", payload[3:7])
            argb = zlib.decompress(payload[7:])
            write_png_rgba(os.path.join(out_dir, f"{cid:03d}_{safe_name}.png"), w, h, argb)
            count += 1
    return count


def parse_timestamp_ms(ts: str) -> Optional[int]:
    parts = ts.strip().split(":")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return None
    mm, ss, cc = int(parts[0]), int(parts[1]), int(parts[2])
    return ((mm * 60 + ss) * 100 + cc) * 10


def ascii_fold(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


def normalize_hex_color(raw_color: str) -> str:
    cleaned = raw_color.strip().lower().replace("0x", "").lstrip("#")
    if re.fullmatch(r"[0-9a-f]{6}", cleaned):
        return f"#{cleaned}"
    return "#ffffff"


def jpeg_dimensions(path: str) -> tuple[Optional[int], Optional[int]]:
    with open(path, "rb") as f:
        b = f.read()
    if len(b) < 4 or b[:2] != b"\xff\xd8":
        return None, None
    i = 2
    while i + 4 < len(b):
        if b[i] != 0xFF:
            break
        while i < len(b) and b[i] == 0xFF:
            i += 1
        if i >= len(b):
            break
        marker = b[i]
        i += 1
        if marker in (0xC0, 0xC1, 0xC2):
            if i + 7 <= len(b):
                h, w = struct.unpack(">HH", b[i + 3 : i + 7])
                return w, h
            break
        if marker in (0xD9, 0xDA):
            break
        if marker == 0x00 or marker == 0x01 or (0xD0 <= marker <= 0xD7):
            continue
        if i + 2 > len(b):
            break
        seg_len = struct.unpack(">H", b[i : i + 2])[0]
        i += seg_len
    return None, None


def probe_mp3(path: str, use_ffprobe: bool = False) -> dict:
    if use_ffprobe:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration,bit_rate:stream=sample_rate,channels",
                "-of",
                "json",
                path,
            ]
        )
        info = json.loads(out)
        st = info["streams"][0]
        br_raw = info["format"].get("bit_rate")
        return {
            "durationMs": round(float(info["format"]["duration"]) * 1000),
            "bitrateKbps": round(int(br_raw) / 1000) if br_raw else None,
            "sampleRateHz": int(st["sample_rate"]),
            "channels": int(st["channels"]),
        }

    sr_v1 = [44100, 48000, 32000, 0]
    br_v1_l3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
    fsize = os.path.getsize(path)
    with open(path, "rb") as f:
        b = f.read(65536)
    pos = 0
    if b[:3] == b"ID3":
        sz = ((b[6] & 0x7F) << 21) | ((b[7] & 0x7F) << 14) | ((b[8] & 0x7F) << 7) | (b[9] & 0x7F)
        pos = 10 + sz
        if pos >= len(b):
            with open(path, "rb") as f:
                f.seek(pos)
                b = f.read(16384)
            pos = 0
    while pos + 4 <= len(b):
        if b[pos] == 0xFF and (b[pos + 1] & 0xE0) == 0xE0:
            h = struct.unpack(">I", b[pos : pos + 4])[0]
            if ((h >> 19) & 3) == 3 and ((h >> 17) & 3) == 1:
                br = br_v1_l3[(h >> 12) & 0xF]
                sr = sr_v1[(h >> 10) & 3]
                if br and sr:
                    return {
                        "durationMs": round(((fsize - pos) * 8) / br),
                        "bitrateKbps": br,
                        "sampleRateHz": sr,
                        "channels": 2,
                    }
        pos += 1
    return {"durationMs": None, "bitrateKbps": None, "sampleRateHz": None, "channels": None}


def build_lookup_maps(entries: list[str]) -> tuple[dict[str, str], dict[str, str]]:
    exact = {}
    folded = {}
    for item in sorted(entries):
        exact[item.lower()] = item
        folded.setdefault(ascii_fold(item).lower(), item)
    return exact, folded


def resolve_lookup(
    keys: list[str],
    exact_map: dict[str, str],
    folded_map: dict[str, str],
) -> Optional[str]:
    for key in keys:
        if key in exact_map:
            return exact_map[key]
    for key in keys:
        folded_key = ascii_fold(key)
        if folded_key in folded_map:
            return folded_map[folded_key]
    return None


def build_manifest(
    source_dir: str,
    out_dir: str,
    use_ffprobe: bool = False,
    copy_slides: bool = False,
    extract_swf_ui: bool = False,
    workers: int = 8,
) -> tuple[str, dict]:
    swf_path = os.path.join(source_dir, "Himnario.swf")
    swf_info = parse_swf(swf_path)

    os.makedirs(out_dir, exist_ok=True)
    if extract_swf_ui:
        extract_swf_images(swf_info, os.path.join(out_dir, "swf_ui_assets"))

    xml_str = extract_embedded_xml(swf_info["abcBlocks"])
    hymns_xml = ET.fromstring(f"<root>{xml_str}</root>").findall("himnos")

    letra_root = os.path.join(source_dir, "Letra")
    cant_root = os.path.join(source_dir, "MUSICA", "cantado")
    inst_root = os.path.join(source_dir, "MUSICA", "instrumental")

    letra_exact, letra_folded = build_lookup_maps(
        [d for d in os.listdir(letra_root) if os.path.isdir(os.path.join(letra_root, d))]
    )
    cant_files = [f for f in os.listdir(cant_root) if f.lower().endswith(".mp3")]
    inst_files = [f for f in os.listdir(inst_root) if f.lower().endswith(".mp3")]
    cant_exact, cant_folded = build_lookup_maps(cant_files)
    inst_exact, inst_folded = build_lookup_maps(inst_files)

    audio_paths_to_probe: list[str] = []
    parsed_entries = []

    for h in hymns_xml:
        num = int(h.findtext("numero", "0"))
        raw_mp3 = h.findtext("mp3", "")
        raw_tiempos = h.findtext("tiempos", "")
        warnings: list[str] = []
        sync_status = "ok"

        # Recover hymn 217 where timestamps were pasted into the <mp3> tag.
        m217 = re.match(r"^(\d+)\s+([0-9:|]+)-\s*(.+)$", raw_mp3)
        if m217:
            slug_hint = f"{int(m217.group(1)):03d} - {m217.group(3)}"
            raw_tiempos = "00:00:00|" + "|".join(f"{t}:00" for t in m217.group(2).split("|"))
            sync_status = "repaired_from_mp3_tag"
            warnings.append("xml_mp3_contained_timestamps")
        else:
            slug_hint = raw_mp3

        cand_keys = [slug_hint.lower(), ascii_fold(slug_hint).lower()]
        ldir = resolve_lookup(cand_keys, letra_exact, letra_folded)
        mp3_keys = [f"{k}.mp3" for k in cand_keys]
        cf = resolve_lookup(mp3_keys, cant_exact, cant_folded)
        inf = resolve_lookup(mp3_keys, inst_exact, inst_folded)

        if ldir and ldir.lower() != slug_hint.lower():
            warnings.append("xml_mp3_accent_mismatch")

        slide_files: list[str] = []
        if ldir:
            for fn in sorted(os.listdir(os.path.join(letra_root, ldir))):
                if re.fullmatch(r"\d{2}\.jpg", fn):
                    slide_files.append(fn)
                else:
                    warnings.append(f"ignored_non_slide:{fn}")

        ts_list = [x for x in raw_tiempos.split("|") if x]
        if len(ts_list) != len(slide_files):
            sync_status = "incomplete_timestamps"
            warnings.append(f"timestamp_count_mismatch:{len(ts_list)}_vs_{len(slide_files)}")

        if cf:
            audio_paths_to_probe.append(os.path.join(cant_root, cf))
        if inf:
            audio_paths_to_probe.append(os.path.join(inst_root, inf))

        variants_info = []
        if num == 614:
            for letter in ("B", "C", "D", "E", "F", "G"):
                v_cant = (
                    cant_exact.get(f"614 -  amenes {letter.lower()}.mp3")
                    or cant_exact.get(f"614 - amenes {letter.lower()}.mp3")
                )
                v_inst = (
                    inst_exact.get(f"614 - amenes {letter.lower()}.mp3")
                    or inst_exact.get(f"614 -  amenes {letter.lower()}.mp3")
                )
                if v_cant:
                    audio_paths_to_probe.append(os.path.join(cant_root, v_cant))
                if v_inst:
                    audio_paths_to_probe.append(os.path.join(inst_root, v_inst))
                variants_info.append((letter, v_cant, v_inst))

        parsed_entries.append(
            {
                "num": num,
                "title": h.findtext("titulo", ""),
                "slug_hint": slug_hint,
                "themeColor": normalize_hex_color(h.findtext("color", "0xffffff")),
                "sync_status": sync_status,
                "warnings": warnings,
                "ldir": ldir,
                "cf": cf,
                "inf": inf,
                "slide_files": slide_files,
                "ts_list": ts_list,
                "variants_info": variants_info,
            }
        )

    unique_audio_paths = sorted(set(audio_paths_to_probe))
    probed_cache: dict[str, dict] = {}
    if use_ffprobe and workers > 1:
        with ThreadPoolExecutor(max_workers=workers) as executor:
            for path, meta in zip(
                unique_audio_paths,
                executor.map(lambda p: probe_mp3(p, True), unique_audio_paths),
            ):
                probed_cache[path] = meta
    else:
        for path in unique_audio_paths:
            probed_cache[path] = probe_mp3(path, use_ffprobe)

    used_cant = set()
    used_inst = set()
    hymns_out = []

    for entry in parsed_entries:
        num = entry["num"]
        ldir = entry["ldir"]
        cf = entry["cf"]
        inf = entry["inf"]
        slide_files = entry["slide_files"]
        ts_list = entry["ts_list"]

        if cf:
            used_cant.add(cf)
        if inf:
            used_inst.add(inf)

        sung_meta = (
            {"file": f"MUSICA/cantado/{cf}", **probed_cache[os.path.join(cant_root, cf)]}
            if cf
            else None
        )
        inst_meta = (
            {"file": f"MUSICA/instrumental/{inf}", **probed_cache[os.path.join(inst_root, inf)]}
            if inf
            else None
        )

        slides_json = []
        for idx, fn in enumerate(slide_files):
            src_img = os.path.join(letra_root, ldir, fn)
            w, ht = jpeg_dimensions(src_img)
            if copy_slides:
                dst_dir = os.path.join(out_dir, "slides", f"{num:03d}")
                os.makedirs(dst_dir, exist_ok=True)
                shutil.copy2(src_img, os.path.join(dst_dir, fn))
            raw_ts = ts_list[idx] if idx < len(ts_list) else None
            ms = parse_timestamp_ms(raw_ts) if raw_ts else None
            slides_json.append(
                {
                    "index": idx + 1,
                    "file": f"Letra/{ldir}/{fn}",
                    "width": w,
                    "height": ht,
                    "rawTimestamp": raw_ts,
                    "startMs": ms,
                    "endMs": None,
                    "durationMs": None,
                    "swfFrameAt24Fps": round(ms * swf_info["fps"] / 1000) if ms is not None else None,
                }
            )

        for idx, slide in enumerate(slides_json):
            if slide["startMs"] is not None:
                if idx + 1 < len(slides_json) and slides_json[idx + 1]["startMs"] is not None:
                    end_ms = slides_json[idx + 1]["startMs"]
                elif len(ts_list) == len(slide_files) and sung_meta:
                    end_ms = sung_meta["durationMs"]
                else:
                    end_ms = None
                slide["endMs"] = end_ms
                slide["durationMs"] = (end_ms - slide["startMs"]) if end_ms is not None else None

        audio_block: dict = {"sung": sung_meta, "instrumental": inst_meta}
        if num == 614:
            variants = []
            for letter, v_cant, v_inst in entry["variants_info"]:
                if v_cant:
                    used_cant.add(v_cant)
                if v_inst:
                    used_inst.add(v_inst)
                variants.append(
                    {
                        "label": f"Amenes {letter}",
                        "sung": (
                            {
                                "file": f"MUSICA/cantado/{v_cant}",
                                **probed_cache[os.path.join(cant_root, v_cant)],
                            }
                            if v_cant
                            else None
                        ),
                        "instrumental": (
                            {
                                "file": f"MUSICA/instrumental/{v_inst}",
                                **probed_cache[os.path.join(inst_root, v_inst)],
                            }
                            if v_inst
                            else None
                        ),
                    }
                )
            audio_block["variants"] = variants

        hymns_out.append(
            {
                "number": num,
                "paddedNumber": f"{num:03d}",
                "title": entry["title"],
                "slug": ldir or entry["slug_hint"],
                "themeColor": entry["themeColor"],
                "slideCount": len(slides_json),
                "syncStatus": entry["sync_status"],
                "warnings": entry["warnings"],
                "audio": audio_block,
                "slides": slides_json,
            }
        )

    hymns_out.sort(key=lambda item: item["number"])

    manifest = {
        "schemaVersion": "1.0.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": {
            "swfFile": "Himnario.swf",
            "swfVersion": swf_info["swfVersion"],
            "stageFps": swf_info["fps"],
            "stageSize": swf_info["stageSize"],
            "totalHymns": len(hymns_out),
        },
        "hymns": hymns_out,
    }

    out_json = os.path.join(out_dir, "hymnal_manifest.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    stats = {
        "totalHymns": len(hymns_out),
        "totalSlides": sum(h["slideCount"] for h in hymns_out),
        "missingSung": sum(1 for h in hymns_out if h["audio"]["sung"] is None),
        "missingInstrumental": sum(1 for h in hymns_out if h["audio"]["instrumental"] is None),
        "missingSlides": sum(1 for h in hymns_out if h["slideCount"] == 0),
        "syncOk": sum(1 for h in hymns_out if h["syncStatus"] == "ok"),
        "syncRepaired": sum(1 for h in hymns_out if h["syncStatus"] == "repaired_from_mp3_tag"),
        "syncIncomplete": sum(1 for h in hymns_out if h["syncStatus"] == "incomplete_timestamps"),
        "ignoredCantadoOrphans": sorted(set(cant_files) - used_cant),
        "ignoredInstrumentalOrphans": sorted(set(inst_files) - used_inst),
    }
    return out_json, stats


def print_verification_report(out_json: str, stats: dict) -> bool:
    with open(out_json, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    by_num = {h["number"]: h for h in manifest["hymns"]}

    print(f"Generated: {out_json}")
    print(f"Total hymns: {stats['totalHymns']} | Total slides: {stats['totalSlides']}")
    print(
        f"Missing -> sung: {stats['missingSung']}, instrumental: {stats['missingInstrumental']}, slides: {stats['missingSlides']}"
    )
    print(
        f"Sync status -> ok: {stats['syncOk']}, repaired_from_mp3_tag: {stats['syncRepaired']}, incomplete_timestamps: {stats['syncIncomplete']}"
    )
    print(f"Ignored orphan MP3s (cantado): {stats['ignoredCantadoOrphans']}")
    print(f"Ignored orphan MP3s (instrumental): {stats['ignoredInstrumentalOrphans']}")

    h150 = by_num.get(150)
    h217 = by_num.get(217)
    h275 = by_num.get(275)
    h312 = by_num.get(312)
    h570 = by_num.get(570)
    h614 = by_num.get(614)

    if h150:
        print(f"#150 startMs: {[s['startMs'] for s in h150['slides']]}")
    if h217:
        print(f"#217 syncStatus={h217['syncStatus']} slides={h217['slideCount']} startMs={[s['startMs'] for s in h217['slides']]}")
    if h275:
        print(f"#275 slug={h275['slug']} warnings={h275['warnings']}")
    if h312:
        print(f"#312 slideCount={h312['slideCount']} warnings={h312['warnings']}")
    if h570:
        print(f"#570 slug={h570['slug']} warnings={h570['warnings']}")
    if h614:
        variants = h614["audio"].get("variants", [])
        print(
            f"#614 syncStatus={h614['syncStatus']} slides={h614['slideCount']} variants={len(variants)} "
            f"all_variants_resolved={all(v['sung'] and v['instrumental'] for v in variants)}"
        )

    valid = (
        stats["totalHymns"] == 614
        and stats["missingSung"] == 0
        and stats["missingInstrumental"] == 0
        and stats["missingSlides"] == 0
        and h217 is not None
        and h217["syncStatus"] == "repaired_from_mp3_tag"
        and h217["slideCount"] == 7
        and h312 is not None
        and h312["slideCount"] == 13
        and h614 is not None
        and h614["syncStatus"] == "incomplete_timestamps"
        and len(h614["audio"].get("variants", [])) == 6
    )
    return valid


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Extract Flash hymnal metadata, images, and ms timings.")
    parser.add_argument("--source", default=r"d:\HIMNARIO")
    parser.add_argument("--out", default=os.path.join("src", "data"))
    parser.add_argument("--use-ffprobe", action="store_true")
    parser.add_argument("--copy-slides", action="store_true")
    parser.add_argument("--extract-swf-ui", action="store_true")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()

    out_file, summary = build_manifest(
        args.source,
        args.out,
        use_ffprobe=args.use_ffprobe,
        copy_slides=args.copy_slides,
        extract_swf_ui=args.extract_swf_ui,
        workers=args.workers,
    )
    ok = print_verification_report(out_file, summary)
    if not ok:
        print("Validation check failed.", file=sys.stderr)
        sys.exit(1)
