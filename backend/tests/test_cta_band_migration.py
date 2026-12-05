"""Tests for CTA band schema validation and idempotent page migration script."""

from fastapi import HTTPException
import pytest

from lib.publishing import sanitize_block
from models.content import PageDoc
from scripts.migrate_cta_band import PUBLIC_CTA_SLUGS, _parse_args, migrate_cta_band_pages
from seed import DEFAULT_CTA_BAND_PROPS


def test_cta_band_validation_accepts_bilingual_split_fields_and_rejects_bad_urls():
    valid = sanitize_block({
        "type": "cta_band",
        "props": {
            **DEFAULT_CTA_BAND_PROPS,
            "title_before": "Work with",
            "title_accent": "TNL",
            "title_after": "today",
            "secondary_label": "Explore",
            "secondary_label_id": "Jelajahi",
            "secondary_url": "/activity",
        },
    })
    assert valid["type"] == "cta_band"
    assert valid["props"]["secondary_url"] == "/activity"

    with pytest.raises(HTTPException) as bad_url:
        sanitize_block({
            "type": "cta_band",
            "props": {"button_url": "javascript:alert(1)"},
        })
    assert bad_url.value.status_code == 422

    with pytest.raises(HTTPException) as bad_type:
        sanitize_block({
            "type": "cta_band",
            "props": {"eyebrow": 12345},
        })
    assert bad_type.value.status_code == 422


def test_migration_apply_requires_explicit_process_authorization(monkeypatch):
    monkeypatch.delenv("ALLOW_CTA_MIGRATION", raising=False)
    with pytest.raises(SystemExit) as blocked:
        _parse_args(["--apply"])
    assert blocked.value.code == 2

    monkeypatch.setenv("ALLOW_CTA_MIGRATION", "1")
    assert _parse_args(["--apply"]).apply is True


async def test_migrate_cta_band_pages_is_idempotent(mock_db, monkeypatch):
    invalidations = []

    async def record_invalidation(*namespaces):
        invalidations.append(namespaces)

    monkeypatch.setattr("scripts.migrate_cta_band.invalidate_public_cache", record_invalidation)
    await mock_db.pages.delete_many({})
    await mock_db.pages.insert_one(
        PageDoc(
            slug="home",
            title="Home",
            blocks=[{"id": "home-cta", "type": "cta_band", "props": {"title": "Existing"}}],
            status="published",
        ).model_dump()
    )
    for slug in ("member", "activity", "contact"):
        await mock_db.pages.insert_one(
            PageDoc(
                slug=slug,
                title=slug.title(),
                blocks=[{"id": f"{slug}-1", "type": "inner_hero", "props": {"title": slug.title()}}],
                status="published",
            ).model_dump()
        )

    dry = await migrate_cta_band_pages(mock_db, apply=False)
    assert dry["skipped"] == ["home"]
    assert set(dry["updated"]) == {"member", "activity", "contact"}
    # Dry-run leaves database untouched
    member_doc = await mock_db.pages.find_one({"slug": "member"})
    assert len(member_doc["blocks"]) == 1

    applied = await migrate_cta_band_pages(mock_db, apply=True)
    assert applied["skipped"] == ["home"]
    assert set(applied["updated"]) == {"member", "activity", "contact"}

    for slug in ("member", "activity", "contact"):
        doc = await mock_db.pages.find_one({"slug": slug})
        ctas = [b for b in doc["blocks"] if b["type"] == "cta_band"]
        assert len(ctas) == 1
        assert ctas[0]["props"]["eyebrow"] == DEFAULT_CTA_BAND_PROPS["eyebrow"]
        assert doc["_cms_version"] == 1
        assert len(doc["revisions"]) == 1
        assert doc["revisions"][0]["saved_by"] == "migration:cta_band"

    # Second run is a clean no-op
    second = await migrate_cta_band_pages(mock_db, apply=True)
    assert second["updated"] == []
    assert set(second["skipped"]) == {"home", "member", "activity", "contact"}
    assert set(second["missing"]) == set(PUBLIC_CTA_SLUGS) - {"home", "member", "activity", "contact"}
    assert invalidations == [("pages",)] * 3
