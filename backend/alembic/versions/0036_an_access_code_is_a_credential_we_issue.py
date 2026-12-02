"""An access code is a credential we issue (ADR-0071).

Two tables, both Identity's, so both reference `assessors` with a real foreign key:

- `access_codes` holds **one** code per account, as a hash. Re-issuing replaces the row, so
  an old code stops working the moment a new one exists. `code_hash` is unique because a
  lookup by code must name exactly one account.
- `access_sessions` holds what signing in with a code opens: a hash of the session token and
  the moment it stops being accepted. Rows are not renewed by use; a session that has passed
  `expires_at` is simply never found again.

Neither table has a column for an address, a device or a network origin, and that is the
decision rather than an omission: the accounts exist so that we never learn who holds them.

The CHECK on `assessors` is the store's half of "an access-code account is never an admin";
the aggregate refuses it too, and the act that creates them only ever writes `evaluator`.
Every existing row already satisfies it — no row has this provider yet.

Revision ID: 0036
Revises: 0035
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0036"
down_revision: str | None = "0035"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "access_codes",
        sa.Column(
            "assessor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("assessors.id"),
            primary_key=True,
        ),
        sa.Column("code_hash", sa.Text(), nullable=False, unique=True),
        sa.Column(
            "issued_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("assessors.id"), nullable=True
        ),
        sa.Column(
            "issued_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_table(
        "access_sessions",
        sa.Column("token_hash", sa.Text(), primary_key=True),
        sa.Column(
            "assessor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("assessors.id"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("expires_at", sa.TIMESTAMP(timezone=True), nullable=False),
    )
    # Re-issuing a code and deactivating an account both close every session of one account.
    op.create_index("ix_access_sessions_assessor", "access_sessions", ["assessor_id"])
    op.create_check_constraint(
        "ck_assessors_access_code_is_never_admin",
        "assessors",
        "auth_provider IS DISTINCT FROM 'access_code' OR role = 'evaluator'",
    )


def downgrade() -> None:
    op.drop_constraint("ck_assessors_access_code_is_never_admin", "assessors", type_="check")
    op.drop_index("ix_access_sessions_assessor", table_name="access_sessions")
    op.drop_table("access_sessions")
    op.drop_table("access_codes")
