#!/usr/bin/env python3
"""Remove translated leaves whose English source matches a regex.

Used to force a re-translation of entries that were produced by an older,
buggy tokenizer (for example the "dashboard" -> "guionboard" corruption caused
by an unbounded ``boa`` brand pattern). Deleting the leaf makes it "missing"
again so ``fill_translations.py`` picks it up on the next run.

Usage
-----
    python3 scripts/purge_translations.py --lang es --match '(?i)(boa|rnb)'
    python3 scripts/purge_translations.py --lang es --match 'dashboard' --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, List, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fill_translations import LOCALES_DIR, get_at, walk  # noqa: E402

Path_ = Tuple[Any, ...]


def prune(tree: Any, path: Path_) -> bool:
    """Delete ``path`` from ``tree``. Returns True when a leaf was removed."""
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--lang", required=True, action="append")
    parser.add_argument("--match", required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    pattern = re.compile(args.match)
    english = load(LOCALES_DIR / "en.json")

    targets: List[Path_] = []
    for path, value in walk(english):
        if isinstance(value, str) and pattern.search(value):
            targets.append(path)

    print(f"{len(targets)} English leaves match {args.match!r}")

    for lang in args.lang:
        locale_path = LOCALES_DIR / f"{lang}.json"
        data = load(locale_path)
        removed = 0
        samples = []
        for path in targets:
            current = get_at(data, path)
            if isinstance(current, str) and current.strip():
                if prune(data, path):
                    removed += 1
                    if len(samples) < 5:
                        samples.append(".".join(str(p) for p in path))
        print(f"[{lang}] cleared {removed} values")
        for sample in samples:
            print(f"    - {sample}")
        if not args.dry_run and removed:
            dump(locale_path, data)
            print(f"[{lang}] wrote {locale_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
