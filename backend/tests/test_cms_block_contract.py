"""Persisted CMS blocks must match the shapes consumed by public renderers."""

from copy import deepcopy

import pytest
from fastapi import HTTPException

from lib.publishing import BLOCK_TYPES, public_page_projection, sanitize_block
from lib.quality import publish_blockers, run_scan


@pytest.mark.parametrize("block", [
    {"type": "download_list", "props": {"files": [None]}},
    {"type": "download_list", "props": {"files": "[]"}},
    {"type": "about", "props": {"tiles": [{"name": {"invalid": "object"}}]}},
    {"type": "about", "props": {"tiles": [{"name_id": {"invalid": "object"}}]}},
    {"type": "about", "props": {"tiles": [{"title": "Hardware", "items": [{"invalid": "object"}]}]}},
    {"type": "about", "props": {"tiles": [{"title": "Hardware", "items_id": [None]}]}},
    {"type": "about", "props": {"tiles": [{"items": "Core router"}]}},
    {"type": "about", "props": {"tiles_id": [{"items_id": [{"invalid": "object"}]}]}},
    {"type": "image", "props": {"decorative": "true"}},
    {"type": "gallery", "props": {"images": [{"url": "/router.webp", "decorative": 1}]}},
    {"type": "news_feed", "props": {"count": "twenty", "show_filters": "true"}},
    {"type": "collection_list", "props": {"count": True}},
])
def test_renderer_shape_violations_cannot_be_saved(block):
    with pytest.raises(HTTPException) as rejected:
        sanitize_block(block)
    assert rejected.value.status_code == 422


@pytest.mark.parametrize("kind", [None, 5, [], {}, ["image"]])
def test_invalid_legacy_type_values_report_validation_errors_instead_of_crashing(kind):
    with pytest.raises(HTTPException) as rejected:
        sanitize_block({"type": kind, "props": {}})
    assert rejected.value.status_code == 422


@pytest.mark.parametrize("blocks", [None, 4, {}, "serialized blocks"])
def test_invalid_legacy_page_block_container_is_not_a_public_error(blocks):
    assert public_page_projection({"blocks": blocks})["blocks"] == []


@pytest.mark.parametrize("kind,key", [
    ("about", "tiles"), ("feature_tiles", "tiles"), ("numbered_cards", "cards"),
    ("carousel", "slides"), ("quick_links", "cards"), ("timeline", "steps"),
    ("accordion", "items"), ("gallery", "images"), ("download_list", "files"),
])
@pytest.mark.parametrize("entry", [None, "serialized entry", ["nested list"], 7])
def test_every_renderer_record_list_rejects_non_records(kind, key, entry):
    with pytest.raises(HTTPException) as rejected:
        sanitize_block({"type": kind, "props": {key: [entry]}})
    assert rejected.value.status_code == 422


@pytest.mark.parametrize("key", ["url_id", "href_id", "link_id", "src_id", "image_id",
                                  "poster_id", "thumbnail_id", "website_id", "button_url_id"])
@pytest.mark.parametrize("value", ["javascript:alert(1)", "//example.invalid", "/%5cevil.invalid"])
def test_localized_url_fields_receive_the_same_url_boundary(key, value):
    with pytest.raises(HTTPException) as rejected:
        sanitize_block({"type": "image", "props": {key: value}})
    assert rejected.value.status_code == 422


@pytest.mark.parametrize("kind", sorted(BLOCK_TYPES))
def test_all_supported_types_can_still_start_as_an_empty_draft(kind):
    block = sanitize_block({"type": kind, "props": {}})
    assert block["type"] == kind and block["hidden"] is False


def test_valid_bilingual_hardware_download_and_image_fields_round_trip_without_mutation():
    blocks = [
        {"id": "about", "type": "about", "props": {"tiles": [{"name": "Hardware", "name_id": "Fasilitas",
            "items": ["Core router", "Optical testbed"], "items_id": ["Router inti", "Testbed optik"]}]}},
        {"id": "files", "type": "download_list", "props": {"files": [{"url": "/guide.pdf", "url_id": "/panduan.pdf",
            "label": "Guide", "label_id": "Panduan"}]}},
        {"id": "image", "type": "image", "props": {"url": "/router.webp", "alt": "Core router", "alt_id": "Router inti",
            "caption_id": "Perangkat jaringan"}},
    ]
    before = deepcopy(blocks)
    output = public_page_projection({"blocks": blocks})["blocks"]
    assert [block["props"] for block in output] == [block["props"] for block in blocks]
    assert blocks == before


def test_public_projection_drops_invalid_legacy_blocks_without_losing_valid_siblings():
    page = {"blocks": [
        {"id": "bad-files", "type": "download_list", "props": {"files": [None]}},
        {"id": "bad-name", "type": "about", "props": {"tiles": [{"name": {"invalid": "object"}}]}},
        {"id": "bad-items", "type": "about", "props": {"tiles": [{"items": [{"invalid": "object"}]}]}},
        {"id": "valid", "type": "rich_text", "props": {"html": "<p>Laboratory overview</p>"}},
    ]}
    assert [block["id"] for block in public_page_projection(page)["blocks"]] == ["valid"]


@pytest.mark.parametrize("block", [
    {"type": "image", "props": {"url": "/router.webp"}},
    {"type": "hero", "props": {"image_url": "/router.webp"}},
    {"type": "gallery", "props": {"images": [{"url": "/router.webp"}]}},
    {"type": "image", "props": {"url": "/router.webp", "alt": "   ", "alt_id": ""}},
])
def test_image_alt_gate_cannot_be_bypassed_by_omitting_alt(block):
    issues = publish_blockers(run_scan("pages", {"blocks": [sanitize_block(block)]}))
    assert any(issue["code"] == "missing_alt" for issue in issues)


@pytest.mark.parametrize("block", [
    {"type": "image", "props": {"url": "/router.webp", "alt": "Core router"}},
    {"type": "image", "props": {"url": "/router.webp", "alt_id": "Router inti"}},
    {"type": "hero", "props": {"image_url": "/router.webp", "image_alt": "Core router"}},
    {"type": "hero", "props": {"image_url": "/router.webp", "image_alt_id": "Router inti"}},
    {"type": "gallery", "props": {"images": [{"url": "/router.webp", "alt_id": "Router inti"}]}},
    {"type": "image", "props": {"url": "/texture.webp", "decorative": True}},
    {"type": "hero", "props": {"image_url": "/texture.webp", "decorative": True}},
    {"type": "gallery", "props": {"images": [{"url": "/texture.webp", "decorative": True}]}},
    {"type": "download_list", "props": {"files": [{"url": "/guide.pdf", "label": "Course guide"}]}},
    {"type": "video", "props": {"url": "https://www.youtube.com/embed/fixture"}},
])
def test_alt_gate_accepts_meaningful_or_explicitly_decorative_images_and_non_image_links(block):
    assert not publish_blockers(run_scan("pages", {"blocks": [sanitize_block(block)]}))


def test_alt_scan_handles_legacy_invalid_alt_types_without_raising():
    issues = run_scan("pages", {"blocks": [{"type": "image", "props": {"url": "/router.webp", "alt": {"invalid": True}}}]})
    assert any(issue["code"] == "missing_alt" for issue in issues)
