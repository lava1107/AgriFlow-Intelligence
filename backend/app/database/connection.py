"""Database engine, session management, and PostgreSQL-to-SQLite fallback."""

import logging
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

Base = declarative_base()


def _create_db_engine():
    db_url = settings.database_url
    if db_url.startswith("postgresql"):
        try:
            pg_engine = create_engine(db_url, pool_pre_ping=True)
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return pg_engine, "postgresql"
        except Exception as exc:
            logger.warning(
                "PostgreSQL unavailable (%s). Falling back to SQLite development DB.",
                exc,
            )
            db_url = "sqlite:///./agriflow_dev.db"

    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    sqlite_engine = create_engine(db_url, connect_args=connect_args, pool_pre_ping=True)

    if db_url.startswith("sqlite"):
        @event.listens_for(sqlite_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return sqlite_engine, "sqlite" if db_url.startswith("sqlite") else "postgresql"


engine, ACTIVE_DB_BACKEND = _create_db_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
