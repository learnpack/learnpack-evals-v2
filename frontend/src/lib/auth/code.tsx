"use client";

/**
 * The access-code adapter (ADR-0071, ADR-0072) — the code tree's whole auth, and nothing of
 * Clerk's.
 *
 * Signing in exchanges a code for a session token, kept in a cookie this page writes and
 * reads, and sent to the API as a bearer like Clerk's own token. The cookie is readable by
 * script on purpose: the API is another origin and needs the token in a header, so script
 * has to read it either way — an HttpOnly cookie plus a request that hands the token back
 * would protect nothing. It is the same posture as Clerk's own `__session` cookie.
 *
 * This file imports nothing from `@clerk/*`, and nothing it imports does either.
 */

import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/states";
import { ApiError, apiFetch } from "@/lib/api/client";
import { CODE_DEVICE_COOKIE, CODE_SESSION_COOKIE, ENTER_PATH } from "./code-routing";
import { AuthAdapterProvider, type AuthAdapter } from "./context";

interface OpenedSession {
  token: string;
  expires_at: string;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function secureFlag(): string {
  // Only under https: Safari drops a `Secure` cookie written on http://localhost.
  return window.location.protocol === "https:" ? "; Secure" : "";
}

function writeSession(session: OpenedSession) {
  // Only the token is kept, and it expires when the API says the session does.
  document.cookie =
    `${CODE_SESSION_COOKIE}=${encodeURIComponent(session.token)}; path=/; ` +
    `expires=${new Date(session.expires_at).toUTCString()}; SameSite=Lax${secureFlag()}`;
}

function clearCookie(name: string) {
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${secureFlag()}`;
}

/** Leave the code door. The marker stays, so this browser still comes back to `/enter`. */
function endSession() {
  clearCookie(CODE_SESSION_COOKIE);
  window.location.assign(ENTER_PATH);
}

async function getHeaders(): Promise<Record<string, string>> {
  const token = readCookie(CODE_SESSION_COOKIE);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function signOut() {
  try {
    await apiFetch<void>("/auth/access-code/sessions", {
      method: "DELETE",
      headers: await getHeaders(),
    });
  } catch {
    // Signing out is about this browser: the session expires on its own if the call failed.
  }
  endSession();
}

function CodeUserMenu() {
  return (
    <Button variant="outline" size="sm" onClick={signOut}>
      <LogOut className="h-4 w-4" /> Sign out
    </Button>
  );
}

const CODE_ADAPTER: AuthAdapter = {
  getHeaders,
  UserMenu: CodeUserMenu,
  // The API no longer accepts the session — it expired, or a new code replaced it. Nothing
  // here can renew it; signing in again with the code can.
  onUnauthorized: endSession,
};

export function CodeAuthProvider({ children }: { children: React.ReactNode }) {
  return <AuthAdapterProvider value={CODE_ADAPTER}>{children}</AuthAdapterProvider>;
}

/** The `/enter` body: one field, and the way to the other door. */
export function EnterScreen() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const session = await apiFetch<OpenedSession>("/auth/access-code/sessions", {
        method: "POST",
        body: { code: code.trim() },
      });
      writeSession(session);
      // A full navigation: the middleware has to see the new cookie to route this browser.
      window.location.assign("/evaluations");
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError && err.status === 401
          ? "That code does not open anything. Check it, or ask whoever gave it to you for a new one."
          : `Could not sign in: ${(err as Error).message}`,
      );
    }
  }

  function switchToAccount() {
    clearCookie(CODE_DEVICE_COOKIE);
    window.location.assign("/sign-in");
  }

  return (
    <div className="w-full max-w-sm space-y-4">
      <form onSubmit={submit} className="space-y-4 rounded-lg border bg-background p-6 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="access-code">Access code</Label>
          <Input
            id="access-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="LPE-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={busy || !code.trim()}>
          {busy ? <Spinner /> : null} Enter
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Have an account instead?{" "}
        <button
          type="button"
          onClick={switchToAccount}
          className="underline underline-offset-2 hover:text-foreground"
        >
          Sign in with it
        </button>
      </p>
    </div>
  );
}
