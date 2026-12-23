/**
 * Times the demo on a running site: sends missed calls to /api/demo/event and
 * measures request-to-reply. Writes src/content/measured.ts so the home page
 * only ever shows a measured figure.
 *   BASE_URL=https://bellpull-instant-lead-reply.vercel.app pnpm measure
 */
import { writeFileSync } from "node:fs"

const base = process.env.BASE_URL ?? "http://127.0.0.1:3995"
const runs = Number(process.env.RUNS ?? 20)
const from = process.env.FROM ?? "a laptop on a home connection outside the US"
const rt: number[] = []
const server: number[] = []

for (let i = 0; i < runs; i++) {
  const n = String(10 + i).padStart(2, "0")
  const t0 = performance.now()
  const res = await fetch(`${base}/api/demo/event`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: { type: "missed_call", from: `(602) 555-01${n}`, callStatus: "no-answer" } }) })
  const data = (await res.json()) as { outbound?: unknown[]; serverMs?: number }
  const ms = performance.now() - t0
  if (!res.ok || !data.outbound?.length) throw new Error(`run ${i + 1} failed: ${res.status}`)
  rt.push(ms); server.push(data.serverMs ?? 0)
  await new Promise((r) => setTimeout(r, 400))
}
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const result = {
  runs, medianMs: Math.round(median(rt)), p90Ms: Math.round(q(rt, 0.9)), medianServerMs: Math.round(median(server) * 10) / 10,
  date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), from, url: base,
}
console.log(result, { all: rt.map(Math.round) })
if (process.env.WRITE === "1") {
  writeFileSync(new URL("../src/content/measured.ts", import.meta.url), `/**
 * Written by scripts/measure.ts from a real run against ${base}.
 * Nothing here is typed in by hand; null means "not measured yet" and the page hides the figure.
 */
export const MEASURED: null | { runs: number; medianMs: number; p90Ms: number; medianServerMs: number; date: string; from: string; url: string } = ${JSON.stringify(result, null, 2)}
`)
  console.log("wrote src/content/measured.ts")
}
