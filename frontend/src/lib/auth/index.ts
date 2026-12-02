/**
 * Auth seam: one interface, several implementations (ADR-0008, ADR-0071).
 *
 * Screens ask the auth context for what they need — the API headers, the header widget, what
 * to do when a session ends — and never import an adapter. Which adapter fills the context is
 * the root layout's business: the account tree mounts Clerk (or the local picker, see
 * `./account`), and nothing here imports either of them.
 *
 * Everything else in the app imports from here and never from `@clerk/nextjs`, so switching
 * modes touches no feature code.
 */

export { AUTH_MODE, IS_LOCAL_AUTH, DEV_USER_COOKIE, DEV_USER_HEADER } from "./mode";

/** Returns the headers that identify the caller to the API (Bearer token, or dev header). */
export { useAuthHeaders, useOnUnauthorized, UserMenu } from "./context";
