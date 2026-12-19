import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from lib.cache import close_public_cache  # noqa: E402
from lib.admin_upload_limits import AdminUploadBodyLimitMiddleware  # noqa: E402
from lib.db import client, db, ensure_indexes  # noqa: E402
from lib.rate_limit import close_rate_limiter, get_rate_limiter  # noqa: E402
from lib.workflow_worker import run_workflow_worker  # noqa: E402
from redis.exceptions import RedisError  # noqa: E402
from routers import (  # noqa: E402
    apiv1, auth, content, figma, google_auth, labphotos, media, passkey_auth, performance, public, pubimport, registrar, seo, siteadmin,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Index creation is awaited so boot failures are visible, but each index is
    # individually guarded in ensure_indexes() so a stale spec never blocks boot.
    try:
        await ensure_indexes()
    except Exception:  # noqa: BLE001
        logging.getLogger(__name__).exception("Index initialisation failed; continuing startup")
    stop = asyncio.Event()
    worker = None
    if os.environ.get("WORKFLOW_WORKER_ENABLED", "1").lower() not in ("0", "false", "no"):
        worker = asyncio.create_task(run_workflow_worker(stop), name="tnl-workflows")
    try:
        yield
    finally:
        stop.set()
        try:
            if worker is not None:
                try:
                    await asyncio.wait_for(worker, timeout=20)
                except asyncio.TimeoutError:
                    worker.cancel()
                    await asyncio.gather(worker, return_exceptions=True)
                except asyncio.CancelledError:
                    if not worker.cancelled():
                        raise
                except Exception:
                    logging.getLogger(__name__).exception("Workflow worker stopped with an error")
        finally:
            try:
                await close_rate_limiter()
            finally:
                try:
                    await close_public_cache()
                finally:
                    client.close()


_openapi_enabled = (
    os.environ.get("ENABLE_OPENAPI_DOCS", "").lower() == "true"
    or os.environ.get("TESTING", "") == "1"
    or "pytest" in sys.modules
)

app = FastAPI(
    lifespan=lifespan,
    title="TNL Studio API",
    description="Public site + CMS API for the Telecommunication Network Laboratory, ITS Surabaya.",
    docs_url="/docs" if _openapi_enabled else None,
    redoc_url="/redoc" if _openapi_enabled else None,
    openapi_url="/openapi.json" if _openapi_enabled else None,
)
app.add_middleware(AdminUploadBodyLimitMiddleware)

api_router = APIRouter(prefix="/api")


@api_router.get("/openapi.json", include_in_schema=False)
async def openapi_schema():
    """Expose the generated schema through the same /api proxy when OpenAPI docs are enabled."""
    if not _openapi_enabled:
        raise HTTPException(status_code=404, detail="Not found.")
    return JSONResponse(app.openapi())


@api_router.get("/")
async def root():
    return {"service": "TNL Studio", "status": "ok"}


@api_router.get("/health")
async def health():
    try:
        await db.command("ping")
    except Exception:  # noqa: BLE001 — never leak driver/DSN details to an unauthenticated caller
        return JSONResponse(status_code=503, content={
            "status": "degraded", "database": "unavailable",
            "message": "The database is temporarily unavailable."})
    try:
        await get_rate_limiter().ping()
    except RedisError:
        return JSONResponse(status_code=503, content={
            "status": "degraded", "database": "connected", "rate_limiter": "unavailable",
            "message": "Request protection is temporarily unavailable."})
    return {"status": "ok", "database": "connected", "rate_limiter": "connected"}


# Public reads, contact inbox, registration engine, certificate verification.
api_router.include_router(public.router)
api_router.include_router(performance.router)
# Session auth (email+password) and staff user management.
api_router.include_router(auth.router)
# Direct Google OIDC (domain-allowlisted, invite-only; credentials required).
api_router.include_router(google_auth.router)
# Phishing-resistant WebAuthn / Passkey registration, sign-in and management.
api_router.include_router(passkey_auth.router)
# Admin content CRUD across every content type + admin-defined Collections.
api_router.include_router(content.router)
# Page builder, settings, theme tokens, audit log, dashboard.
api_router.include_router(siteadmin.router)
# Figma to CMS sync (tokens, frames, private plugin).
api_router.include_router(figma.router)
# Registrar pipeline, contact inbox management, UU PDP tools.
api_router.include_router(registrar.router)
# Media library + local file serving.
api_router.include_router(media.router)

api_router.include_router(labphotos.router)

api_router.include_router(pubimport.router)
# Scoped public API v1 + OpenAPI docs + bulk importer.
api_router.include_router(apiv1.router)
# sitemap.xml, robots.txt, JSON-LD.
api_router.include_router(seo.router)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    # SameSite=Lax is useful defense in depth, but sibling origins are still
    # same-site. Check browser origins before parsing bodies or invoking routes.
    unsafe = request.method not in {"GET", "HEAD", "OPTIONS"}
    session_request = bool(request.cookies.get("tnl_session")) or request.url.path.startswith("/api/auth/")
    if unsafe and session_request and not _trusted_browser_origin(request):
        response = JSONResponse(status_code=403, content={"detail": "Untrusted request origin."})
    else:
        response = await call_next(request)
    if request.url.path.startswith(("/api/admin/", "/api/auth/")) or request.url.path == "/api/contact":
        # This boundary must also hold on direct ASGI/container access, without
        # depending on the production edge's no-store policy.
        response.headers["Cache-Control"] = "private, no-store, max-age=0"
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    return response


# Include the router in the main app — must stay the last registration.
app.include_router(api_router)


def _cors_origins() -> list[str]:
    """Explicit allow-list only. Unset means same-origin only (no CORS headers): the site and
    the API share one origin behind the reverse proxy, and the Vite dev server proxies /api.
    A wildcard is never honoured because cookies are sent (allow_credentials=True)."""
    origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
    if "*" in origins:
        logging.getLogger(__name__).warning("CORS_ORIGINS contains '*'; ignoring it (credentials are enabled).")
        origins = [o for o in origins if o != "*"]
    return origins


def _origin(value: str) -> tuple[str, str, int] | None:
    try:
        parts = urlsplit(value)
        if (parts.scheme not in {"http", "https"} or not parts.hostname or parts.username
                or parts.password or parts.path not in {"", "/"} or parts.query or parts.fragment):
            return None
        return parts.scheme, parts.hostname.lower(), parts.port or (443 if parts.scheme == "https" else 80)
    except ValueError:
        return None


def _trusted_browser_origin(request: Request) -> bool:
    supplied = request.headers.get("origin")
    if supplied is None:
        # Non-browser API clients may omit Origin and Fetch Metadata. An explicit
        # browser cross-site signal must never silently fall through that path.
        return request.headers.get("sec-fetch-site", "").lower() != "cross-site"
    source = _origin(supplied)
    trusted = {_origin(str(request.base_url)), *(_origin(value) for value in _cors_origins())}
    return source is not None and source in trusted


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=_cors_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)
