"""Compare public publication metadata with primary Crossref DOI records, read-only."""

import argparse
import html
import json
import re
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import quote

import requests


def normal_title(value: str) -> str:
    return " ".join(re.findall(r"\w+", html.unescape(value).casefold()))


def check_record(record: dict) -> dict:
    doi = str(record.get("doi") or "").strip().lower()
    doi = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", doi)
    result = {"id": record.get("id"), "doi": doi, "status": "not-verified"}
    if not re.fullmatch(r"10\.\d{4,9}/\S+", doi):
        result["reason"] = "missing-or-invalid-doi"
        return result
    source = "https://api.crossref.org/works/" + quote(doi, safe="")
    result["source"] = source
    try:
        response = requests.get(source, timeout=15, headers={"User-Agent": "TNL-Metadata-Audit/2026-12-02"})
        result["http_status"] = response.status_code
        if response.status_code != 200:
            result["reason"] = "primary-source-unavailable"
            return result
        item = response.json()["message"]
        title = (item.get("title") or [""])[0]
        ratio = SequenceMatcher(None, normal_title(str(record.get("title") or "")), normal_title(title)).ratio()
        years = {parts[0][0] for field in ("issued", "published", "published-print", "published-online")
                 if (parts := (item.get(field) or {}).get("date-parts")) and parts[0]}
        result.update({"title_similarity": round(ratio, 3), "year_matches_source": record.get("year") in years,
                       "doi_matches_source": doi == str(item.get("DOI", "")).lower()})
        result["status"] = "metadata-match" if ratio >= .9 and result["year_matches_source"] and result["doi_matches_source"] else "review-mismatch"
    except (requests.RequestException, ValueError, KeyError, TypeError):
        result["reason"] = "primary-source-request-failed"
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    response = requests.get("https://labtnl.site/api/public/publications", timeout=20)
    response.raise_for_status()
    records = response.json()
    if not isinstance(records, list) or len(records) > 500:
        raise ValueError("Unexpected public publication payload; review before extending the audit")
    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(check_record, records))
    args.output.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
