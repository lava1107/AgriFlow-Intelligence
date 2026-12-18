"""Database engine, session management, PostgreSQL support, and dev SQLite fallback."""

import logging
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

Base = declarative_base()


def normalize_database_url(raw_url: str) -> str:
    """Normalize Render/cloud PostgreSQL URLs to SQLAlchemy psycopg2 dialect."""
    url = (raw_url or "").strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


def _create_db_engine():
    db_url = normalize_database_url(settings.database_url)
    if db_url.startswith("postgresql"):
        try:
            pg_engine = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=10,
                pool_recycle=300,
            )
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return pg_engine, "postgresql"
        except Exception as exc:
            if settings.is_production:
                logger.error("Failed to connect to PostgreSQL in production: %s", exc)
                raise RuntimeError(f"PostgreSQL connection failed in production: {exc}") from exc
            logger.warning(
                "PostgreSQL unavailable (%s). Falling back to SQLite development DB.",
                exc,
            )
            db_url = "sqlite:///./agriflow_dev.db"

    if settings.is_production:
        raise RuntimeError("Production requires a valid PostgreSQL DATABASE_URL.")

    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    sqlite_engine = create_engine(db_url, connect_args=connect_args, pool_pre_ping=True)

    if db_url.startswith("sqlite"):
        @event.listens_for(sqlite_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return sqlite_engine, "sqlite"


engine, ACTIVE_DB_BACKEND = _create_db_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
