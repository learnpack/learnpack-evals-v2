# ADR-0072 — A code holder's browser never loads Clerk

**Status:** accepted · **Date:** 2026-12 · **DDD context:** the console (Identity & Access at
its edge)

**Amends ADR-0008**: the auth seam stops being chosen once per build for the whole app; each
page tree mounts its own adapter, and the account tree keeps today's build-time choice between
Clerk and local.

## Context

ADR-0071 lets somebody sign in with an access code we issue, and promises that nothing that
identifies them reaches our side — Clerk included. The backend keeps that promise. The console
did not: `ClerkProvider` wrapped the root of every page, so any page a code holder opened
loaded Clerk's script, which calls Clerk's servers from their browser; and the middleware ran
Clerk's for every request, redirecting anybody without a Clerk session to Clerk's sign-in.

Three constraints shape the answer. **Nothing may change for the experts already signing in**
with Clerk mid-campaign — same pages, same rendering, same middleware behaviour. **The pages
stay static**: choosing a provider at render time from a cookie would make every page dynamic.
And a provider chosen on the client mounts `ClerkProvider` on the first render anyway.

## Decision

**Two page trees with their own root layouts, and the middleware choosing between them before
Clerk's middleware ever runs.**

1. **The account tree**, `app/(account)/`, is every route as it was, moved unchanged, under a
   root layout that mounts `ClerkProvider` (or the local picker). **The code tree**,
   `app/(code)/`, has a root layout that mounts the code adapter, the public `/enter` door,
   and the evaluator's two pages, re-exported from the account tree.
2. **The auth seam is a React context** each root layout fills — API headers, the header
   widget, what to do on a 401. Shared components read the context; only
   `lib/auth/account.tsx` imports the Clerk and local adapters, so the code tree never bundles
   Clerk. `npm run build` checks it on the shipped chunks, with the account tree as the
   control that the check still recognises Clerk.
3. **The middleware asks `routeCodeRequest` first**, and a non-null answer is final:
   - with a code session, `/evaluations…` is **rewritten** into the code tree, so the address
     bar shows the same URL an expert sees, and every other path redirects there. The
     rewritten answer is `Cache-Control: private, no-store`: one URL now answers two pages by
     cookie, and no cache may keep the code tree's under an address an expert also opens;
   - without one, `/enter` passes, and a browser carrying the **device marker** is sent to
     `/enter` instead of to Clerk — except `/sign-in`, asked for by name, and except when the
     browser also holds Clerk's session cookie (read by name, never validated or written):
     whoever signed in with an account since is that account;
   - `/accept-invitation` is always Clerk's, whatever the cookies, so an invitation opened on a
     device that once held a code still becomes an account;
   - with no code cookies the answer is `null` and the middleware is what it was.
4. **The session token lives in a cookie script can read**, `evals_code_session`, expiring
   with the session (`Secure` under https, `SameSite=Lax`, only the token). The API is another
   origin and takes a bearer, so script reads the token either way — an HttpOnly cookie plus a
   request that hands it back protects nothing — and it is the posture of Clerk's own
   `__session` cookie. This origin has no state-changing endpoints, so there is nothing to
   forge.
5. **The device marker**, `evals_code_device`, is written by the middleware with `Set-Cookie`
   on every request that carries a session, for a year. Written by script, Safari would cap it
   at seven days — the session's own length — and an expired holder would land on Clerk.
6. **A 401 in the code tree ends the session**: the cookie is cleared, the marker kept, and the
   browser sent to `/enter`. The account adapters ignore it, as before.

## Consequences

- (+) A code holder's browser makes no request to Clerk on any page they can reach, and the
  build refuses a change that would bring Clerk back into those pages.
- (+) Nothing an expert reaches changed: same URLs, and the build's route table has the same
  routes with the same static or dynamic rendering, plus the three new ones.
- (−) **The first visit is not covered.** A fresh browser opening the bare domain has no
  cookie to be recognised by and is sent to Clerk's sign-in. Only the `/enter` link is handed
  out with the codes.
- (−) An unknown URL's 404 no longer has a root layout, so it renders unstyled for everybody.
  Accepted rather than adopting `globalNotFound`, which is experimental in this Next version.
- (−) While a browser holds a code session, its account pages are unreachable until it signs
  out — deliberately, so an admin trying a code does it in a private window.
- (−) Two root layouts to keep in step: a change to the shell is made in both.

## Alternatives considered

- **Choose the provider at render time from the cookie** → rejected: every page becomes
  dynamic, which changes how the experts' pages are served mid-campaign.
- **Choose it on the client** → rejected: the first render mounts `ClerkProvider` regardless,
  and that is when its script loads.
- **A separate app for code holders** → rejected: a second deployment and a second copy of
  the evaluator's pages, for what a route group and a rewrite already do.
- **An HttpOnly session cookie behind a same-origin route handler** → rejected as the
  storage: no protection gained (see 4), and it would add the console's first server
  functions to a deploy that silently drops edge code when run from the wrong directory.

## References

ADR-0004 (Clerk) · ADR-0008 (the auth seam — amended) · ADR-0071 (the access code and the
promise this keeps in the browser) · `frontend/README.md` (the doors) ·
`frontend/src/lib/auth/code-routing.ts` and its test (the routing, as a table).
