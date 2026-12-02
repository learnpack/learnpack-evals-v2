/**
 * The adapters of an **account** — somebody an identity provider signed in (ADR-0008).
 *
 * `clerk` is the real thing and the default; `local` exists so contributors can run the app
 * with no accounts and no cloud. Which one is decided at build time by `NEXT_PUBLIC_AUTH_MODE`.
 *
 * Only the account tree's layout and its two sign-in pages import this file, because it is the
 * one that pulls in `@clerk/nextjs`. Everything else asks the auth context (`./context`), so a
 * page tree that never imports this file never ships Clerk to the browser (ADR-0071).
 */

import * as clerk from "./clerk";
import * as local from "./local";
import { IS_LOCAL_AUTH } from "./mode";

const impl = IS_LOCAL_AUTH ? local : clerk;

/** Wraps the account tree and fills the auth context. */
export const AccountAuthProvider = impl.AuthProvider;

/** The `/sign-in` body: Clerk's form, or the list of seeded local users. */
export const SignInScreen = impl.SignInScreen;

/** The `/accept-invitation` body. An invited person is a NEW user, so under Clerk this is
 *  `<SignUp/>`: the sign-in form cannot complete an invitation ticket. */
export const AcceptInvitationScreen = impl.AcceptInvitationScreen;
