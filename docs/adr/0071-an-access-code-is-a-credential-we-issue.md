# ADR-0071 — An access code is a credential we issue

**Status:** accepted · **Date:** 2026-12 · **DDD context:** Identity & Access (generic)

**Amends ADR-0004**: "own auth" stays rejected as *the* way in; one narrow credential of our
own is added beside Clerk, for evaluator accounts nobody identifies. **Amends ADR-0049**:
an invitation is no longer the only act that registers a human assessor. **Amends ADR-0016
§1**: a human assessor's credential is no longer always an external one.

## Context

A campaign is running with experts who sign in through Clerk. A research partner can bring
more evaluators — students and teachers of a university — on one condition: nothing that
identifies them may be stored on our side, and our side includes our Clerk instance, not
only our database. Each evaluation must still be attributable to a distinct account, because
a panel's agreement with itself is computed per assessor.

Every path into the product goes through an identity provider, and every identity provider
account is an address. Three ways out were weighed:

- **Clerk accounts with synthetic addresses** the partner controls. No code, but Clerk's
  only enabled method is a code sent by email, so the partner would relay every sign-in.
- **Clerk username + password**, created through Clerk's API with no address. It needs
  instance-wide changes in production — password and username on, email optional, Device
  Trust off — whose effect on the experts already signing in is not documented and could not
  be confirmed before trying it on them. And the name a user types into Clerk's profile cannot
  be locked, so it would still reach Clerk.
- **A code we issue and verify ourselves**, beside Clerk and without touching it.

The first leaves the partner as a relay; the second puts its risk on the people already in
the campaign. The third keeps its risk in code we can test before it ships, and is the only
one that stores nothing about the holder anywhere.

## Decision

**An admin issues access codes. Each code is created together with its account, and the
account is a human `Assessor` whose credential is `(access_code, <opaque subject>)`.**

1. **Issuing is an act of the console**, `POST /admin/access-codes {prefix, count}`. It creates
   the accounts at once — `evaluator`, no address, named only `PREFIX-01`, `PREFIX-02`… with
   the numbering continuing an earlier batch of the same prefix — and answers each plain code
   **once**. The prefix is letters, digits and dashes — a label, not free text — and the
   console says it names a batch, never a person; no rule can tell the two apart, so that
   much rests on the admin. Because the account exists from the start, it can be assigned a course before anybody
   signs in with it (ADR-0067).
2. **This is not the pre-seeding ADR-0007 refused.** That refusal was about a row linked to a
   person *later*, by email, at their first login. Here nothing is linked later: the credential
   is born with the account, and there is no person on record to link to.
3. **The code** is 25 symbols of Crockford's base32 — 125 bits — shown as
   `LPE-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`. Normalizing removes the prefix, the separators and
   the case, and maps the letters people type for digits, so a code survives being retyped.
4. **Only hashes are stored.** A code and a session token are random and long, so SHA-256 is
   enough: slow hashing protects passwords people choose, and ASVS (V2.6.2) accepts a fast
   hash above 112 bits. The plain code exists in the answer of the act that issued it and in
   whatever the admin does with that answer — handing it to whoever distributes the codes is
   outside the system and is the admin's responsibility.
5. **Signing in exchanges the code for a session**, `POST /auth/access-code/sessions`: an
   opaque token `lpes_…` of 256 bits, valid **seven days from sign-in**, never renewed by use.
   `DELETE` on the same path signs out. Opening or closing a session is not an event — it is a
   fact about a session, like a Clerk login.
6. **The backend picks the verifier by the token's prefix**, before the auth mode. An `lpes_`
   token is resolved only against our sessions; anything else goes to Clerk (or to the local
   header) exactly as before. A Clerk token is a JWT and always begins `eyJ`, so the two cannot
   be confused, and a token that fails one verifier is never tried against the other — the
   principle ADR-0008 set for its two modes. The provider is stamped by that dependency, never
   read from a claim. An access-code session is only ever **found**: it names an account that
   exists, or it is refused, and it never creates one.
7. **Never an admin**, held three times: the aggregate refuses it at creation and on
   `assign_role`, the act that issues codes only writes `evaluator`, and a CHECK on
   `assessors` refuses it in the store. Role changes answer `409`.
8. **A lost code is replaced, not recovered.** Issuing a new one for an account replaces its
   hash and closes every session the old one opened. **Deactivating** an account (ADR-0051)
   also closes its sessions, so coming back means signing in again.
9. **One refusal for every reason a code opens nothing** — not a code, unknown, or an account
   that left — so an answer never tells somebody trying codes which guess came close. The
   refusal is logged, without the code.
10. **No rate limit.** At 125 bits guessing is not a threat, and the only limit available
    without recording addresses is a global one, which would let anybody lock every holder out
    by posting bad codes.
11. **No addresses are recorded.** Neither table has a column for an IP, a device or a user
    agent, and the API runs uvicorn without its access log, which wrote the caller's address
    on every line. What Render and Netlify record at their own edge is theirs and is not
    configurable from here.

## Consequences

- (+) The partner's condition holds: the store holds a batch label and two hashes, Clerk
  holds nothing at all, and only the partner knows who holds which code. Every evaluation still names one account.
- (+) Nothing changes for anybody who signs in through Clerk: no instance setting moves, and
  the Clerk branch of the door is the same code it was.
- (+) The accounts are ordinary assessors for everything downstream — assignments, the course
  seat (ADR-0061), reports — because nothing downstream ever asked how somebody got in.
- (−) We now own a credential: issuing, hashing, sessions and their expiry are ours to keep
  right. Kept small on purpose — high-entropy codes, opaque sessions, no passwords.
- (−) The plain codes leave the system in the admin's hands. A leaked code is a whole
  account until it is replaced; replacing or deactivating ends it at once.
- (−) Whoever holds a code is whoever the account is. Attribution is per account, and it is
  exactly as good as the distribution was: a code passed on to somebody else is two people
  under one id, so a code is never re-handed — the account is deactivated and another issued.
- (−) The console must keep these accounts out of Clerk entirely for the partner's condition
  to hold in the browser too; that is a decision of its own (the console's route split).

## Alternatives considered

- **Synthetic addresses in Clerk** → rejected: the only enabled method sends a code by email,
  so somebody would relay every sign-in, and the accounts would still live in Clerk.
- **Clerk username + password** → rejected: instance-wide changes in production mid-campaign,
  with an effect on the existing users' sign-in screen that the provider's documentation does
  not settle; and the profile name a holder types cannot be locked out of Clerk.
- **Our own signed JWT instead of an opaque session** → rejected: it would need a signing key
  to manage and rotate, and it cannot be revoked before it expires — the door already reads
  the store on every request, so an opaque session costs nothing and ends when we say so.
- **A per-account lockout** → rejected: there is no username to lock, and locking by code
  guessed is meaningless at this entropy.

## References

ADR-0004 (Clerk, invite-only — amended) · ADR-0007 (the pre-seeding it refused, and why this is
not that) · ADR-0008 (two adapters, no fallback between them) · ADR-0016 §1 (two kinds, two
doors — amended) · ADR-0049 (invitations — amended) · ADR-0050 (roles as an act of the
console) · ADR-0051 (deactivation) · ADR-0061 (the course seat, keyed by assessor) · ADR-0067
(an assignment needs a person who is still here) · OWASP ASVS V2.6.2 (look-up secrets).
