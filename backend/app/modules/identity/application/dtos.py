"""Identity's Published Language.

`AssessorDTO` is the only thing other modules ever see — they never import
`identity.domain` (ARCHITECTURE.md §3).
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID


@dataclass(frozen=True)
class AutomatedIdentity:
    """What identifies an automated assessor: `(name, version)` is the artifact
    (ADR-0016 clause 2), and the lineage it owes itself to completes it (ADR-0019 §1).

    The rest of `source_config` — the coverage — is not published here: it is the
    assessor-package registry's to state, and it says the same thing for every version
    of the artifact whether or not a row exists.
    """

    name: str
    version: str
    instrument_id: str


@dataclass(frozen=True)
class AssessorDTO:
    assessor_id: UUID
    role: str
    email: str | None = None
    display_name: str | None = None
    # The Source axis (GLOSSARY): `human` or `automated`. Two kinds with a real structural
    # difference (ADR-0016), which a consumer listing them has to be able to tell apart.
    kind: str = "human"
    # Whether they still take part (ADR-0051). A deactivated assessor keeps every judgment
    # they produced and is offered no new work.
    status: str = "active"
    # What this SME brings, as the roster knows it — the expertise profile the GLOSSARY makes
    # part of what a human assessor *is*. Written when the invitation is redeemed (ADR-0049)
    # and published here, because a value with a writer and no reader is a value nobody can
    # act on. Always absent for an automated assessor.
    expertise: str | None = None
    # Present exactly when `kind == "automated"`.
    automated: AutomatedIdentity | None = None
    # Entered with a code we issued rather than an identity provider's session (ADR-0071).
    # The console needs it to offer a new code instead of a role: such an account is never an
    # admin, and what can be done for somebody who lost theirs is to issue another.
    has_access_code: bool = False

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    @property
    def is_active(self) -> bool:
        return self.status == "active"


@dataclass(frozen=True)
class InvitationDTO:
    """A pending act of the roster, or the record of one that was used (ADR-0049).

    `expired` is computed at read time from `expires_at`, never stored: `status` stays
    `pending` until somebody redeems or revokes it, and a reader must not be shown a
    pending row whose window has closed without being told so.
    """

    invitation_id: UUID
    email: str
    role: str
    status: str
    expired: bool
    display_name: str | None = None
    expertise: str | None = None
    invited_by: UUID | None = None
    expires_at: datetime | None = None
    accepted_by: UUID | None = None
    created_at: datetime | None = None
