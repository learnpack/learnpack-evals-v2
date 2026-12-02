import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextMiddleware,
  type NextRequest,
} from "next/server";
import {
  CODE_DEVICE_COOKIE,
  CODE_DEVICE_MAX_AGE,
  CODE_SESSION_COOKIE,
  routeCodeRequest,
  type CodeRoute,
} from "@/lib/auth/code-routing";
import { DEV_USER_COOKIE, IS_LOCAL_AUTH } from "@/lib/auth/mode";

// Everything except the two doors requires a session. `/accept-invitation` is the second
// one: whoever arrives there has no account yet, which is the whole point (ADR-0049).
const PUBLIC_PATHS = ["/sign-in", "/accept-invitation"];
const isPublicRoute = createRouteMatcher(PUBLIC_PATHS.map((path) => `${path}(.*)`));

// Built lazily: calling clerkMiddleware() at module scope would run Clerk's setup in local
// mode, where there are no keys at all (ADR-0008).
let clerkHandler: NextMiddleware | null = null;

function protectWithClerk(request: NextRequest, event: NextFetchEvent) {
  clerkHandler ??= clerkMiddleware(async (auth, req) => {
    if (!isPublicRoute(req)) {
      await auth.protect();
    }
  });
  return clerkHandler(request, event);
}

/** Local mode: "signed in" means the identity cookie is set (see lib/auth/local.tsx). */
function protectLocally(request: NextRequest) {
  const signedIn = Boolean(request.cookies.get(DEV_USER_COOKIE)?.value);
  const isPublic = PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));
  if (!signedIn && !isPublic) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.next();
}

/**
 * Access codes first (ADR-0072). When the request is theirs, the answer is final and neither
 * branch below runs — in particular Clerk's middleware never sees it, so a code holder's
 * browser is never redirected to Clerk.
 */
function routeForCodes(request: NextRequest): NextResponse | null {
  const session = Boolean(request.cookies.get(CODE_SESSION_COOKIE)?.value);
  const route = routeCodeRequest(request.nextUrl.pathname, {
    session,
    device: Boolean(request.cookies.get(CODE_DEVICE_COOKIE)?.value),
    // Clerk's session cookie, by name only — it is read, never validated or written here.
    // Clerk names it `__session`, and also `__session_<suffix>` per instance.
    account: request.cookies
      .getAll()
      .some((c) => c.name === "__session" || c.name.startsWith("__session_")),
  });
  if (route === null) return null;

  const response = respond(route, request);
  if (session) {
    // Renewed on every request that carries a session, from the server: a cookie written by
    // script would be capped at seven days by Safari, and the marker must outlive the session
    // for an expired holder to be sent back to `/enter` rather than to Clerk.
    response.cookies.set(CODE_DEVICE_COOKIE, "1", {
      path: "/",
      maxAge: CODE_DEVICE_MAX_AGE,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}

function respond(route: CodeRoute, request: NextRequest): NextResponse {
  switch (route.kind) {
    case "pass":
      return NextResponse.next();
    case "rewrite": {
      const response = NextResponse.rewrite(
        new URL(`${route.to}${request.nextUrl.search}`, request.url),
      );
      // The same URL now answers two different pages depending on a cookie. Never let a cache
      // keep the code tree's answer under an address an expert also opens.
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    case "redirect":
      return NextResponse.redirect(new URL(route.to, request.url));
  }
}

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  const forCodes = routeForCodes(request);
  if (forCodes) return forCodes;
  return IS_LOCAL_AUTH ? protectLocally(request) : protectWithClerk(request, event);
}

export const config = {
  matcher: [
    // Skip Next internals and static files, run on everything else.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpg|jpeg|png|gif|svg|ico|webp|woff2?|ttf)).*)",
    "/(api|trpc)(.*)",
  ],
};
