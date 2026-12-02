// Fails the build if any page of the code tree ships Clerk (ADR-0072).
//
// A browser that enters with an access code must never load Clerk: the people holding codes
// were promised that no identity provider sees them. Nothing at runtime would notice a shared
// module that started importing `@clerk/nextjs` again — the pages would work, and quietly
// break the promise. So the promise is checked on what is actually shipped: every JavaScript
// chunk the code tree's routes load, after `next build`.
//
// The account tree is checked the other way round, as a control: if its chunks do not match
// the same patterns, the patterns no longer recognise Clerk and this check proves nothing.

import { readFileSync } from "node:fs";
import { join } from "node:path";

const NEXT = ".next";
const PATTERNS = [/@clerk\//, /clerk-js/, /__clerk/];

const manifest = JSON.parse(readFileSync(join(NEXT, "app-build-manifest.json"), "utf8"));
const pages = manifest.pages ?? {};

function chunksOf(prefix) {
  const keys = Object.keys(pages).filter((key) => key.startsWith(prefix));
  return { keys, files: [...new Set(keys.flatMap((key) => pages[key]))] };
}

function matching(files) {
  return files.filter((file) => {
    if (!file.endsWith(".js")) return false;
    const source = readFileSync(join(NEXT, file), "utf8");
    return PATTERNS.some((pattern) => pattern.test(source));
  });
}

const code = chunksOf("/(code)/");
const account = chunksOf("/(account)/layout");

if (code.keys.length === 0) {
  console.error("check-code-bundle: no route of the code tree is in the build manifest.");
  process.exit(1);
}
if (matching(account.files).length === 0) {
  console.error(
    "check-code-bundle: the account tree's chunks no longer match the Clerk patterns, so " +
      "this check cannot tell whether the code tree ships Clerk. Update PATTERNS.",
  );
  process.exit(1);
}

const leaking = matching(code.files);
if (leaking.length > 0) {
  console.error(
    "check-code-bundle: the code tree ships Clerk — a page an access-code holder opens would " +
      "load it (ADR-0072). Chunks:\n  " +
      leaking.join("\n  "),
  );
  process.exit(1);
}

console.log(
  `check-code-bundle: ${code.keys.length} code-tree routes, ${code.files.length} chunks, no Clerk.`,
);
