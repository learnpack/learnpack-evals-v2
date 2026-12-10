/** The shell of a report saved as one HTML file — pure, so it can be tested without a DOM.
 *
 *  Self-contained on purpose: the styles travel inside it and nothing is fetched, so the file
 *  opens offline, years later, on a machine that never saw this console. No script either: it
 *  is a document to read and print, and a file that runs code is a file somebody has to trust.
 *  Always the light theme — the one that prints.
 */

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function htmlDocument({
  title,
  css,
  body,
}: {
  title: string;
  /** The page's own stylesheet, inlined. */
  css: string;
  /** Markup already rendered by React, which escaped what it rendered. */
  body: string;
}): string {
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    // `</style` inside a rule would close the element early; no stylesheet of ours has one,
    // and the escape keeps it that way rather than trusting it.
    `<style>${css.replaceAll("</style", "<\\/style")}</style>`,
    "</head>",
    '<body class="min-h-screen antialiased">',
    // Inline, because a utility class the console never used would not be in the stylesheet.
    `<main style="max-width:64rem;margin:0 auto;padding:2rem 1.5rem">${body}</main>`,
    "</body>",
    "</html>",
  ].join("\n");
}
