import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";

/** The browser half of saving a report as one HTML file: drawing it, and the styles it is
 *  drawn with. Apart from `report-html.ts`, which is pure and tested without a DOM — these
 *  two need a document, so they only run when somebody clicks.
 */

/** Render into a detached node and read the markup back. Synchronous, so the markup is
 *  complete when it is read; unmounted at once, so nothing of it stays alive. */
export function renderOffscreen(element: ReactNode): string {
  const container = document.createElement("div");
  const root = createRoot(container);
  flushSync(() => root.render(element));
  const html = container.innerHTML;
  root.unmount();
  return html;
}

/** Every rule the page is styled with. A sheet from another origin refuses to be read, and
 *  none of ours comes from one — skipping it is the honest fallback, not a silent loss. */
export function pageCss(): string {
  return [...document.styleSheets]
    .map((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
      } catch {
        return "";
      }
    })
    .join("\n");
}
