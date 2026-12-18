"""FastAPI entry point for AgriFlow Intelligence."""

import logging
import os
from contextlib import asynccontextmanager
import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import get_settings
from app.database.connection import ACTIVE_DB_BACKEND
from app.database.init_db import init_database
from app.routers.auth import router as auth_router
from app.routers.buyers import buyers_router, matching_router
from app.routers.crops import crops_router, harvests_router
from app.routers.decisions import (
    dashboard_router,
    decisions_router,
    demo_router,
    disruptions_router,
)
from app.routers.farmers import router as farmers_router
from app.routers.inventory import inventory_router, quality_router
from app.routers.logistics import logistics_router, vehicles_router
from app.routers.storage import router as storage_router

logging.basicConfig(level=logging.INFO)
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_production_config()
    init_database()
    yield


app = FastAPI(
    title="AgriFlow Intelligence API",
    description="AI-Powered Adaptive Agricultural Supply Chain Management Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, exc: Exception):
    logging.getLogger(__name__).exception("Unhandled exception: %s", exc)
    detail = "Internal server error." if settings.is_production else f"Internal server error: {str(exc)}"
    return JSONResponse(
        status_code=500,
        content={"detail": detail},
    )


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "app": settings.app_name,
        "database_backend": ACTIVE_DB_BACKEND,
    }


app.include_router(auth_router)
app.include_router(dashboard_router)
app.include_router(farmers_router)
app.include_router(crops_router)
app.include_router(harvests_router)
app.include_router(inventory_router)
app.include_router(quality_router)
app.include_router(buyers_router)
app.include_router(matching_router)
app.include_router(storage_router)
app.include_router(vehicles_router)
app.include_router(logistics_router)
app.include_router(decisions_router)
app.include_router(disruptions_router)
app.include_router(demo_router)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port)
