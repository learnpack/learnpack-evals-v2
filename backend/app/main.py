"""FastAPI assembly + DI wiring (outermost layer — ARCHITECTURE.md §1).

Nothing inner imports this module. Routers and policy subscriptions are registered here
as the modules land (blocks 2–4).
"""

from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.modules.content_profiling.infrastructure.router import router as content_profiling_router
from app.modules.datasets.infrastructure.router import admin_router as datasets_admin_router
from app.modules.evaluand_registry.infrastructure import local_sources
from app.modules.evaluand_registry.infrastructure.dev_router import (
    router as local_courses_dev_router,
)
from app.modules.evaluand_registry.infrastructure.router import (
    evaluand_router as evaluand_admin_router,
)
from app.modules.evaluand_registry.infrastructure.router import router as evaluand_registry_router
from app.modules.evaluation.infrastructure.router import admin_router as evaluation_admin_router
from app.modules.evaluation.infrastructure.router import router as evaluation_router
from app.modules.evaluation_design.infrastructure.router import (
    reference_router as design_reference_router,
)
from app.modules.evaluation_design.infrastructure.router import router as evaluation_design_router
from app.modules.evaluation_studies.infrastructure.router import (
    instruments_router as studies_matching_router,
)
from app.modules.evaluation_studies.infrastructure.router import router as evaluation_studies_router
from app.modules.golden_dataset.infrastructure.router import router as golden_dataset_router
from app.modules.identity.infrastructure.access_router import access_router
from app.modules.identity.infrastructure.router import admin_router as identity_admin_router
from app.modules.orchestration.infrastructure.router import (
    admin_router as orchestration_admin_router,
)
from app.modules.orchestration.infrastructure.router import (
    evaluator_router as orchestration_evaluator_router,
)
from app.modules.reporting.infrastructure.router import router as reporting_router
from app.platform import schema_version
from app.platform.auth_local import DEV_USER_HEADER
from app.platform.batch_router import router as batch_router
from app.platform.course_session_router import router as course_session_router
from app.platform.db import get_session
from app.platform.dev_router import router as dev_router
from app.platform.events import dispatcher
from app.platform.policies import register_all_policies
from app.platform.ratification_router import router as ratification_router
from app.platform.security import CurrentAssessor

settings = get_settings()

if settings.is_local_auth:
    # Loud on purpose: this process authenticates nobody (ADR-0008). Settings refuses to
    # combine this mode with ENVIRONMENT=production, so this can only be a dev box.
    # ASCII only: a Windows console (cp1252) raises UnicodeEncodeError on anything else,
    # which would turn a warning into a boot failure.
    print(f"WARNING: AUTH_MODE=local - no authentication, identity comes from {DEV_USER_HEADER}")

# Before anything can be served against it: a schema behind the code fails on the first
# statement that needs the missing column, which is halfway through whatever was running.
# On a dev box that refuses to boot; anywhere else it warns, because a deploy may start
# while the migration step is still going.
schema_version.verify(refuse=settings.is_local_auth)

app = FastAPI(
    title="LearnPack Evals API",
    description="Pedagogical quality evaluation of AI-generated educational content (MVP).",
    version="0.1.0",
)

# Netlify frontend -> Render API. The JWT rides in the Authorization header (ADR-0004).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    # `X-Dev-User` only carries an identity under AUTH_MODE=local; it is inert otherwise, so
    # allowing it unconditionally keeps one CORS config instead of two.
    allow_headers=["Authorization", "Content-Type", DEV_USER_HEADER],
)


# Two questions, two endpoints. `/livez` asks "does the process answer?" and is what the host
# probes, every few seconds. `/health` asks "does it reach the database?" and is opened by
# hand. A periodic probe must never touch the database: Neon suspends its compute only after
# minutes without activity (ADR-0003), so a probe that queries it keeps it awake — and billed
# — around the clock.
@app.get("/livez")
def livez() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health")
def health(session: Annotated[Session, Depends(get_session)]) -> dict[str, str]:
    session.execute(text("SELECT 1"))
    return {"status": "ok", "environment": settings.environment}


class MeResponse(BaseModel):
    assessor_id: UUID
    role: str
    email: str | None = None
    display_name: str | None = None


@app.get("/me", response_model=MeResponse, tags=["identity"])
def me(assessor: CurrentAssessor) -> MeResponse:
    """The current Assessor, created on first login (ADR-0004)."""
    return MeResponse(
        assessor_id=assessor.assessor_id,
        role=assessor.role,
        email=assessor.email,
        display_name=assessor.display_name,
    )


app.include_router(evaluand_registry_router)
app.include_router(evaluand_admin_router)
app.include_router(evaluation_design_router)
app.include_router(design_reference_router)
app.include_router(evaluation_studies_router)
app.include_router(studies_matching_router)
app.include_router(content_profiling_router)
app.include_router(identity_admin_router)
app.include_router(access_router)  # public: signing in with an access code (ADR-0071)
app.include_router(datasets_admin_router)
app.include_router(orchestration_admin_router)
app.include_router(orchestration_evaluator_router)
app.include_router(evaluation_router)
app.include_router(evaluation_admin_router)
app.include_router(ratification_router)  # spans Identity + Evaluation (ADR-0036 §3)
app.include_router(batch_router)  # spans Evaluation Studies + Evaluation (ADR-0040 §8)
# spans Orchestration + Evaluand Registry + Course Session (ADR-0061)
app.include_router(course_session_router)
app.include_router(golden_dataset_router)
app.include_router(reporting_router)
app.include_router(dev_router)  # 404s unless AUTH_MODE=local
app.include_router(local_courses_dev_router)  # idem, and admin-gated on top


# The local source roots — the gitignored `courses/` tree and whatever else the environment
# declares (ADR-0027 §5, ADR-0035 §1) — served over http(s) so locally registered packages get
# fetchable locators. That is all it gives them: serving a package's bytes is not deploying a
# course, so a local course declares no consumable URL (ADR-0028). Local-only by the ADR-0008
# gate, and `mounts()` skips a root whose directory is missing, which keeps a checkout without
# any of them booting.
def mount_local_sources(application: FastAPI) -> None:
    for source_root in local_sources.mounts():
        application.mount(
            source_root.mount_path,
            StaticFiles(directory=source_root.path),
            name=source_root.mount_name,
        )


if settings.is_local_auth:
    mount_local_sources(app)

# Policies subscribe here, at wiring time. The list is shared with the CLI process, which
# wires the same one — see `app/platform/policies.py` for the chain (ADR-0029 §1).
register_all_policies(dispatcher)
