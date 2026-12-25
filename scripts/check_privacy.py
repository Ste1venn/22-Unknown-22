#!/usr/bin/env python3
"""Privacy & hygiene checker for the public 22 Unknown 22 repository.

Zero third-party dependencies. Scans git-tracked text files and validates
data/works.json. Exits 1 on any hit, 0 when clean.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SELF = "scripts/check_privacy.py"
EXCLUDED_FROM_TEXT_SCAN = {SELF, "LICENSE"}
BINARY_EXTENSIONS = {
    ".png",
    ".webp",
    ".jpg",
    ".jpeg",
    ".gif",
    ".ico",
    ".pdf",
    ".woff",
    ".woff2",
    ".ttf",
    ".mp4",
    ".zip",
    ".gz",
}

FORBIDDEN_TRACKED = [
    ("sensitive-file", re.compile(r"^data/state\.json$")),
    ("sensitive-file", re.compile(r"(^|/)\.env(\..+)?$")),
    ("sensitive-file", re.compile(r"(^|/)result\.md$")),
    ("sensitive-file", re.compile(r"(^|/)\.DS_Store$")),
    ("sensitive-file", re.compile(r"(^|/)\.gemini-task(/|$)")),
    ("sensitive-file", re.compile(r"^backups(/|$)")),
    ("sensitive-file", re.compile(r"\.tar\.gz$")),
    ("sensitive-file", re.compile(r"^node_modules(/|$)")),
    ("sensitive-file", re.compile(r"\.log$")),
]

PATTERNS = [
    ("email", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")),
    ("phone", re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")),
    ("wechat", re.compile(r"微信号|wxid_|微信：")),
    (
        "profile",
        re.compile(r"大学在读|高中在读|硕士在读|已在读|已在工作|出生日期|出生|手机号|你的姓名"),
    ),
    ("secret", re.compile(r"gho_|ghp_|sk-[A-Za-z0-9]{16,}|Bearer |ADMIN_KEY")),
    ("ipv4", re.compile(r"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])")),
]
ALLOWED_IPV4 = {"127.0.0.1", "0.0.0.0"}

WORKS_ALLOWED_KEYS = {
    "no",
    "name",
    "title",
    "summary",
    "tags",
    "links",
    "attending",
    "images",
}
WORKS_FORBIDDEN_KEYS = {
    "status",
    "email",
    "phone",
    "wechat",
    "birth",
    "birthday",
    "grade",
    "school",
    "schools",
}


def tracked_files() -> list[str]:
    try:
        out = subprocess.check_output(
            ["git", "-C", str(ROOT), "ls-files", "-z"], stderr=subprocess.DEVNULL
        )
        return [p for p in out.decode("utf-8", "replace").split("\0") if p]
    except (OSError, subprocess.CalledProcessError):
        files = []
        for p in ROOT.rglob("*"):
            if p.is_file() and ".git" not in p.parts:
                files.append(str(p.relative_to(ROOT)))
        return sorted(files)


def check_works_structure(hits: list[str]) -> int:
    path = ROOT / "data" / "works.json"
    if not path.exists():
        hits.append("data/works.json: [structure] missing file")
        return 0
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        hits.append(f"data/works.json: [structure] invalid JSON: {exc}")
        return 1
    if not isinstance(data, dict) or "event" not in data or "works" not in data:
        hits.append("data/works.json: [structure] top level must contain event + works")
        return 1
    works = data.get("works")
    if not isinstance(works, list) or not works:
        hits.append("data/works.json: [structure] works must be a non-empty list")
        return 1
    seen_no: set[int] = set()
    for idx, work in enumerate(works):
        where = f"data/works.json: works[{idx}]"
        if not isinstance(work, dict):
            hits.append(f"{where}: [structure] entry must be an object")
            continue
        keys = set(work.keys())
        extra = keys - WORKS_ALLOWED_KEYS
        if extra:
            hits.append(f"{where}: [structure] unknown keys: {sorted(extra)}")
        lowered = {k.lower() for k in keys}
        forbidden = lowered & WORKS_FORBIDDEN_KEYS
        if forbidden:
            hits.append(f"{where}: [structure] forbidden keys: {sorted(forbidden)}")
        no = work.get("no")
        if not isinstance(no, int) or isinstance(no, bool):
            hits.append(f"{where}: [structure] no must be an integer")
        elif no in seen_no:
            hits.append(f"{where}: [structure] duplicate no: {no}")
        else:
            seen_no.add(no)
        if not isinstance(work.get("name"), str) or not work["name"].strip():
            hits.append(f"{where}: [structure] name must be a non-empty string")
        if not isinstance(work.get("title"), str) or not work["title"].strip():
            hits.append(f"{where}: [structure] title must be a non-empty string")
        links = work.get("links", [])
        if not isinstance(links, list):
            hits.append(f"{where}: [structure] links must be a list")
        else:
            for li, link in enumerate(links):
                if not isinstance(link, dict) or "label" not in link or "url" not in link:
                    hits.append(f"{where}.links[{li}]: [structure] needs label + url")
                elif not str(link["url"]).startswith(("http://", "https://")):
                    hits.append(f"{where}.links[{li}]: [structure] url must be http(s)")
        images = work.get("images")
        if images is not None:
            if not isinstance(images, list):
                hits.append(f"{where}: [structure] images must be a list")
            else:
                for ii, image in enumerate(images):
                    if not isinstance(image, dict) or "src" not in image or "alt" not in image:
                        hits.append(f"{where}.images[{ii}]: [structure] needs src + alt")
                    elif not str(image["src"]).startswith("/works/"):
                        hits.append(
                            f"{where}.images[{ii}]: [structure] src must start with /works/"
                        )
    return len(works)


def main() -> int:
    hits: list[str] = []
    files = tracked_files()

    for rel in files:
        for kind, rx in FORBIDDEN_TRACKED:
            if rx.search(rel):
                hits.append(f"{rel}: [{kind}] sensitive file is tracked")

    scanned = 0
    for rel in files:
        if rel in EXCLUDED_FROM_TEXT_SCAN:
            continue
        suffix = Path(rel).suffix.lower()
        if suffix in BINARY_EXTENSIONS:
            continue
        full = ROOT / rel
        if not full.is_file():
            continue
        raw = full.read_bytes()
        if b"\x00" in raw:
            continue
        text = raw.decode("utf-8", "ignore")
        scanned += 1
        for lineno, line in enumerate(text.splitlines(), start=1):
            for kind, rx in PATTERNS:
                for match in rx.finditer(line):
                    value = match.group(0)
                    if kind == "ipv4" and value in ALLOWED_IPV4:
                        continue
                    hits.append(f"{rel}:{lineno}: [{kind}] {value}")

    works_count = check_works_structure(hits)

    if hits:
        print(f"Privacy check FAILED: {len(hits)} issue(s)", file=sys.stderr)
        for hit in hits:
            print(hit, file=sys.stderr)
        return 1

    print(
        f"Privacy check passed: {len(files)} tracked files, {scanned} text files scanned, "
        f"{works_count} works validated, 0 hits."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
