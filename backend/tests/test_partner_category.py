"""Tests for optional CMS-authored bilingual partner category labels."""

from models.content import Partner


def test_partner_model_normalizes_optional_category_labels():
    blank = Partner(name="Telkom Indonesia", category="   ", category_id="")
    assert blank.category is None
    assert blank.category_id is None

    labelled = Partner(
        name="Huawei",
        category=" Cloud Partner ",
        category_id=" Mitra Cloud ",
    )
    assert labelled.category == "Cloud Partner"
    assert labelled.category_id == "Mitra Cloud"


async def test_public_partners_preserves_optional_cms_categories(async_client, mock_db):
    await mock_db.partners.delete_many({})
    await mock_db.partners.insert_many([
        Partner(id="partner-bare", name="No Label Partner", order=0, published=True).model_dump(),
        Partner(
            id="partner-labeled",
            name="Labeled Partner",
            category="Network Alliance",
            category_id="Aliansi Jaringan",
            order=1,
            published=True,
        ).model_dump(),
    ])
    resp = await async_client.get("/public/partners")
    assert resp.status_code == 200
    rows = {row["id"]: row for row in resp.json()}
    assert rows["partner-bare"].get("category") is None
    assert rows["partner-labeled"]["category"] == "Network Alliance"
    assert rows["partner-labeled"]["category_id"] == "Aliansi Jaringan"
