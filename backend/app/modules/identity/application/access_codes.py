"""Use cases over access codes — the credential we issue (ADR-0071).

An access-code account is a human `Assessor` like any other: it is assigned courses, it opens
them, its judgments carry its id. What differs is how it comes to exist and how it gets in.
It is created **with** its credential, by an admin, and nobody ever tells us who holds it —
the admin hands the codes to whoever distributes them, and only that person knows which code
went to whom.

So the acts here are few and narrow: issue codes (creating the accounts), issue a new code
for one account, and the three moments of a session — open it with a code, resolve it on
every request, close it.
"""

import logging
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from app.modules.identity.application.dtos import AssessorDTO
from app.modules.identity.application.errors import AssessorNotFound
from app.modules.identity.application.ports import (
    AccessCodeRepositoryPort,
    AccessSessionRepositoryPort,
    AssessorRepositoryPort,
)
from app.modules.identity.application.queries import to_dto
from app.modules.identity.domain import events
from app.modules.identity.domain.access_code import (
    SESSION_LIFETIME,
    new_access_code,
    new_session_token,
    normalize_access_code,
    secret_hash,
)
from app.modules.identity.domain.assessor import ACCESS_CODE_PROVIDER, Assessor, Role
from app.shared.application.ports import EventPublisherPort, UnitOfWorkPort
from app.shared.domain.ids import new_id

logger = logging.getLogger(__name__)

# What a batch may be called: it becomes every account's name (`PANEL-A-01`). Letters, digits
# and dashes keep it a label — no spaces, no accents — though no rule can tell a label from a
# name written as one; the console says what it is for.
_PREFIX = re.compile(r"^[A-Z0-9]+(?:-[A-Z0-9]+)*$")
MAX_PREFIX_LENGTH = 24
MAX_BATCH = 50


class InvalidAccessCodeBatch(Exception):
    """The prefix or the count cannot make a batch of accounts."""


class NotAnAccessCodeAccount(Exception):
    """That account signs in through an identity provider; it has no code to replace."""


class InvalidAccessCode(Exception):
    """Nothing to sign in to with this code.

    One refusal for every reason — not a code, unknown, or an account that left — so the
    answer never tells somebody trying codes which of their guesses came close.
    """


@dataclass(frozen=True)
class IssuedAccessCode:
    """An account and its code in plain text, which exists only in this answer."""

    assessor: AssessorDTO
    code: str


@dataclass(frozen=True)
class IssueAccessCodesCommand:
    prefix: str
    count: int
    issued_by: UUID


def _batch_prefix(raw: str) -> str:
    prefix = (raw or "").strip().upper()
    if not prefix or len(prefix) > MAX_PREFIX_LENGTH or not _PREFIX.match(prefix):
        raise InvalidAccessCodeBatch(
            "the prefix is letters and digits, in groups joined by a dash, "
            f"at most {MAX_PREFIX_LENGTH} characters (for example PANEL-A)"
        )
    return prefix


def _last_number(assessors: list[Assessor], prefix: str) -> int:
    """The highest number already used under this prefix, so a second batch continues the
    first instead of repeating its names."""
    pattern = re.compile(rf"^{re.escape(prefix)}-(\d+)$")
    numbers = [
        int(match.group(1))
        for assessor in assessors
        if (match := pattern.match(assessor.display_name or ""))
    ]
    return max(numbers, default=0)


class IssueAccessCodes:
    """Create a batch of accounts, each with its code. The codes are answered once."""

    def __init__(
        self,
        assessors: AssessorRepositoryPort,
        codes: AccessCodeRepositoryPort,
        publisher: EventPublisherPort,
        uow: UnitOfWorkPort,
    ) -> None:
        self._assessors = assessors
        self._codes = codes
        self._publisher = publisher
        self._uow = uow

    def __call__(self, command: IssueAccessCodesCommand) -> list[IssuedAccessCode]:
        prefix = _batch_prefix(command.prefix)
        if not 1 <= command.count <= MAX_BATCH:
            raise InvalidAccessCodeBatch(f"a batch is between 1 and {MAX_BATCH} accounts")

        start = _last_number(self._assessors.list_all(), prefix) + 1
        issued: list[IssuedAccessCode] = []
        for number in range(start, start + command.count):
            assessor = Assessor(
                id=new_id(),
                auth_provider=ACCESS_CODE_PROVIDER,
                # Opaque on purpose: the subject identifies the credential, and there is
                # nothing about the holder it could say.
                auth_subject=str(new_id()),
                email=None,
                display_name=f"{prefix}-{number:02d}",
                role=Role.EVALUATOR,
            )
            self._assessors.add(assessor)
            code = new_access_code()
            self._codes.put(assessor.id, _code_hash(code), command.issued_by)
            self._publisher.publish(
                events.access_code_issued(assessor, command.issued_by, replaced=False)
            )
            issued.append(IssuedAccessCode(assessor=to_dto(assessor), code=code))

        self._uow.commit()
        return issued


