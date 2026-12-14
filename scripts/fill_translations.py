#!/usr/bin/env python3
"""Gap-fill machine translations for the Sound It locale files.

Every leaf that exists in ``en.json`` but is missing (or blank) in a target
locale is machine translated and merged in. Existing human translations are
never overwritten, so partially translated locales keep their curated copy and
only the holes get filled.

Placeholders (``{{name}}``, ``{count}``), HTML tags, URLs, e-mails and brand
names are replaced with ``[[n]]`` tokens before the text is sent to the
translator and restored afterwards, so nothing structural is ever translated.

Usage
-----
    python3 scripts/fill_translations.py --dry-run
    python3 scripts/fill_translations.py --lang es
    python3 scripts/fill_translations.py            # every incomplete locale
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, Iterable, List, Sequence, Tuple

LOCALES_DIR = Path(__file__).resolve().parent.parent / "app" / "src" / "i18n" / "locales"
CACHE_DIR = Path(__file__).resolve().parent / ".translation_cache"

SOURCE_LANG = "en"
ENDPOINT = "https://clients5.google.com/translate_a/t"

# Locales that are known to be incomplete. "fr" and "zh" are complete.
DEFAULT_LANGS = ["es", "ar", "ru", "de", "ja", "ko", "pt"]

# ---------------------------------------------------------------------------
# Token protection
# ---------------------------------------------------------------------------

# Longest first so "Sound It Entertainment" wins over "Sound It".
BRANDS = [
    "Sound It Entertainment",
    "RNB & Slow Sessions",
    "Sound It DJ",
    "Sound It Tech",
    "Fred Max Hub",
    "Sound It Events",
    "Sound It",
    "SoundIt",
    "BOA Festival",
    "Deck Salone",
    "Fred Max",
    "WeChat Pay",
    "WeChat",
    "Alipay",
    "YooPay",
    "Yoopay",
    "PayPal",
    "Apple Pay",
    "Google Pay",
    "SoundCloud",
    "Apple Music",
    "HearThis.at",
    "Audiomack",
    "Mixcloud",
    "Spotify",
    "YouTube",
    "Instagram",
    "TikTok",
    "WhatsApp",
    "Telegram",
    "Facebook",
    "Twitter",
    "Douyin",
    "RedNote",
    "小红书",
    "Stripe",
    "BOA",
    "RNB",
]

# Short all-caps brands are matched case-sensitively: a case-insensitive match
# would hit ordinary words ("Dash-boa-rd", "clip-boa-rd").
ACRONYMS = {"BOA", "RNB"}

_LONG_BRANDS = sorted(
    (b for b in BRANDS if b not in ACRONYMS),
    key=len,
    reverse=True,
)

_STRUCTURE_RE = re.compile(
    r"\{\{[^{}]{0,120}\}\}"          # {{count}}
    r"|\{[A-Za-z0-9_]{1,40}\}"       # {count}
    r"|<[^<>]{1,400}>"               # <strong>, </p>, <a href="...">
    r"|https?://[^\s<>\"']+"         # bare URLs
    r"|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",  # e-mail addresses
    re.IGNORECASE,
)

_WORD_START = r"(?<![A-Za-z0-9])"
_WORD_END = r"(?![A-Za-z0-9])"

_LONG_BRAND_RE = re.compile(
    _WORD_START
    + "(?:"
    + "|".join(re.escape(b) for b in _LONG_BRANDS)
    + ")"
    + _WORD_END,
    re.IGNORECASE,
)

_ACRONYM_RE = re.compile(
    _WORD_START + "(?:" + "|".join(sorted(ACRONYMS, key=len, reverse=True)) + ")" + _WORD_END
)

# Tolerant restore: some engines rewrite the brackets (spaces, full width).
_RESTORE_RE = re.compile(r"[\[\uFF3B]\s*[\[\uFF3B]\s*(\d+)\s*[\]\uFF3D]\s*[\]\uFF3D]")

_LETTER_RE = re.compile(r"[A-Za-z\u00C0-\u024F]")


def tokenize(text: str) -> Tuple[str, List[str]]:
    """Return ``text`` with protected fragments replaced by ``[[n]]`` tokens."""
    tokens: List[str] = []

    def _sub(match: re.Match) -> str:
        tokens.append(match.group(0))
        return f"[[{len(tokens) - 1}]]"

    # Structure first (placeholders, tags, URLs, e-mails) so brand-like words
    # inside markup/URLs are never touched, then long brands, then acronyms.
    text = _STRUCTURE_RE.sub(_sub, text)
    text = _LONG_BRAND_RE.sub(_sub, text)
    text = _ACRONYM_RE.sub(_sub, text)
    return text, tokens


def detokenize(text: str, tokens: Sequence[str]) -> str | None:
    """Restore protected fragments. Returns ``None`` when a token was lost."""
    seen: set[int] = set()
    broken = False

    def _sub(match: re.Match) -> str:
        nonlocal broken
        idx = int(match.group(1))
        if idx >= len(tokens) or idx in seen:
            broken = True
            return match.group(0)
        seen.add(idx)
        return tokens[idx]

    restored = _RESTORE_RE.sub(_sub, text)
    if broken or len(seen) != len(tokens):
        return None
    return restored


def needs_translation(text: Any) -> bool:
    """True when the value is a non-trivial English string worth translating."""
    if not isinstance(text, str):
        return False
    stripped = text.strip()
    if not stripped:
        return False
    probe, _ = tokenize(stripped)
    # Nothing but tokens / punctuation / digits left -> leave as is.
    return bool(_LETTER_RE.search(probe))


# ---------------------------------------------------------------------------
# Tree helpers
# ---------------------------------------------------------------------------

Path = Tuple[Any, ...]


def walk(tree: Any, path: Path = ()) -> Iterable[Tuple[Path, Any]]:
    if isinstance(tree, dict):
        for key, value in tree.items():
            yield from walk(value, path + (key,))
    elif isinstance(tree, list):
        for index, value in enumerate(tree):
            yield from walk(value, path + (index,))
    else:
        yield path, tree


def get_at(tree: Any, path: Path) -> Any:
    node = tree
    for step in path:
        if isinstance(step, int):
            if not isinstance(node, list) or step >= len(node):
                return _MISSING
            node = node[step]
        else:
            if not isinstance(node, dict) or step not in node:
                return _MISSING
            node = node[step]
    return node


class _Missing:
    pass


_MISSING = _Missing()

# Fields that are identifiers / asset names and must stay untranslated.
SKIP_FIELDS = {
    "icon",
    "url",
    "href",
    "link",
    "image",
    "imageUrl",
    "image_url",
    "logo",
    "logo_url",
    "key",
    "id",
    "slug",
    "type",
    "color",
    "emoji",
}


def collect_missing(
    source: Any,
    target: Any,
    *,
    include_same_as_en: bool = False,
) -> List[Tuple[Path, str]]:
    """Leaf paths present in ``source`` that need translation in ``target``."""
    missing: List[Tuple[Path, str]] = []
    for path, value in walk(source):
        if not isinstance(value, str):
            continue
        if path and isinstance(path[-1], str) and path[-1] in SKIP_FIELDS:
            continue
        if not value.strip():
            continue
        current = get_at(target, path)
        if isinstance(current, str) and current.strip():
            if not (include_same_as_en and current.strip() == value.strip()):
                continue
        if not needs_translation(value):
            continue
        missing.append((path, value))
    return missing


def set_at(tree: Dict[str, Any], path: Path, value: Any) -> None:
    node: Any = tree
    for depth, step in enumerate(path[:-1]):
        nxt = path[depth + 1]
        if isinstance(step, int):
            while len(node) <= step:
                node.append(None)
            if not isinstance(node[step], (dict, list)):
                node[step] = [] if isinstance(nxt, int) else {}
            node = node[step]
        else:
            if not isinstance(node.get(step), (dict, list)):
                node[step] = [] if isinstance(nxt, int) else {}
            node = node[step]

    last = path[-1]
    if isinstance(last, int):
        while len(node) <= last:
            node.append(None)
        node[last] = value
    else:
        node[last] = value


def build_tree(source: Any, target: Any) -> Any:
    """Rebuild ``target`` in ``source`` order, dropping nothing valuable."""
    if isinstance(source, dict):
        base = target if isinstance(target, dict) else {}
        result: Dict[str, Any] = {}
        for key, value in source.items():
            result[key] = build_tree(value, base.get(key, _MISSING))
        # Preserve keys that only exist in the translation.
        for key, value in base.items():
            if key not in result:
                result[key] = value
        return result

    if isinstance(source, list):
        base = target if isinstance(target, list) else []
        return [
            build_tree(item, base[index] if index < len(base) else _MISSING)
            for index, item in enumerate(source)
        ]

    if isinstance(source, str):
        if isinstance(target, str) and target.strip():
            return target
        return source

    return target if target is not _MISSING else source


# ---------------------------------------------------------------------------
# Translator
# ---------------------------------------------------------------------------


class Translator:
    def __init__(self, lang: str, *, delay: float = 0.12, verbose: bool = True) -> None:
        self.lang = lang
        self.delay = delay
        self.base_delay = delay
        self.verbose = verbose
        self.cache_path = CACHE_DIR / f"{SOURCE_LANG}-{lang}.json"
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        if self.cache_path.exists():
            try:
                self.cache: Dict[str, str] = json.loads(self.cache_path.read_text("utf-8"))
            except json.JSONDecodeError:
                self.cache = {}
        else:
            self.cache = {}
        self.requests = 0
        self.failures = 0

    # -- cache ------------------------------------------------------------
    def save_cache(self) -> None:
        tmp = self.cache_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.cache, ensure_ascii=False, indent=0), "utf-8")
        tmp.replace(self.cache_path)

    # -- transport --------------------------------------------------------
    def _request(self, texts: Sequence[str]) -> List[str]:
        params: List[Tuple[str, str]] = [
            ("client", "dict-chrome-ex"),
            ("sl", SOURCE_LANG),
            ("tl", self.lang),
        ]
        params.extend(("q", text) for text in texts)
        url = ENDPOINT + "?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
                ),
                "Accept": "application/json,text/plain,*/*",
            },
        )
        with urllib.request.urlopen(req, timeout=60) as response:
            payload = json.loads(response.read().decode("utf-8"))

        if isinstance(payload, str):
            payload = [payload]
        if not isinstance(payload, list) or len(payload) != len(texts):
            raise ValueError(f"unexpected payload shape ({type(payload).__name__})")
        return [item if isinstance(item, str) else str(item) for item in payload]

    def _translate_batch(self, texts: Sequence[str]) -> List[str]:
        backoff = [2, 5, 15, 40, 90]
        for attempt, wait in enumerate(backoff):
            try:
                self.requests += 1
                result = self._request(texts)
                # Successful call: relax the adaptive throttle back down.
                if self.delay > self.base_delay:
                    self.delay = max(self.base_delay, self.delay * 0.7)
                return result
            except urllib.error.HTTPError as exc:
                if exc.code == 429:
                    # Rate limited: throttle the whole run, not just this batch.
                    self.delay = min(5.0, max(self.delay * 2, 0.5))
                    wait = max(wait, 30)
                if attempt == len(backoff) - 1:
                    raise
                print(
                    f"    retry {attempt + 1}/{len(backoff)} in {wait}s "
                    f"({exc.code if isinstance(exc, urllib.error.HTTPError) else exc}) "
                    f"[delay now {self.delay:.2f}s]",
                    flush=True,
                )
                time.sleep(wait)
            except (urllib.error.URLError, ValueError, OSError) as exc:
                if attempt == len(backoff) - 1:
                    raise
                print(
                    f"    retry {attempt + 1}/{len(backoff)} in {wait}s ({exc}) "
                    f"[delay now {self.delay:.2f}s]",
                    flush=True,
                )
                time.sleep(wait)
        raise RuntimeError("unreachable")

    # -- public -----------------------------------------------------------
    def translate(self, texts: Sequence[str]) -> Dict[str, str]:
        """Translate ``texts`` (deduplicated) and return a source->target map."""
        pending: List[str] = []
        for text in dict.fromkeys(texts):
            if text not in self.cache:
                pending.append(text)

        total = len(pending)
        if total and self.verbose:
            print(f"  {self.lang}: {total} unique strings to translate", flush=True)

        done = 0
        index = 0
        while index < total:
            batch: List[str] = []
            size = 0
            while index < total and len(batch) < 40:
                candidate = pending[index]
                encoded = len(urllib.parse.quote(candidate, safe="")) + 4
                if batch and size + encoded > 1600:
                    break
                batch.append(candidate)
                size += encoded
                index += 1

            tokenised = []
            tokens_by_text: Dict[str, List[str]] = {}
            for text in batch:
                masked, tokens = tokenize(text)
                tokenised.append(masked)
                tokens_by_text[text] = tokens

            try:
                translated = self._translate_batch(tokenised)
            except Exception as exc:  # noqa: BLE001 - keep going, log clearly
                self.failures += len(batch)
                print(f"    ! batch failed ({exc}); leaving {len(batch)} strings in English")
                for text in batch:
                    self.cache[text] = text
                self.save_cache()
                done += len(batch)
                continue

            for source, result in zip(batch, translated):
                restored = detokenize(result, tokens_by_text[source])
                self.cache[source] = restored if restored else source
                if restored is None:
                    self.failures += 1

            done += len(batch)
            if done % 200 == 0 or done == total:
                print(f"    {self.lang}: {done}/{total}", flush=True)
            self.save_cache()
            time.sleep(self.delay)

        return {text: self.cache[text] for text in texts}


# ---------------------------------------------------------------------------
# Driver
# ---------------------------------------------------------------------------


def load(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def report(langs: Sequence[str]) -> None:
    source = load(LOCALES_DIR / f"{SOURCE_LANG}.json")
    print(f"source {SOURCE_LANG}.json: {len(list(walk(source)))} leaves")
    for lang in langs:
        path = LOCALES_DIR / f"{lang}.json"
        if not path.exists():
            print(f"  {lang}: missing file")
            continue
        target = load(path)
        missing = collect_missing(source, target)
        print(f"  {lang}: {len(missing)} strings missing")


def process(
    lang: str,
    *,
    verbose: bool = True,
    include_same_as_en: bool = False,
) -> None:
    source = load(LOCALES_DIR / f"{SOURCE_LANG}.json")
    target_path = LOCALES_DIR / f"{lang}.json"
    target = load(target_path) if target_path.exists() else {}

    missing = collect_missing(
        source,
        target,
        include_same_as_en=include_same_as_en,
    )
    if not missing:
        print(f"  {lang}: already complete")
        return

    if verbose:
        print(f"  {lang}: {len(missing)} strings missing -> translating")

    translator = Translator(lang, verbose=verbose)
    mapping = translator.translate([text for _, text in missing])

    merged = build_tree(source, target)
    applied = 0
    for path, text in missing:
        value = mapping.get(text)
        if value and value.strip():
            set_at(merged, path, value)
            applied += 1

    # Safety net: never leave a token behind in the output.
    leftovers = [
        path
        for path, value in walk(merged)
        if isinstance(value, str) and "[[" in value and "]]" in value
    ]
    for path in leftovers:
        fallback = get_at(source, path)
        if isinstance(fallback, str):
            set_at(merged, path, fallback)
    if leftovers:
        print(f"  {lang}: reverted {len(leftovers)} strings with unresolved tokens")

    target_path.write_text(
        json.dumps(merged, ensure_ascii=False, indent=2) + "\n", "utf-8"
    )
    print(
        f"  {lang}: wrote {applied}/{len(missing)} translations "
        f"({translator.requests} requests, {translator.failures} fallbacks)"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lang", action="append", help="locale code(s) to fill")
    parser.add_argument("--dry-run", action="store_true", help="only report the gaps")
    parser.add_argument(
        "--include-same-as-en",
        action="store_true",
        help="also re-translate target strings that match English verbatim",
    )
    parser.add_argument("--delay", type=float, default=0.12, help="pause between requests")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args()

    langs = args.lang or DEFAULT_LANGS

    if args.dry_run:
        report(langs)
        return 0

    for lang in langs:
        print(f"[{lang}]")
        process(
            lang,
            verbose=not args.quiet,
            include_same_as_en=args.include_same_as_en,
        )

    print("\nFinal gap report:")
    report(langs)
    return 0


if __name__ == "__main__":
    sys.exit(main())
