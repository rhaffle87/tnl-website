"""Bound admin upload bodies before multipart parsing starts spooling files."""

from starlette.middleware.body_limit import RequestBodyLimitMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

# The file itself remains limited to 10 MiB by each handler. Leave 1 MiB for
# multipart boundaries and metadata without capping public registration bodies.
MAX_ADMIN_UPLOAD_BODY = 11 * 1024 * 1024


class AdminUploadBodyLimitMiddleware:
    def __init__(self, app: ASGIApp, max_body_size: int = MAX_ADMIN_UPLOAD_BODY) -> None:
        self.app = app
        self.limited = RequestBodyLimitMiddleware(app, max_body_size=max_body_size)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        path = scope.get("path", "").rstrip("/")
        photo_slot = path.removeprefix("/api/admin/lab-photos/")
        upload = path in {"/api/admin/media", "/api/admin/media/upload"} or (
            path.startswith("/api/admin/lab-photos/") and bool(photo_slot) and "/" not in photo_slot
        )
        app = self.limited if scope["type"] == "http" and scope["method"] == "POST" and upload else self.app
        await app(scope, receive, send)
