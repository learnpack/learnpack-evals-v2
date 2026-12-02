import type { Metadata } from "next";
import { CodeAuthProvider } from "@/lib/auth/code";
import { QueryProvider } from "@/lib/query-provider";
import { ThemeProvider, ThemedToaster } from "@/components/theme";
import "../globals.css";

export const metadata: Metadata = {
  title: "LearnPack Evals",
  description: "Pedagogical quality evaluation of AI-generated educational content.",
};

/**
 * The root of the **code tree** (ADR-0072): the same shell as the account tree, with the
 * access-code adapter where that one has Clerk's. It is a root layout of its own because the
 * account tree's root is `ClerkProvider` itself — sharing a root would mount Clerk here too,
 * and a code holder's browser must never load it.
 *
 * The middleware sends a browser holding a code session here and nowhere else, so moving
 * between the two trees is always a full page load, never a client navigation.
 */
export default function CodeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <CodeAuthProvider>
      {/* `suppressHydrationWarning` for the same reason as the account tree: the theme class
          is written onto this element before React runs. */}
      <html lang="en" suppressHydrationWarning>
        <body className="min-h-screen antialiased">
          <ThemeProvider>
            <QueryProvider>{children}</QueryProvider>
            <ThemedToaster />
          </ThemeProvider>
        </body>
      </html>
    </CodeAuthProvider>
  );
}
