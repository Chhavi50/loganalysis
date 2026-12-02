"""Main FastAPI application entrypoint."""
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from app.config import settings
from app.database import init_db
from app.api.routes import router
from app.api.auth_routes import auth_router
from app.api.security_routes import security_router
from app.security import rate_limiter, verify_admin_access
from app.observability import (
    StatusCode,
    configure_logging,
    get_current_trace_ids,
    get_tracer,
    init_tracing,
    log_event,
    render_prometheus_metrics,
    telemetry,
)

configure_logging()
init_tracing()
logger = logging.getLogger("app.http")
tracer = get_tracer("app.http")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize database tables
    init_db()
    log_event(logger, logging.INFO, "Application startup complete", env=settings.app_env, version=settings.app_version)
    yield
    # Shutdown logic (if any)


is_prod = settings.app_env == "production"
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Multi-Agent Generative AI for Intelligent Log Monitoring, Anomaly Detection, Root Cause Analysis, and Fix Recommendation.",
    lifespan=lifespan,
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
)

    # CORS configuration (uses explicit configured origins)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Return structured JSON errors without leaking internal tracebacks in production."""
    detail = "Internal server error" if settings.app_env == "production" else f"Internal server error: {str(exc)}"
    return JSONResponse(status_code=500, content={"detail": detail})


@app.middleware("http")
async def observability_middleware(request: Request, call_next):
    """Enforce rate limiting, security headers, API latency tracking, OpenTelemetry spans, and structured logs."""
    start = time.perf_counter()
    method = request.method
    raw_path = request.url.path

    # Rate limit check (exempt health and Prometheus scrape endpoints)
    rate_remaining = None
    if raw_path not in ("/api/health", "/metrics"):
        forwarded_for = request.headers.get("x-forwarded-for", "")
        client_ip = (
            forwarded_for.split(",")[0].strip()
            if forwarded_for
            else (request.client.host if request.client else "unknown")
        )
        allowed, rate_remaining, retry_after = rate_limiter.allow_request(client_ip)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please retry later."},
                headers={"Retry-After": str(retry_after)},
            )

    with tracer.start_as_current_span(f"HTTP {method} {raw_path}") as span:
        span.set_attribute("http.method", method)
        span.set_attribute("http.url.path", raw_path)

        try:
            response = await call_next(request)
            status_code = response.status_code
        except Exception as exc:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            span.set_status(StatusCode.ERROR, str(exc))
            span.record_exception(exc)
            telemetry.record_http_request(method, raw_path, 500, duration_ms)
            log_event(
                logger,
                logging.ERROR,
                "Unhandled HTTP request exception",
                method=method,
                path=raw_path,
                status_code=500,
                duration_ms=duration_ms,
                error=str(exc),
            )
            raise

        route = request.scope.get("route")
        route_path = getattr(route, "path", raw_path)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        span.set_attribute("http.route", route_path)
        span.set_attribute("http.status_code", status_code)
        if status_code >= 500:
            span.set_status(StatusCode.ERROR, f"HTTP {status_code}")
        else:
            span.set_status(StatusCode.OK)

        # Skip Prometheus scrape endpoint from self-skewing API latency stats
        if route_path != "/metrics":
            telemetry.record_http_request(method, route_path, status_code, duration_ms)

        trace_id, _ = get_current_trace_ids()
        if trace_id:
            response.headers["X-Trace-Id"] = trace_id
        response.headers["X-Response-Time-Ms"] = str(duration_ms)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        if rate_remaining is not None:
            response.headers["X-RateLimit-Remaining"] = str(rate_remaining)

        log_event(
            logger,
            logging.INFO if status_code < 400 else logging.WARNING,
            "HTTP request completed",
            method=method,
            path=route_path,
            status_code=status_code,
            duration_ms=duration_ms,
        )
        return response


@app.get("/metrics", include_in_schema=False, dependencies=[Depends(verify_admin_access)])
def prometheus_metrics():
    """Expose Prometheus metrics in text exposition format."""
    payload, content_type = render_prometheus_metrics()
    return Response(content=payload, media_type=content_type)


# Mount API routers
app.include_router(auth_router)
app.include_router(security_router)
app.include_router(router)

FRONTEND_DIST_DIR = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if (FRONTEND_DIST_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="frontend-assets")


@app.get("/", include_in_schema=False)
def read_root():
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "docs_url": None if is_prod else "/docs",
        "health_check": "/api/health"
    }


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path == "api" or full_path == "metrics":
        raise HTTPException(status_code=404, detail="Not found")
    index_file = FRONTEND_DIST_DIR / "index.html"
    if not index_file.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    dist_root = FRONTEND_DIST_DIR.resolve()
    candidate = (dist_root / full_path).resolve()
    if candidate.is_file() and (candidate == dist_root or dist_root in candidate.parents):
        return FileResponse(candidate)
    return FileResponse(index_file)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=(settings.app_env != "production"))
