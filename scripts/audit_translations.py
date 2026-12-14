#!/usr/bin/env python3
"""Audit all locale files against en.json.

Checks, per locale:
  * valid JSON
  * leaf count / missing keys / extra keys
  * empty-string parity with English
  * array lengths and element field names
  * leftover machine tokens ([[0]], ]])
  * brand-mangling artefacts (board / guiónboard / Sonido ...)
  * values identical to English (untranslated leftovers), excluding intentional ones

Usage:
    python3 scripts/audit_translations.py
    python3 scripts/audit_translations.py --lang es --verbose
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Tuple

LOCALES_DIR = Path(__file__).resolve().parent.parent / "app" / "src" / "i18n" / "locales"
LANGS = ["en", "zh", "fr", "es", "pt", "ru", "ar", "de", "ja", "ko"]

TOKEN_RE = re.compile(r"\[\[\d+\]\]|]]")
ARTEFACT_RE = re.compile(r"(?i)guiónboard|\bboard\b")

# Values that are legitimately identical to English (brand names, symbols, numbers…)
ALLOW_IDENTICAL = {
    "Sound It",
    "SOUND IT",
    "BOA Festival",
    "RNB & Slow Sessions",
    "Deck Salone",
    "Fred Max Hub",
    "Sound It DJ",
    "Sound It Tech",
    "Sound It Events",
    "OK",
    "VIP",
    "FAQ",
    "DJ",
    "MC",
    "R&B",
    "Hip-Hop",
    "Afrobeats",
    "Amapiano",
    "WeChat",
    "Alipay",
    "Weibo",
    "Douyin",
    "TikTok",
    "Instagram",
    "YouTube",
    "Spotify",
    "SoundCloud",
    "Audiomack",
    "Apple Music",
    "HearThis.at",
    "Mixcloud",
    "Tidal",
    "Deezer",
    "Google",
    "Apple",
    "Yoopay",
    "Sound It Entertainment",
    "Sound It Entertainment Platform",
    "Sound It. Made for foreigners in China.",
}


def walk(node: Any, prefix: str = "") -> List[Tuple[str, Any]]:
    """Return (dotted key, leaf value) pairs for every string leaf."""
    out: List[Tuple[str, Any]] = []
    if isinstance(node, dict):
        for key, value in node.items():
            path = f"{prefix}.{key}" if prefix else key
            out.extend(walk(value, path))
    elif isinstance(node, list):
        for index, value in enumerate(node):
            path = f"{prefix}[{index}]"
            out.extend(walk(value, path))
    else:
        out.append((prefix, node))
    return out


def leaves_of(node: Any) -> Dict[str, Any]:
    return dict(walk(node))


def type_map(node: Any, prefix: str = "") -> Dict[str, str]:
    """Map every path to a coarse type so structure can be compared."""
    out: Dict[str, str] = {}
    if isinstance(node, dict):
        out[prefix or "."] = "dict"
        for key, value in node.items():
            path = f"{prefix}.{key}" if prefix else key
            out.update(type_map(value, path))
    elif isinstance(node, list):
        out[prefix or "."] = f"list:{len(node)}"
        for index, value in enumerate(node):
            out.update(type_map(value, f"{prefix}[{index}]"))
    else:
        out[prefix] = type(node).__name__
    return out


def audit(lang: str, en: Dict[str, Any], verbose: bool) -> Tuple[int, List[str]]:
    path = LOCALES_DIR / f"{lang}.json"
    problems: List[str] = []

    if not path.exists():
        return 1, [f"{lang}: file missing"]

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return 1, [f"{lang}: INVALID JSON — {exc}"]

    en_leaves = leaves_of(en)
    tr_leaves = leaves_of(data)

    missing = sorted(set(en_leaves) - set(tr_leaves))
    extra = sorted(set(tr_leaves) - set(en_leaves))

    # ---- structural parity -------------------------------------------------
    if missing:
        problems.append(f"{lang}: {len(missing)} missing keys (e.g. {', '.join(missing[:5])})")
    if extra:
        problems.append(f"{lang}: {len(extra)} extra keys (e.g. {', '.join(extra[:5])})")

    en_empty = {k for k, v in en_leaves.items() if v == ""}
    tr_empty = {k for k, v in tr_leaves.items() if v == ""}
    if en_empty != tr_empty:
        only_en = sorted(en_empty - tr_empty)
        only_tr = sorted(tr_empty - en_empty)
        if only_en:
            problems.append(f"{lang}: {len(only_en)} keys empty in en but filled here (e.g. {', '.join(only_en[:5])})")
        if only_tr:
            problems.append(f"{lang}: {len(only_tr)} keys filled in en but empty here (e.g. {', '.join(only_tr[:5])})")

    # ---- array / nested structure -----------------------------------------
    en_types = type_map(en)
    tr_types = type_map(data)
    for key in sorted(set(en_types) & set(tr_types)):
        if en_types[key] != tr_types[key]:
            problems.append(f"{lang}: type mismatch at {key}: en={en_types[key]} {lang}={tr_types[key]}")
    for key in sorted(set(en_types) - set(tr_types)):
        if not any(key.startswith(m + ".") or key.startswith(m + "[") for m in missing):
            if key not in missing:
                problems.append(f"{lang}: structure missing at {key} (en={en_types[key]})")

    # ---- content quality ---------------------------------------------------
    token_hits = [k for k, v in tr_leaves.items() if isinstance(v, str) and TOKEN_RE.search(v)]
    if token_hits:
        problems.append(f"{lang}: {len(token_hits)} values contain leftover tokens (e.g. {token_hits[:3]})")

    artefact_hits = [k for k, v in tr_leaves.items() if isinstance(v, str) and ARTEFACT_RE.search(v)]
    if artefact_hits:
        problems.append(f"{lang}: {len(artefact_hits)} brand-mangling artefacts (e.g. {artefact_hits[:3]})")

    if lang != "en":
        identical = [
            k
            for k, v in tr_leaves.items()
            if isinstance(v, str)
            and len(v) > 3
            and k in en_leaves
            and v == en_leaves[k]
            and v not in ALLOW_IDENTICAL
            and not re.fullmatch(r"[\W\d_]+", v)
        ]
        if identical:
            problems.append(f"{lang}: {len(identical)} values still identical to English")
            if verbose:
                for key in identical[:40]:
                    problems.append(f"    · {key} = {en_leaves[key]!r}")

    print(
        f"{lang:>3}  leaves={len(tr_leaves):>5}  missing={len(missing):>4}  "
        f"extra={len(extra):>3}  empty={len(tr_empty):>3}  "
        f"{'OK' if not problems else str(len(problems)) + ' issue(s)'}"
    )
    return (0 if not problems else 1), problems


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--lang", action="append", dest="langs")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    en = json.loads((LOCALES_DIR / "en.json").read_text(encoding="utf-8"))
    langs = args.langs or LANGS

    failures = 0
    all_problems: List[str] = []
    for lang in langs:
        code, problems = audit(lang, en, args.verbose)
        failures += code
        all_problems.extend(problems)

    if all_problems:
        print("\n--- problems ---")
        for problem in all_problems:
            print(problem)
        return 1

    print("\nAll locales passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
