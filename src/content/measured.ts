/**
 * Filled in from a real run of scripts/measure.ts against the live site.
 * Nothing here is typed in by hand; null means "not measured yet" and the page hides the figure.
 */
export const MEASURED: null | {
  runs: number
  medianMs: number
  p90Ms: number
  medianServerMs: number
  date: string
  from: string
  url: string
} = null
