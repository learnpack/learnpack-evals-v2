import { EnterScreen } from "@/lib/auth/code";

/**
 * The code door (ADR-0071, ADR-0072) — the only address handed out with the codes. It lives in
 * the code tree, so opening it never loads Clerk, whatever state the browser is in.
 */
export default function EnterPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-muted/30 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">LearnPack Evals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the access code you were given
        </p>
      </div>
      <EnterScreen />
    </main>
  );
}
