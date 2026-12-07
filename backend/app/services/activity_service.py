"""Activity logging service."""

from sqlalchemy.orm import Session
from app.models.entities import ActivityLog


def log_activity(
    db: Session,
    actor: str,
    module: str,
    action: str,
    details: str,
    severity: str = "info",
) -> ActivityLog:
    entry = ActivityLog(
        actor=actor,
        module=module,
        action=action,
        details=details,
        severity=severity,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
