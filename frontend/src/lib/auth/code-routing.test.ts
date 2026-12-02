import { describe, expect, it } from "vitest";
import { CODE_TREE, ENTER_PATH, routeCodeRequest, type CodeCookies } from "./code-routing";

const NONE: CodeCookies = { session: false, device: false };
const MARKED: CodeCookies = { session: false, device: true };
const SESSION: CodeCookies = { session: true, device: false };
const BOTH: CodeCookies = { session: true, device: true };

describe("a browser with no code cookies is not ours", () => {
  // Every path an expert or an admin uses must reach today's middleware untouched — the
  // promise that adding codes changes nothing for anybody who signs in through Clerk.
  it.each(["/", "/evaluations", "/evaluations/abc", "/admin", "/admin/assessors", "/sign-in",
    "/sign-in/factor-one", "/accept-invitation", "/anything-else"])("%s → null", (path) => {
    expect(routeCodeRequest(path, NONE)).toBeNull();
  });

  it("still lets the code door open without Clerk", () => {
    expect(routeCodeRequest(ENTER_PATH, NONE)).toEqual({ kind: "pass" });
  });

  it("sends the code tree's own addresses to the door", () => {
    expect(routeCodeRequest(`${CODE_TREE}/evaluations`, NONE)).toEqual({
      kind: "redirect",
      to: ENTER_PATH,
    });
  });
});

describe("a holder whose session ended comes back to the door, not to Clerk", () => {
  it.each(["/", "/evaluations", "/evaluations/abc", "/admin"])("%s → /enter", (path) => {
    expect(routeCodeRequest(path, MARKED)).toEqual({ kind: "redirect", to: ENTER_PATH });
  });

  it("passes the door itself", () => {
    expect(routeCodeRequest(ENTER_PATH, MARKED)).toEqual({ kind: "pass" });
  });

  it("leaves Clerk's sign-in to whoever asks for it by name", () => {
    expect(routeCodeRequest("/sign-in", MARKED)).toBeNull();
    expect(routeCodeRequest("/sign-in/factor-one", MARKED)).toBeNull();
  });
});

describe("a code session sees its assignments and nothing else", () => {
  it.each([SESSION, BOTH])("rewrites the evaluator's pages into the code tree", (cookies) => {
    expect(routeCodeRequest("/evaluations", cookies)).toEqual({
      kind: "rewrite",
      to: `${CODE_TREE}/evaluations`,
    });
    expect(routeCodeRequest("/evaluations/abc", cookies)).toEqual({
      kind: "rewrite",
      to: `${CODE_TREE}/evaluations/abc`,
    });
  });

  it.each(["/", ENTER_PATH, "/sign-in", "/admin", "/admin/assessors", "/evaluationsX"])(
    "%s → /evaluations",
    (path) => {
      expect(routeCodeRequest(path, SESSION)).toEqual({ kind: "redirect", to: "/evaluations" });
    },
  );

  it("serves the code tree when it is asked for directly", () => {
    expect(routeCodeRequest(`${CODE_TREE}/evaluations`, SESSION)).toEqual({ kind: "pass" });
  });
});

describe("an invitation is always Clerk's", () => {
  it.each([NONE, MARKED, SESSION, BOTH])("whatever the cookies say", (cookies) => {
    expect(routeCodeRequest("/accept-invitation", cookies)).toBeNull();
    expect(routeCodeRequest("/accept-invitation/continue", cookies)).toBeNull();
  });
});
