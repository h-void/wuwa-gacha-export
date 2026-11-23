#!/usr/bin/env python3
"""Sync & validate Wuthering Waves hot-updatable convene metadata.

Zero external dependencies (Python 3.11+ standard library only).
- Fetches latest live game version and 5-star Resonator names (zh/en/ja/ko + resourceId)
  from static.nanoka.cc.
- Preserves manually curated zhTw overrides, standardFiveStarCharIds, extraPools, and phases.
- Validates every phase date range, pool ID, and featuredKeys reference.
- Preserves dataVersion when content is unchanged so scheduled CI runs stay noise-free.

Usage:
  python3 tools/sync_metadata.py
  python3 tools/sync_metadata.py --validate-only
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_METADATA_PATH = REPO_ROOT / "metadata" / "convene-metadata.json"
NANOKA_MANIFEST_URL = "https://static.nanoka.cc/manifest.json"
NANOKA_BASE = "https://static.nanoka.cc"
USER_AGENT = "wuwa-gacha-export-sync-metadata/1.0"

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VALID_KINDS = {"phase", "collab", "reverb"}
SAFE_VERSION_RE = re.compile(r"^[A-Za-z0-9._+-]+$")


def fetch_json(url: str) -> Any:
    for attempt in range(3):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
    raise RuntimeError(f"Failed to fetch {url}")


def slugify_resonator_key(en_name: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", en_name.strip().lower()).strip("_")
    return cleaned


def is_playable_five_star_resonator(char_id: int, row: dict[str, Any]) -> bool:
    if row.get("rank") != 5:
        return False
    en_name = str(row.get("en") or "").strip()
    zh_name = str(row.get("zh") or "").strip()
    if not en_name or not zh_name:
        return False
    # Exclude Rover variants (protagonist) and placeholder/test entries
    if en_name.lower().startswith("rover") or zh_name.startswith("漂泊者"):
        return False
    if char_id <= 0:
        return False
    return True


def next_data_version(today_str: str, prev_version: str | None) -> str:
    if not prev_version:
        return today_str
    if prev_version == today_str:
        return f"{today_str}.1"
    prefix = f"{today_str}."
    if prev_version.startswith(prefix):
        tail = prev_version[len(prefix) :]
        if tail.isdigit():
            return f"{today_str}.{int(tail) + 1}"
    return today_str


def validate_metadata(doc: dict[str, Any]) -> None:
    if doc.get("schemaVersion") != 1:
        raise ValueError(f"Unsupported schemaVersion: {doc.get('schemaVersion')}")
    std_ids = doc.get("standardFiveStarCharIds")
    if not isinstance(std_ids, list) or len(std_ids) < 5 or not all(isinstance(x, int) and x > 0 for x in std_ids):
        raise ValueError("standardFiveStarCharIds must be a non-empty list of positive integers")

    resonators = doc.get("resonators")
    if not isinstance(resonators, dict) or len(resonators) < 30:
        raise ValueError("resonators map is missing or unexpectedly small")
    for key, ref in resonators.items():
        if not isinstance(ref, dict) or not str(ref.get("zh", "")).strip() or not str(ref.get("en", "")).strip():
            raise ValueError(f"Invalid resonator entry: {key}")

    phases = doc.get("phases")
    if not isinstance(phases, list) or len(phases) < 40:
        raise ValueError("phases list is missing or unexpectedly small")
    seen_ids: set[str] = set()
    for phase in phases:
        pid = str(phase.get("id") or "")
        if not pid or pid in seen_ids:
            raise ValueError(f"Missing or duplicate phase id: {pid!r}")
        seen_ids.add(pid)
        if phase.get("kind") not in VALID_KINDS:
            raise ValueError(f"Invalid kind in phase {pid}: {phase.get('kind')!r}")
        start = str(phase.get("startDate") or "")
        end = str(phase.get("endDate") or "")
        if not DATE_RE.match(start) or not DATE_RE.match(end) or start > end:
            raise ValueError(f"Invalid date range in phase {pid}: {start}..{end}")
        pool_ids = phase.get("poolIds")
        if not isinstance(pool_ids, list) or not pool_ids:
            raise ValueError(f"Empty poolIds in phase {pid}")
        featured = phase.get("featuredKeys")
        if not isinstance(featured, list) or not featured:
            raise ValueError(f"Empty featuredKeys in phase {pid}")
        for fk in featured:
            if fk not in resonators:
                raise ValueError(f"Phase {pid} references unknown resonator key {fk!r}")


def sync_from_nanoka(doc: dict[str, Any]) -> None:
    manifest = fetch_json(NANOKA_MANIFEST_URL)
    ww = manifest.get("ww") or {}
    live_ver = str(ww.get("live") or ww.get("latest") or "").strip()
    if not live_ver or not SAFE_VERSION_RE.match(live_ver):
        raise RuntimeError(f"Unexpected Nanoka ww version: {live_ver!r}")

    doc["latestGameVersion"] = live_ver
    chars = fetch_json(f"{NANOKA_BASE}/ww/{live_ver}/character.json")
    if not isinstance(chars, dict) or len(chars) < 20:
        raise RuntimeError("Nanoka character.json response was unexpectedly small")

    resonators: dict[str, dict[str, Any]] = doc["resonators"]
    standard_set = set(doc.get("standardFiveStarCharIds") or [])

    # Build lookup indexes for existing curated resonators by normalized zh / en / resourceId
    by_resource_id: dict[int, str] = {}
    by_zh: dict[str, str] = {}
    by_en_lower: dict[str, str] = {}
    for key, ref in resonators.items():
        if isinstance(ref.get("resourceId"), int):
            by_resource_id[ref["resourceId"]] = key
        by_zh[str(ref.get("zh", "")).strip()] = key
        by_en_lower[str(ref.get("en", "")).strip().lower()] = key

    added_new = 0
    enriched = 0
    for id_str, row in sorted(chars.items(), key=lambda kv: int(kv[0]) if kv[0].isdigit() else 0):
        if not id_str.isdigit() or not isinstance(row, dict):
            continue
        cid = int(id_str)
        if not is_playable_five_star_resonator(cid, row):
            continue
        if cid in standard_set:
            continue

        zh = str(row.get("zh") or "").strip()
        en = str(row.get("en") or "").strip()
        ja = str(row.get("ja") or "").strip()
        ko = str(row.get("ko") or "").strip()

        existing_key = by_resource_id.get(cid) or by_zh.get(zh) or by_en_lower.get(en.lower())
        if existing_key:
            ref = resonators[existing_key]
            before = dict(ref)
            if ja and not ref.get("ja"):
                ref["ja"] = ja
            if ko and not ref.get("ko"):
                ref["ko"] = ko
            if not ref.get("resourceId"):
                ref["resourceId"] = cid
            if ref != before:
                enriched += 1
        else:
            slug = slugify_resonator_key(en)
            if not slug or slug in resonators:
                slug = f"{slug or 'resonator'}_{cid}"
            entry: dict[str, Any] = {
                "zh": zh,
                "en": en,
                "resourceId": cid,
            }
            if ja:
                entry["ja"] = ja
            if ko:
                entry["ko"] = ko
            resonators[slug] = entry
            by_resource_id[cid] = slug
            by_zh[zh] = slug
            by_en_lower[en.lower()] = slug
            added_new += 1

    print(
        f"[wuwa] Nanoka live v{live_ver}: enriched {enriched} existing resonators, added {added_new} new 5-star resonators.",
        file=sys.stderr,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync & validate WuWa convene-metadata.json")
    parser.add_argument(
        "--file",
        type=Path,
        default=DEFAULT_METADATA_PATH,
        help="Path to convene-metadata.json",
    )
    parser.add_argument(
        "--validate-only",
        action="store_true",
        help="Validate metadata JSON without contacting remote APIs",
    )
    args = parser.parse_args()

    raw_text = args.file.read_text(encoding="utf-8")
    doc = json.loads(raw_text)
    prev_version = doc.get("dataVersion")
    prev_comparable = json.loads(raw_text)
    prev_comparable.pop("dataVersion", None)

    if not args.validate_only:
        sync_from_nanoka(doc)

    validate_metadata(doc)

    next_comparable = {k: v for k, v in doc.items() if k != "dataVersion"}
    if next_comparable == prev_comparable:
        doc["dataVersion"] = prev_version
        status = "unchanged"
    else:
        today = dt.datetime.now(dt.timezone.utc).strftime("%Y.%m.%d")
        doc["dataVersion"] = next_data_version(today, str(prev_version or ""))
        status = f"updated to {doc['dataVersion']}"

    formatted = json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
    if formatted != raw_text:
        args.file.write_text(formatted, encoding="utf-8")
    print(
        f"Done! {args.file.name} ({len(doc['resonators'])} resonators, {len(doc['phases'])} phases, {status}).",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