@dataclass(frozen=True)
class ReissueAccessCodeCommand:
    assessor_id: UUID
    issued_by: UUID


class ReissueAccessCode:
    """A new code for one account. The old one stops working, and so does every session it
    opened: whoever held the lost code is out the moment the new one exists."""

    def __init__(
        self,
        assessors: AssessorRepositoryPort,
        codes: AccessCodeRepositoryPort,
        sessions: AccessSessionRepositoryPort,
        publisher: EventPublisherPort,
        uow: UnitOfWorkPort,
    ) -> None:
        self._assessors = assessors
        self._codes = codes
        self._sessions = sessions
        self._publisher = publisher
        self._uow = uow

    def __call__(self, command: ReissueAccessCodeCommand) -> IssuedAccessCode:
        assessor = self._assessors.get_by_id(command.assessor_id)
        if assessor is None:
            raise AssessorNotFound(str(command.assessor_id))
        if not assessor.holds_access_code:
            raise NotAnAccessCodeAccount(str(command.assessor_id))

        code = new_access_code()
        replaced = self._codes.put(assessor.id, _code_hash(code), command.issued_by)
        self._sessions.delete_for(assessor.id)
        self._publisher.publish(
            events.access_code_issued(assessor, command.issued_by, replaced=replaced)
        )
        self._uow.commit()
        return IssuedAccessCode(assessor=to_dto(assessor), code=code)


@dataclass(frozen=True)
class OpenedAccessSession:
    token: str
    expires_at: datetime


class OpenAccessSession:
    """Sign in with a code: exchange it for a session that lasts `SESSION_LIFETIME`.

    Opening a session is not an event, for the reason a Clerk login is not one: it is a fact
    about a session, and the roster did not change.
    """

    def __init__(
        self,
        assessors: AssessorRepositoryPort,
        codes: AccessCodeRepositoryPort,
        sessions: AccessSessionRepositoryPort,
        uow: UnitOfWorkPort,
    ) -> None:
        self._assessors = assessors
        self._codes = codes
        self._sessions = sessions
        self._uow = uow

    def __call__(self, code: str, now: datetime | None = None) -> OpenedAccessSession:
        normalized = normalize_access_code(code)
        assessor_id = self._codes.find_assessor(secret_hash(normalized)) if normalized else None
        assessor = self._assessors.get_by_id(assessor_id) if assessor_id else None
        if assessor is None or not assessor.is_active:
            # Logged so a burst of failures is visible to whoever reads the logs, and logged
            # without the code: a log line is the easiest place for a secret to leak from.
            logger.warning("an access code was refused")
            raise InvalidAccessCode()

        token = new_session_token()
        expires_at = (now or datetime.now(UTC)) + SESSION_LIFETIME
        self._sessions.add(secret_hash(token), assessor.id, expires_at)
        self._uow.commit()
        return OpenedAccessSession(token=token, expires_at=expires_at)


class ResolveAccessSession:
    """The account a live session belongs to, or None. Read-only: it never creates anything,
    so an unknown or expired token can only ever be refused."""

    def __init__(self, sessions: AccessSessionRepositoryPort) -> None:
        self._sessions = sessions

    def __call__(self, token: str, now: datetime | None = None) -> UUID | None:
        return self._sessions.find_live(secret_hash(token), now or datetime.now(UTC))


class CloseAccessSession:
    """Sign out. Idempotent: closing a session that is already gone changes nothing."""

    def __init__(self, sessions: AccessSessionRepositoryPort, uow: UnitOfWorkPort) -> None:
        self._sessions = sessions
        self._uow = uow

    def __call__(self, token: str) -> None:
        self._sessions.delete(secret_hash(token))
        self._uow.commit()


def _code_hash(code: str) -> str:
    normalized = normalize_access_code(code)
    # A code we just generated always normalizes; if it did not, storing a hash nobody can
    # ever match would hand out a code that opens nothing.
    assert normalized is not None, "a generated access code must normalize"
    return secret_hash(normalized)
