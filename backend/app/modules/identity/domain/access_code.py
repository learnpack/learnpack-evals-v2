"""Access codes and the sessions they open (ADR-0071) — pure Python.

An access code is a credential **we** issue: an admin creates an account together with its
code, and somebody who never gives us a name or an address signs in with it. Everything a
code and a session are made of is decided here, so the rules — how long, how they are
compared, what is stored — live in one place and need no framework to be read or tested.

**What is stored is a hash, never the secret.** Both the code and the session token are
high-entropy random strings, so a fast hash is enough: slow hashing exists for passwords
people choose, which are guessable; a 125-bit code is not (ASVS V2.6.2 sets the floor at
112 bits for exactly this case). The plain code exists in the response of the act that
issued it and nowhere else.

**A code survives being read aloud or retyped.** It is written in Crockford's base32, which
leaves out the letters that look like digits, and normalizing maps them back: whatever
somebody types — lowercase, spaces, dashes, an `O` for a zero — compares equal to what was
issued, and anything that cannot be a code is refused before it reaches the store.
"""

import hashlib
import secrets
from datetime import timedelta

# Crockford's base32: digits and the letters that cannot be misread as one (no I, L, O, U).
ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

# 25 symbols of 5 bits: 125 bits, above the 112 ASVS asks before a fast hash is acceptable.
CODE_LENGTH = 25
GROUP = 5

# What a person sees in front of the code, so a stray code in an email is recognisable. It is
# not part of the secret: normalizing removes it.
CODE_PREFIX = "LPE"

# What the backend reads off a bearer token to know it is ours and not Clerk's (ADR-0071 §4).
# A Clerk session token is a JWT, and a JWT always begins `eyJ`, so the two never collide.
SESSION_TOKEN_PREFIX = "lpes_"

# Absolute, counted from the sign-in: a session is not renewed by being used. Somebody who
# still holds the code signs in again; somebody who only holds the session does not get more.
SESSION_LIFETIME = timedelta(days=7)

_LOOKALIKES = str.maketrans({"O": "0", "I": "1", "L": "1"})


def new_access_code() -> str:
    """A fresh code, grouped for reading: `LPE-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`."""
    body = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    groups = [body[i : i + GROUP] for i in range(0, CODE_LENGTH, GROUP)]
    return "-".join([CODE_PREFIX, *groups])


def normalize_access_code(raw: str) -> str | None:
    """The canonical form of whatever somebody typed, or None if it cannot be a code.

    The prefix is removed only when a whole code follows it, so the rule stays right even for
    a body that happened to begin with the same letters. Lookalikes are mapped after that,
    because the prefix itself contains an `L`.
    """
    # Letters and digits only: whatever separates the groups — a dash, an en dash a word
    # processor put there, a non-breaking space from an email — is not part of the code.
    cleaned = "".join(ch for ch in (raw or "").upper() if ch.isalnum())
    if len(cleaned) == len(CODE_PREFIX) + CODE_LENGTH and cleaned.startswith(CODE_PREFIX):
        cleaned = cleaned[len(CODE_PREFIX) :]
    cleaned = cleaned.translate(_LOOKALIKES)
    if len(cleaned) != CODE_LENGTH or any(ch not in ALPHABET for ch in cleaned):
        return None
    return cleaned


def new_session_token() -> str:
    """A session token: our prefix and 256 random bits."""
    return SESSION_TOKEN_PREFIX + secrets.token_urlsafe(32)


def is_session_token(credential: str) -> bool:
    return credential.startswith(SESSION_TOKEN_PREFIX)


def secret_hash(secret: str) -> str:
    """How a code (already normalized) or a session token is kept: its SHA-256, in hex."""
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()
