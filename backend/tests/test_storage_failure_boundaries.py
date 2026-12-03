"""Storage deletion and canonical-path regressions; no external storage/network."""

from types import SimpleNamespace
from unittest.mock import Mock

import boto3
import pytest

import lib.storage as storage
import routers.media as media


def test_s3_delete_failure_is_not_reported_as_success(monkeypatch):
    remove = Mock(side_effect=OSError("isolated storage failure"))
    monkeypatch.setattr(storage, "BACKEND", "s3")
    monkeypatch.setenv("S3_BUCKET", "audit-fixture")
    monkeypatch.setattr(boto3.session, "Session", lambda: SimpleNamespace(
        client=lambda *args, **kwargs: SimpleNamespace(delete_object=remove)))
    with pytest.raises(OSError, match="isolated storage failure"):
        storage.delete_object("media/example.jpg")


@pytest.mark.asyncio
async def test_media_symlink_cannot_serve_a_file_outside_root(async_client, tmp_path, monkeypatch):
    root = tmp_path / "media"
    root.mkdir()
    private = tmp_path / "outside"
    private.mkdir()
    (private / "file.txt").write_text("isolated non-secret sentinel", encoding="utf-8")
    try:
        (root / "link").symlink_to(private, target_is_directory=True)
    except OSError:
        pytest.skip("Host does not permit symlink creation; Linux CI exercises this case")
    monkeypatch.setattr(media, "MEDIA_DIR", str(root))
    monkeypatch.setattr(media, "local_path", lambda key: str(root / key))
    response = await async_client.get("/media-files/link/file.txt")
    assert response.status_code in (400, 403)
    assert "isolated non-secret sentinel" not in response.text
