"""An access code is a credential we issue (ADR-0071).

Three promises, each with tests that would fail if it quietly stopped being true:

1. **Somebody gets in with a code and nothing else**, as an evaluator who can be assigned a
   course, and the account carries no address and no name but the batch label.
2. **Only the code opens it, and only while it should**: a wrong code, an unknown or expired
   session, a replaced code and an account that left are all refused — and a refusal never
   creates anybody.
3. **It never administers**, whatever the console, the API or the store is asked to do.
"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from conftest import open_campaign_over
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.modules.identity.domain.access_code import (
    ALPHABET,
    CODE_LENGTH,
    CODE_PREFIX,
    SESSION_LIFETIME,
    is_session_token,
    new_access_code,
    new_session_token,
    normalize_access_code,
    secret_hash,
)
from app.modules.identity.domain.assessor import (
    ACCESS_CODE_PROVIDER,
    AccessCodeAccountCannotAdminister,
    Assessor,
    Role,
)
from app.platform import security

COURSE_URL = "https://introduction-to-generative-ai.learn-pack.com/"

# --------------------------------------------------------------------------- the domain


def test_a_generated_code_is_grouped_and_normalizes_to_its_body():
    code = new_access_code()

    assert code.startswith(f"{CODE_PREFIX}-")
    body = normalize_access_code(code)
    assert body is not None
    assert len(body) == CODE_LENGTH
    assert set(body) <= set(ALPHABET)


def test_a_code_survives_being_retyped():
    """Lowercase, spaces instead of dashes, no prefix, and the letters people put for digits:
    all of it is still the same code."""
    code = new_access_code()
    body = normalize_access_code(code)
    assert body is not None

    retyped = body.lower().replace("0", "o").replace("1", "l")
    spaced = " ".join(retyped[i : i + 5] for i in range(0, len(retyped), 5))

    assert normalize_access_code(spaced) == body
    assert normalize_access_code(code.lower()) == body
    # Pasted out of a word processor or an email: an en dash and a non-breaking space.
    assert normalize_access_code(code.replace("-", "–", 2).replace("-", " ")) == body


@pytest.mark.parametrize(
    "typed",
    ["", "LPE-", "not a code", "LPE-ABCDE", "U" * CODE_LENGTH, "A" * (CODE_LENGTH + 1)],
)
def test_what_cannot_be_a_code_is_refused_before_the_store(typed):
    assert normalize_access_code(typed) is None


def test_a_session_token_is_recognisable_by_its_prefix_and_a_jwt_is_not():
    assert is_session_token(new_session_token())
    assert not is_session_token("eyJhbGciOiJSUzI1NiJ9.payload.signature")


def test_an_access_code_account_cannot_be_created_as_an_admin():
    with pytest.raises(AccessCodeAccountCannotAdminister):
        Assessor(
            id=uuid4(),
            auth_provider=ACCESS_CODE_PROVIDER,
            auth_subject="opaque",
            role=Role.ADMIN,
        )


def test_an_access_code_account_cannot_be_promoted():
    assessor = Assessor(id=uuid4(), auth_provider=ACCESS_CODE_PROVIDER, auth_subject="opaque")

    with pytest.raises(AccessCodeAccountCannotAdminister):
        assessor.assign_role(Role.ADMIN)
    assert assessor.role is Role.EVALUATOR


# ------------------------------------------------------------------- the routing seam


def _bearer(token: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


class _ExplodingVerifier:
    def verify(self, token: str) -> dict:
        raise AssertionError("an access-code session must never reach the Clerk verifier")


class _PermissiveVerifier:
    """A verifier whose JWT carries a `provider` claim, as a hostile template could."""

    def verify(self, token: str) -> dict:
        return {"sub": "user_123", "provider": ACCESS_CODE_PROVIDER}


def test_an_access_code_session_never_reaches_the_clerk_verifier(monkeypatch):
    monkeypatch.setattr(security, "access_session_claims", lambda token, uow: {"ours": token})

    claims = security.get_verified_claims(
        request=SimpleNamespace(headers={}),  # type: ignore[arg-type]
        credentials=_bearer("lpes_abc"),
        verifier=_ExplodingVerifier(),  # type: ignore[arg-type]
        uow=None,  # type: ignore[arg-type]
    )

    assert claims == {"ours": "lpes_abc"}


def test_a_jwt_never_reaches_the_access_code_path_and_cannot_choose_its_provider(monkeypatch):
    def _never(token, uow):  # noqa: ANN001, ANN202
        raise AssertionError("a JWT must never be resolved as an access-code session")

    monkeypatch.setattr(security, "access_session_claims", _never)
    monkeypatch.setattr(
        security,
        "get_settings",
        lambda: SimpleNamespace(is_local_auth=False, auth_mode="clerk"),
    )

    claims = security.get_verified_claims(
        request=SimpleNamespace(headers={}),  # type: ignore[arg-type]
        credentials=_bearer("eyJhbGciOiJSUzI1NiJ9.payload.signature"),
        verifier=_PermissiveVerifier(),  # type: ignore[arg-type]
        uow=None,  # type: ignore[arg-type]
    )

    assert claims[security.PROVIDER] == "clerk"


# ------------------------------------------------------------------------- the store


@pytest.fixture
def admin(as_user, cleanup, promote, unique):
    email = f"admin-{unique}@example.com"
    client = as_user(f"user_admin_{unique}", email, "Admin")
    cleanup["assessors"].append(client.get("/me").json()["assessor_id"])
    promote(email)
    return client


@pytest.fixture
def issue(admin, cleanup, unique):
    """Issue a batch and track its accounts. Returns the response body."""

    def _issue(count: int = 2, prefix: str | None = None):
        response = admin.post(
            "/admin/access-codes", json={"prefix": prefix or f"T{unique}", "count": count}
        )
        assert response.status_code == 201, response.text
        body = response.json()
        cleanup["assessors"].extend(entry["assessor_id"] for entry in body)
        return body

    return _issue


def sign_in(code: str):
    from app.main import app

    return TestClient(app).post("/auth/access-code/sessions", json={"code": code})


def as_session(token: str) -> TestClient:
    from app.main import app

    return TestClient(app, headers={"Authorization": f"Bearer {token}"})


def test_a_batch_is_named_after_its_prefix_and_answers_each_code_once(issue, unique):
    issued = issue(count=3, prefix=f"panel-{unique}")

    names = [entry["display_name"] for entry in issued]
    assert names == [
        f"PANEL-{unique}-01".upper(),
        f"PANEL-{unique}-02".upper(),
        f"PANEL-{unique}-03".upper(),
    ]
    assert all(entry["code"].startswith(f"{CODE_PREFIX}-") for entry in issued)
    assert len({entry["code"] for entry in issued}) == 3


def test_a_second_batch_under_the_same_prefix_continues_the_numbering(issue, unique):
    issue(count=2, prefix=f"P{unique}")
    second = issue(count=1, prefix=f"P{unique}")

    assert second[0]["display_name"] == f"P{unique}-03".upper()


@pytest.mark.parametrize("prefix", ["", "Ana Pérez", "x" * 40, "-A"])
def test_a_prefix_with_spaces_or_symbols_is_refused(admin, prefix):
    response = admin.post("/admin/access-codes", json={"prefix": prefix, "count": 1})
    assert response.status_code == 422


def test_a_code_opens_a_seven_day_session_for_an_evaluator_with_no_address(issue):
    entry = issue(count=1)[0]

    opened = sign_in(entry["code"])

    assert opened.status_code == 200, opened.text
    body = opened.json()
    assert is_session_token(body["token"])
    expires = datetime.fromisoformat(body["expires_at"])
    assert abs(expires - (datetime.now(UTC) + SESSION_LIFETIME)) < timedelta(minutes=1)

    me = as_session(body["token"]).get("/me")
    assert me.status_code == 200, me.text
    assert me.json() == {
        "assessor_id": entry["assessor_id"],
        "role": "evaluator",
        "email": None,
        "display_name": entry["display_name"],
    }


def test_a_retyped_code_still_opens_it(issue):
    code = issue(count=1)[0]["code"]
    sloppy = code.lower().replace("-", " ")

    assert sign_in(sloppy).status_code == 200


def test_a_wrong_code_is_refused_without_saying_why(issue):
    issue(count=1)

    refused = sign_in(new_access_code())

    assert refused.status_code == 401
    assert "access code" in refused.json()["detail"]


def test_an_unknown_session_is_refused_and_creates_nobody(session):
    before = session.execute(text("SELECT count(*) FROM assessors")).scalar_one()

    response = as_session(new_session_token()).get("/me")

    assert response.status_code == 401
    assert session.execute(text("SELECT count(*) FROM assessors")).scalar_one() == before


def test_an_expired_session_is_refused(issue, session):
    token = sign_in(issue(count=1)[0]["code"]).json()["token"]
    session.execute(
        text(
            "UPDATE access_sessions SET expires_at = now() - interval '1 minute' "
            "WHERE token_hash = :t"
        ),
        {"t": secret_hash(token)},
    )
    session.commit()

    assert as_session(token).get("/me").status_code == 401


def test_signing_out_ends_the_session(issue):
    token = sign_in(issue(count=1)[0]["code"]).json()["token"]
    client = as_session(token)

    assert client.delete("/auth/access-code/sessions").status_code == 204
    assert client.get("/me").status_code == 401
    # Saying it twice is still a sign-out, not an error.
    assert client.delete("/auth/access-code/sessions").status_code == 204


def test_a_new_code_retires_the_old_one_and_every_session_it_opened(admin, issue):
    entry = issue(count=1)[0]
    old_session = as_session(sign_in(entry["code"]).json()["token"])

    replaced = admin.post(f"/admin/assessors/{entry['assessor_id']}/access-code")

    assert replaced.status_code == 200, replaced.text
    new_code = replaced.json()["code"]
    assert new_code != entry["code"]
    assert old_session.get("/me").status_code == 401
    assert sign_in(entry["code"]).status_code == 401
    assert sign_in(new_code).status_code == 200


def test_leaving_closes_the_sessions_and_the_code_opens_nothing_until_they_return(admin, issue):
    entry = issue(count=1)[0]
    client = as_session(sign_in(entry["code"]).json()["token"])

    left = admin.post(f"/admin/assessors/{entry['assessor_id']}/active", json={"active": False})
    assert left.status_code == 200, left.text

    assert client.get("/me").status_code == 401
    assert sign_in(entry["code"]).status_code == 401

    admin.post(f"/admin/assessors/{entry['assessor_id']}/active", json={"active": True})
    assert sign_in(entry["code"]).status_code == 200


def test_the_roster_says_which_accounts_are_entered_with_a_code(admin, issue):
    entry = issue(count=1)[0]
    admin_id = admin.get("/me").json()["assessor_id"]

    roster = {a["assessor_id"]: a for a in admin.get("/admin/assessors").json()}

    assert roster[entry["assessor_id"]]["has_access_code"] is True
    assert roster[entry["assessor_id"]]["email"] is None
    assert roster[admin_id]["has_access_code"] is False


def test_an_access_code_account_is_never_made_an_admin(admin, issue):
    entry = issue(count=1)[0]

    refused = admin.patch(f"/admin/assessors/{entry['assessor_id']}", json={"role": "admin"})

    assert refused.status_code == 409
    assert "access code" in refused.json()["detail"]


def test_the_store_refuses_it_too(issue, session):
    """The last line, for whatever writes to the table without going through the aggregate —
    the break-glass CLI, a script, a hand-written UPDATE."""
    entry = issue(count=1)[0]

    with pytest.raises(Exception, match="ck_assessors_access_code_is_never_admin"):
        session.execute(
            text("UPDATE assessors SET role = 'admin' WHERE id = :id"),
            {"id": entry["assessor_id"]},
        )
    session.rollback()


def test_an_account_from_an_identity_provider_has_no_code_to_replace(admin):
    admin_id = admin.get("/me").json()["assessor_id"]

    refused = admin.post(f"/admin/assessors/{admin_id}/access-code")

    assert refused.status_code == 409


def test_issuing_codes_is_an_admin_act(as_user, cleanup, unique):
    client = as_user(f"user_ev_{unique}", f"ev-{unique}@example.com", "Ev")
    cleanup["assessors"].append(client.get("/me").json()["assessor_id"])

    response = client.post("/admin/access-codes", json={"prefix": "NOPE", "count": 1})

    assert response.status_code == 403


def test_an_access_code_session_cannot_administer(issue):
    client = as_session(sign_in(issue(count=1)[0]["code"]).json()["token"])

    assert client.get("/admin/assessors").status_code == 403


def test_the_outbox_records_who_issued_a_code_but_never_the_code(issue, session):
    entry = issue(count=1)[0]

    payloads = (
        session.execute(
            text(
                "SELECT payload::text FROM events "
                "WHERE event_type = 'AccessCodeIssued' AND aggregate_id = :id"
            ),
            {"id": entry["assessor_id"]},
        )
        .scalars()
        .all()
    )

    assert len(payloads) == 1
    body = normalize_access_code(entry["code"])
    assert body is not None
    assert body not in payloads[0] and entry["code"] not in payloads[0]


def test_an_access_code_account_can_be_assigned_a_course_and_sees_it(admin, issue, cleanup, unique):
    """ADR-0067 asks for somebody who exists, is a person and is active — all three true the
    moment the account is issued, before anybody ever signs in with it."""
    entry = issue(count=1)[0]
    content = admin.post(
        "/admin/contents",
        json={
            "package_format": "LearnpackV1",
            "external_id": f"course-{unique}",
            "consumable_url": COURSE_URL,
            "generator_version_id": None,
        },
    ).json()["content_id"]
    cleanup["contents"].append(content)
    campaign_id = open_campaign_over(admin, cleanup, [content])["campaign_id"]

    assigned = admin.post(
        f"/admin/campaigns/{campaign_id}/assignments",
        json={"content_id": content, "assessor_id": entry["assessor_id"]},
    )
    assert assigned.status_code == 201, assigned.text

    client = as_session(sign_in(entry["code"]).json()["token"])
    mine = client.get("/me/assignments")
    assert mine.status_code == 200, mine.text
    assert [a["assignment_id"] for a in mine.json()] == [assigned.json()["assignment_id"]]
