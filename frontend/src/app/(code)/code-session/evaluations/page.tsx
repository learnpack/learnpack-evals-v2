// The evaluator's list, served to a code session (ADR-0072). The middleware rewrites
// `/evaluations` here, so the address bar shows the same URL an expert sees; the page is the
// account tree's own, mounted under the code tree's root instead.
export { default } from "@/app/(account)/evaluations/page";
