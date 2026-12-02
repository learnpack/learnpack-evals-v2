"""SQLAlchemy adapters for the access-code ports (ADR-0071).

Hand-mapped with Core statements, like the assessor and invitation repositories next door, so
the domain keeps zero SQLAlchemy imports — ARCHITECTURE.md §1. Only hashes ever reach these
tables: the plain code and the plain token never leave the use case that made them.
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


class SqlAlchemyAccessCodeRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def find_assessor(self, code_hash: str) -> UUID | None:
        return self._session.execute(
            text("SELECT assessor_id FROM access_codes WHERE code_hash = :h"), {"h": code_hash}
        ).scalar_one_or_none()

    def put(self, assessor_id: UUID, code_hash: str, issued_by: UUID) -> bool:
        replaced = (
            self._session.execute(
                text("SELECT 1 FROM access_codes WHERE assessor_id = :a"), {"a": assessor_id}
            ).first()
            is not None
        )
        self._session.execute(
            text(
                """
                INSERT INTO access_codes (assessor_id, code_hash, issued_by, issued_at)
                VALUES (:a, :h, :by, now())
                ON CONFLICT (assessor_id) DO UPDATE
                   SET code_hash = EXCLUDED.code_hash,
                       issued_by = EXCLUDED.issued_by,
                       issued_at = EXCLUDED.issued_at
                """
            ),
            {"a": assessor_id, "h": code_hash, "by": issued_by},
        )
        return replaced


class SqlAlchemyAccessSessionRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, token_hash: str, assessor_id: UUID, expires_at: datetime) -> None:
        # Housekeeping on the only write path: an expired session is never found again, so
        # keeping it would only grow a table of tokens nobody can use.
        self._session.execute(text("DELETE FROM access_sessions WHERE expires_at <= now()"))
        self._session.execute(
            text(
                "INSERT INTO access_sessions (token_hash, assessor_id, expires_at) "
                "VALUES (:t, :a, :e)"
            ),
            {"t": token_hash, "a": assessor_id, "e": expires_at},
        )

    def find_live(self, token_hash: str, now: datetime) -> UUID | None:
        return self._session.execute(
            text(
                "SELECT assessor_id FROM access_sessions WHERE token_hash = :t AND expires_at > :n"
            ),
            {"t": token_hash, "n": now},
        ).scalar_one_or_none()

    def delete(self, token_hash: str) -> None:
        self._session.execute(
            text("DELETE FROM access_sessions WHERE token_hash = :t"), {"t": token_hash}
        )

    def delete_for(self, assessor_id: UUID) -> None:
        self._session.execute(
            text("DELETE FROM access_sessions WHERE assessor_id = :a"), {"a": assessor_id}
        )
