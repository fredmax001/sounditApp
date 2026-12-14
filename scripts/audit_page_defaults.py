#!/usr/bin/env python3
"""Audit all active Sound It pages for authentic platform defaults:
1. Light + Dark theme responsiveness (no un-paired dark-only root backgrounds / missing dark: variants)
2. Multi-language i18n wiring (useTranslation or useAppDefaults)
3. Route wiring in App.tsx and PageContainer/layout safety

Usage:
    python3 scripts/audit_page_defaults.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES_DIR = ROOT / "app" / "src" / "pages"
APP_TSX = ROOT / "app" / "src" / "App.tsx"

# Disabled / legacy pages intentionally redirected to entertainment routes
DISABLED_PREFIXES = ("vendor/",)
DISABLED_FILES = {
    "Food.tsx",
    "Marketplace.tsx",
    "Vendors.tsx",
    "VendorDetail.tsx",
    "VendorStore.tsx",
    "ProductCheckout.tsx",
    "Assistant.tsx",
}

DARK_ROOT_RE = re.compile(
    r"(?<!dark:)\bbg-(?:#(?:0[0-9a-fA-F]{5}|1[0-9a-fA-F]{5}|0[0-9a-fA-F]{2}|1[0-9a-fA-F]{2})|black(?!\s*/)|zinc-900|zinc-950|neutral-900|neutral-950|slate-900|gray-900)\b"
)
UNPAIRED_TEXT_WHITE_RE = re.compile(r"(?<!dark:)\btext-white\b")


def is_disabled(rel: str) -> bool:
    return rel.startswith(DISABLED_PREFIXES) or rel in DISABLED_FILES


def main() -> int:
    app_src = APP_TSX.read_text(encoding="utf-8") if APP_TSX.exists() else ""
    failures: list[str] = []
    warnings: list[str] = []
    checked = 0

    for path in sorted(PAGES_DIR.rglob("*.tsx")):
        rel = path.relative_to(PAGES_DIR).as_posix()
        if is_disabled(rel) or rel == "admin/AdminLayout.tsx":
            continue

        checked += 1
        txt = path.read_text(encoding="utf-8")

        has_i18n = "useTranslation" in txt or "useAppDefaults" in txt
        has_dark_variant = "dark:" in txt or "PageContainer" in txt
        dark_bgs = len(DARK_ROOT_RE.findall(txt))
        text_whites = len(UNPAIRED_TEXT_WHITE_RE.findall(txt))

        if not has_i18n:
            failures.append(f"[i18n missing] app/src/pages/{rel}: import useTranslation or useAppDefaults")

        if not has_dark_variant and (dark_bgs > 0 or text_whites > 2):
            failures.append(
                f"[light-mode missing] app/src/pages/{rel}: found dark-only classes (bg={dark_bgs}, text-white={text_whites}) with no dark: variants"
            )
        elif dark_bgs > 6:
            warnings.append(
                f"[light-mode review] app/src/pages/{rel}: {dark_bgs} dark backgrounds without dark: prefix (verify only used on image/video scrims)"
            )

        stem = path.stem
        if stem not in ("Onboarding", "CreateEventMobile") and stem not in app_src:
            warnings.append(f"[route check] app/src/pages/{rel}: '{stem}' not referenced in App.tsx")

    print(f"Checked {checked} active pages under app/src/pages/")
    for w in warnings:
        print(f"WARN  {w}")
    for f in failures:
        print(f"FAIL  {f}")

    if failures:
        print(f"\nFailed: {len(failures)} default-compliance issue(s) found.")
        return 1

    print(f"OK: All {checked} active pages satisfy Light Mode & i18n defaults ({len(warnings)} advisory warning(s)).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
