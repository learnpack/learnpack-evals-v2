"use client";

/**
 * The auth seam as a React context (ADR-0008, ADR-0071).
 *
 * Every screen asks the same three things of whoever signed the caller in — the headers that
 * identify them to the API, the widget that shows who they are, and what to do when the API
 * says the session is over — and none of them should know which adapter answered. So each
 * root layout mounts **one** provider that fills this context, and shared components read it.
 *
 * This file imports no adapter. That is the point: a page tree that never mounts the Clerk
 * provider never imports Clerk either, which is what lets a tree exist whose browser never
 * contacts Clerk at all.
 */

import { createContext, useContext } from "react";

export interface AuthAdapter {
  /** The headers that identify the caller to the API, read at call time. */
  getHeaders: () => Promise<Record<string, string>>;
  /** The header widget: who is signed in, and the way out. */
  UserMenu: React.ComponentType;
  /** Called when the API answers 401. A provider whose session can end under it reacts. */
  onUnauthorized: () => void;
}

const AuthContext = createContext<AuthAdapter | null>(null);

export const AuthAdapterProvider = AuthContext.Provider;

function useAdapter(): AuthAdapter {
  const adapter = useContext(AuthContext);
  if (adapter === null) {
    throw new Error(
      "No auth provider is mounted above this component: every root layout must mount one.",
    );
  }
  return adapter;
}

/** Returns the headers that identify the caller to the API. */
export function useAuthHeaders(): AuthAdapter["getHeaders"] {
  return useAdapter().getHeaders;
}

/** What to do when the API answers 401. */
export function useOnUnauthorized(): AuthAdapter["onUnauthorized"] {
  return useAdapter().onUnauthorized;
}

/** The header widget of whichever adapter is mounted. */
export function UserMenu() {
  const { UserMenu: Menu } = useAdapter();
  return <Menu />;
}

/** For adapters whose session does not end under them while the page is open. */
export function ignoreUnauthorized() {}
