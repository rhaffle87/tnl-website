"""Keep seed identifiers aligned with independently retrieved primary-source evidence."""

import json
from pathlib import Path

from seed import PUBLICATIONS


def test_verified_seed_identifiers_match_recorded_registry_evidence():
    root = Path(__file__).resolve().parents[2]
    evidence = json.loads((root / "docs/audit/2026-12-03/publication-followup.json").read_text(encoding="utf-8"))
    publications = {row["title"]: row for row in PUBLICATIONS}
    for proposal in evidence["proposed_cms_corrections"]:
        seeded = publications[proposal["title"]]
        assert seeded["doi"].lower() == proposal["proposed_doi"].lower()
        assert seeded["url"].lower() == "https://doi.org/" + proposal["proposed_doi"].lower()
        creators = ", ".join(" ".join(filter(None, [a.get("given"), a.get("family")])) for a in proposal["authors"])
        assert seeded["authors"] == creators
    retained = {row["doi"].lower() for row in PUBLICATIONS if row.get("doi")}
    for confirmation in evidence["publisher_confirmations"]:
        assert confirmation["doi"].lower() in retained
