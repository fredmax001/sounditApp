#!/usr/bin/env python3
"""Blank target-locale leaves whose value is identical to the English source.

Identical values pass parity checks but still render English in the UI, which is
the main reason a language switch "only changes a few labels". Blanking them
makes fill_translations.py treat them as missing and translate them properly.

Legitimate identical values (brand names, symbols) are skipped via the
ALLOW_IDENTICAL allowlist from audit_translations.py, plus any value without
translatable letters.

Usage
-----
    python3 scripts/purge_identical.py --dry-run
    python3 scripts/purge_identical.py --lang fr --lang zh
    python3 scripts/purge_identical.py --lang es --verbose
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, List, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from audit_translations import ALLOW_IDENTICAL, LOCALES_DIR  # noqa: E402
from fill_translations import SKIP_FIELDS, get_at, walk  # noqa: E402

Path_ = Tuple[Any, ...]

# Person names, alt text and icon identifiers are legitimately identical.
NAME_LEAVES = {"name", "alt", "fullName", "firstName", "lastName"}
NAME_PARENTS = {"leader", "team", "collaborators"}

URL_RE = re.compile(r"^(https?://|mailto:|www\.)", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
ACRONYM_RE = re.compile(r"^[A-Z0-9&/.\- ]{1,6}$")


def blank(tree: Any, path: Path_) -> bool:
    """Set the leaf at ``path`` to "". Returns True when it was blanked."""
    node = tree
    for step in path[:-1]:
        if isinstance(step, int):
            if not isinstance(node, list) or step >= len(node):
                return False
            node = node[step]
        else:
            if not isinstance(node, dict) or step not in node:
                return False
            node = node[step]
    last = path[-1]
    if isinstance(last, int):
        if not isinstance(node, list) or last >= len(node):
            return False
        node[last] = ""
    else:
        if not isinstance(node, dict) or last not in node:
            return False
        node[last] = ""
    return True


def load(path: Path) -> Any:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def dump(path: Path, data: Any) -> None:
    with path.open("w", encoding="utf-8") as handle:
        handle.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def translatable(value: str) -> bool:
    return any(ch.isalpha() for ch in value)


def non_translatable(path: Path_, value: str) -> bool:
    """True for leaves that are identifiers, names or links, not prose."""
    segments = [str(step) for step in path]

    # Identifier / asset fields (icon names, urls, ids, colours…).
    if any(seg in SKIP_FIELDS for seg in segments[:-1]):
        return True

    # Person names and their alt text inside team/collaborator collections.
    if segments[-1] in NAME_LEAVES and any(
        seg in NAME_PARENTS for seg in segments[:-1]
    ):
        return True

    if URL_RE.match(value) or EMAIL_RE.match(value):
        return True

    # Short all-caps tokens (VIP, DJ, OK, 24/7…) carry no translatable meaning.
    if ACRONYM_RE.match(value.strip()):
        return True

    return False


def purge(lang: str, dry_run: bool, verbose: bool) -> int:
    english = load(LOCALES_DIR / "en.json")
    target_path = LOCALES_DIR / f"{lang}.json"
    target = load(target_path)

    cleared: List[Path_] = []
    for path, value in walk(target):
        if not isinstance(value, str) or not value.strip():
            continue
        source = get_at(english, path)
        if not isinstance(source, str):
            continue
        if value != source:
            continue
        if value in ALLOW_IDENTICAL or source in ALLOW_IDENTICAL:
            continue
        if not translatable(value):
            continue
        if non_translatable(path, value):
            continue
        if blank(target, path):
            cleared.append(path)

    if verbose:
        for path in cleared:
            print("    - " + ".".join(str(step) for step in path))

    if cleared and not dry_run:
        dump(target_path, target)

    print(f"[{lang}] {'would clear' if dry_run else 'cleared'} {len(cleared)} English-identical values")
    return len(cleared)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--lang",
        action="append",
        dest="langs",
        help="Locale code to purge (repeatable). Default: every non-English locale.",
    )
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    langs = args.langs or sorted(
        p.stem for p in LOCALES_DIR.glob("*.json") if p.stem != "en"
    )

    total = 0
    for lang in langs:
        total += purge(lang, args.dry_run, args.verbose)

    print(f"\nTotal: {total} ({'dry run' if args.dry_run else 'written'})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
