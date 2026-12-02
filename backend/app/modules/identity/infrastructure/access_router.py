"""HTTP adapter for signing in and out with an access code (ADR-0071).

The one public door of Identity: whoever calls it has no session yet, which is the point.
It answers the same refusal for every reason a code opens nothing, and it never logs what
was sent — the code travels in the body of a POST, so it reaches neither a URL nor an access
log.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import AwareDatetime, BaseModel, Field, SecretStr

from app.modules.identity.application.access_codes import (
    CloseAccessSession,
    InvalidAccessCode,
    OpenAccessSession,
)
from app.modules.identity.domain.access_code import is_session_token
from app.modules.identity.infrastructure.access_code_repository import (
    SqlAlchemyAccessCodeRepository,
    SqlAlchemyAccessSessionRepository,
)
from app.modules.identity.infrastructure.repository import SqlAlchemyAssessorRepository
from app.platform.uow import UnitOfWork, get_uow

access_router = APIRouter(prefix="/auth/access-code", tags=["access-code"])

Uow = Annotated[UnitOfWork, Depends(get_uow)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


class OpenSessionRequest(BaseModel):
    # A secret: kept out of reprs, tracebacks and validation errors.
    code: SecretStr = Field(description="The access code, as it was handed out.")


class OpenSessionResponse(BaseModel):
    token: str
    expires_at: AwareDatetime


@access_router.post("/sessions", response_model=OpenSessionResponse)
def open_session(request: OpenSessionRequest, uow: Uow) -> OpenSessionResponse:
    use_case = OpenAccessSession(
        assessors=SqlAlchemyAssessorRepository(uow.session),
        codes=SqlAlchemyAccessCodeRepository(uow.session),
        sessions=SqlAlchemyAccessSessionRepository(uow.session),
        uow=uow,
    )
    try:
        opened = use_case(request.code.get_secret_value())
    except InvalidAccessCode as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="that access code does not open anything - check it, or ask whoever "
            "gave it to you for a new one",
        ) from exc
    return OpenSessionResponse(token=opened.token, expires_at=opened.expires_at)


@access_router.delete("/sessions", status_code=status.HTTP_204_NO_CONTENT)
def close_session(credentials: Bearer, uow: Uow) -> Response:
    """Sign out. Answers 204 whether or not the session still existed: the caller's intent —
    that this token no longer opens anything — holds either way."""
    if credentials is not None and is_session_token(credentials.credentials):
        CloseAccessSession(SqlAlchemyAccessSessionRepository(uow.session), uow)(
            credentials.credentials
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
