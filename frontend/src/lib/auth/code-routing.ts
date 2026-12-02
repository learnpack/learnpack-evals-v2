/**
 * Where a request goes when access codes are involved (ADR-0072) — pure, and safe for the
 * edge runtime: no React, no Clerk, nothing but strings.
 *
 * The middleware asks this first. A non-null answer is final and **Clerk's middleware never
 * runs** for that request, which is what keeps a code holder's browser from ever being sent
 * to Clerk. `null` means "not ours": the middleware does exactly what it did before access
 * codes existed.
 */

/** The session opened with a code: a token the browser sends to the API as a bearer. */
export const CODE_SESSION_COOKIE = "evals_code_session";

/** A long-lived, non-secret marker: "this browser enters with a code". It is what sends a
 *  holder whose session ended back to `/enter` instead of to Clerk's sign-in. */
export const CODE_DEVICE_COOKIE = "evals_code_device";

/** A year. Written by the middleware (`Set-Cookie`), because Safari caps cookies written by
 *  script at seven days — the session's own length — and the marker has to outlive it. */
export const CODE_DEVICE_MAX_AGE = 60 * 60 * 24 * 365;

/** The only door that is handed out with the codes. */
export const ENTER_PATH = "/enter";

/** Where the code tree's pages live. Never typed by anybody: `/evaluations…` is rewritten
 *  here, so the address bar shows the same URLs an expert sees. */
export const CODE_TREE = "/code-session";

const EVALUATIONS = "/evaluations";

export type CodeRoute =
  | { kind: "pass" }
  | { kind: "rewrite"; to: string }
  | { kind: "redirect"; to: string };

export interface CodeCookies {
  session: boolean;
  device: boolean;
  /** Whether this browser also holds an account session (Clerk's). It voids the marker: an
   *  admin who once tried a code and has since signed in with their account is that account. */
  account: boolean;
}

function within(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function routeCodeRequest(pathname: string, cookies: CodeCookies): CodeRoute | null {
  // An invitation link is Clerk's, always: a ticket opened on a device that once held a code
  // must still become an account.
  if (within(pathname, "/accept-invitation")) return null;

  if (cookies.session) {
    // A code session wins over everything else on this browser: its holder can only ever
    // read their own assignments, so every other door leads back to them.
    if (within(pathname, EVALUATIONS)) return { kind: "rewrite", to: `${CODE_TREE}${pathname}` };
    if (within(pathname, CODE_TREE)) return { kind: "pass" };
    return { kind: "redirect", to: EVALUATIONS };
  }

  if (within(pathname, ENTER_PATH)) return { kind: "pass" };
  if (within(pathname, CODE_TREE)) return { kind: "redirect", to: ENTER_PATH };
  // A holder whose session ended comes back to the code door, not to Clerk's — except when
  // they ask for Clerk's sign-in by name, which is how the marker is left behind.
  if (cookies.device && !cookies.account && !within(pathname, "/sign-in")) {
    return { kind: "redirect", to: ENTER_PATH };
  }
  return null;
}
