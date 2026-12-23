/**
 * Written by scripts/measure.ts from a real run against https://bellpull-instant-lead-reply.vercel.app.
 * Nothing here is typed in by hand; null means "not measured yet" and the page hides the figure.
 */
export const MEASURED: null | { runs: number; medianMs: number; p90Ms: number; medianServerMs: number; date: string; from: string; url: string } = {
  "runs": 20,
  "medianMs": 329,
  "p90Ms": 598,
  "medianServerMs": 0.5,
  "date": "23 Dec 2026",
  "from": "a laptop on a home connection outside the US",
  "url": "https://bellpull-instant-lead-reply.vercel.app"
}
