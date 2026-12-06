"""Exercise real multipart parsing without production storage or databases."""
import io

import httpx
import pytest
from fastapi import FastAPI, Request, UploadFile, HTTPException
from starlette import formparsers

from lib.admin_upload_limits import AdminUploadBodyLimitMiddleware, MAX_ADMIN_UPLOAD_BODY


@pytest.mark.asyncio
@pytest.mark.parametrize("length", [None, "1", "4096"])
@pytest.mark.parametrize("path", ["/api/admin/media", "/api/admin/media/upload", "/api/admin/lab-photos/hero"])
async def test_rejects_oversize_before_handler_and_closes_partial_files(monkeypatch, length, path):
    opened = []
    factory = formparsers.SpooledTemporaryFile

    def track(*args, **kwargs):
        stream = factory(*args, **kwargs)
        opened.append(stream)
        return stream

    monkeypatch.setattr(formparsers, "SpooledTemporaryFile", track)
    app = FastAPI()
    handled = []

    @app.post(path)
    async def upload(request: Request):
        async with request.form() as form:
            handled.append(form)
        return {"ok": True}

    delivered = []

    async def body():
        chunks = [b'--bound\r\nContent-Disposition: form-data; name="file"; filename="large.txt"\r\n\r\n',
                  b"x" * 128, b"x" * 128, b"x" * 128, b"\r\n--bound--\r\n"]
        for chunk in chunks:
            delivered.append(len(chunk))
            yield chunk

    headers = {"content-type": "multipart/form-data; boundary=bound"}
    if length is not None:
        headers["content-length"] = length
    transport = httpx.ASGITransport(app=AdminUploadBodyLimitMiddleware(app, max_body_size=256))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(path, content=body(), headers=headers)
    assert response.status_code == 413
    assert not handled
    assert all(stream.closed for stream in opened)
    if length == "4096":
        assert not delivered and not opened
    else:
        assert opened
        assert len(delivered) == 3  # Stops at the first chunk exceeding the raw limit.


@pytest.mark.asyncio
@pytest.mark.parametrize("path,method", [
    ("/api/admin/media", "POST"), ("/api/admin/media/upload/", "POST"),
    ("/api/admin/lab-photos/hero", "POST"), ("/api/registrations/event", "POST"),
    ("/api/admin/media", "GET"), ("/api/admin/lab-photos/hero/history", "POST"),
])
@pytest.mark.parametrize("size", [256, 257])
async def test_raw_boundary_and_unrelated_route_scope(path, method, size):
    app = FastAPI()

    @app.api_route(path, methods=[method])
    async def echo(request: Request):
        return {"bytes": len(await request.body())}

    transport = httpx.ASGITransport(app=AdminUploadBodyLimitMiddleware(app, max_body_size=256))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.request(method, path, content=b"x" * size)
    limited = method == "POST" and ("/media" in path or path.endswith("/hero"))
    assert response.status_code == (413 if limited and size > 256 else 200)
    if response.status_code == 200:
        assert response.json() == {"bytes": size}


@pytest.mark.asyncio
async def test_real_server_limit_preserves_security_headers(async_client):
    response = await async_client.post("/admin/media/upload", content=b"", headers={
        "content-length": str(MAX_ADMIN_UPLOAD_BODY + 1),
        "content-type": "multipart/form-data; boundary=bound",
    })
    assert response.status_code == 413
    assert response.headers["cache-control"] == "private, no-store, max-age=0"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-robots-tag"] == "noindex, nofollow"


@pytest.mark.asyncio
@pytest.mark.parametrize("reported_size", [None, 0, 16])
async def test_lab_photo_bounds_read_without_writes(monkeypatch, mock_db, temp_media_dir, reported_size):
    from routers import labphotos

    limit = 32
    monkeypatch.setattr(labphotos, "MAX_BYTES", limit)
    stream = io.BytesIO(b"x" * 3200)
    upload = UploadFile(file=stream, filename="oversized.png", size=reported_size)
    before = await mock_db.media.count_documents({})
    page_before = await mock_db.pages.find_one({"slug": "home"})
    try:
        with pytest.raises(HTTPException) as rejected:
            await labphotos.replace_lab_photo("hero", None, upload, "Laboratory photo", None)
        assert rejected.value.status_code == 413
        assert stream.tell() == limit + 1
        assert await mock_db.media.count_documents({}) == before
        assert await mock_db.pages.find_one({"slug": "home"}) == page_before
        assert not list(temp_media_dir.rglob("*"))
    finally:
        await upload.close()
