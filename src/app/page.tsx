import Link from "next/link"
import { Demo } from "@/components/demo/demo"
import { MEASURED } from "@/content/measured"
import { assistantInfo } from "@/lib/run"
import { REPO } from "@/lib/site"

const STEPS = [
  { n: "1", t: "Someone calls and nobody picks up", d: "Or they text the business number, or fill in the web form. Bellpull replies straight away from a template the owner approved." },
  { n: "2", t: "It works out the job", d: "It matches what they wrote to the price book (\"AC blowing warm\" is an AC repair) and tells them the usual range. The tech confirms the price on site." },
  { n: "3", t: "It checks the address", d: "The address goes to the free US Census geocoder and is tested against the service-area map. A ZIP alone falls back to the ZIP's centre point." },
  { n: "4", t: "It books a real window", d: "Three 2-hour windows from techs who do that trade and are free. The customer replies 1, 2 or 3. The booking is re-checked so two people can't get the same slot." },
]

const GUARDS = [
  { t: "Gas, CO, flooding, sewage go to a person", d: "Plain rules run before any AI. A match sends a safety message and alerts the on-call tech. The assistant never handles an emergency." },
  { t: "STOP means stop", d: "STOP, QUIT, END, REVOKE, OPT OUT, CANCEL and UNSUBSCRIBE opt the number out at once, with one confirmation. A longer message that contains one of them pauses automation for a person to check." },
  { t: "Only approved words go out", d: "Every text is one of the owner's templates, filled with values from the price book, the map and the diary. Claude, when it's on, only picks which template to send." },
  { t: "No texts at night", d: "Follow-ups wait until 8am in the customer's own time zone (from their area code). Answers to a message they just sent go straight away." },
  { t: "Texting needs a reason", d: "They called or texted first, or ticked the consent box on the form. A form without the tick is saved for a person to call, and gets no text." },
  { t: "One follow-up, then quiet", d: "If they go silent, one nudge after two hours. Nothing after that." },
]

export default function Home() {
  const a = assistantInfo()
  const assistantLabel = a.kind === "claude" ? `Claude (${a.model})` : "rule-based (no AI key set)"
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pt-16">
        <p className="eyebrow">Missed-call text-back and instant lead reply</p>
        <h1 className="mt-3 max-w-4xl font-display text-[2.4rem] font-extrabold leading-[1.04] tracking-tight sm:text-6xl">
          Every missed call gets a text back and a booked window, <span className="text-copper">not a voicemail.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-2">
          A missed call is a job that goes to whoever answers first. Bellpull answers in seconds, for calls, texts and web-form leads: it quotes the usual price from your price book, checks the address is in your area and books a real window with a free tech. Gas leaks, flooding and sewage go straight to a person.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="#demo" className="btn-primary"><i className="pi pi-play" aria-hidden="true" />Try it as a customer</a>
          <Link href="/dashboard" className="btn-ghost">See the lead dashboard</Link>
        </div>
        <dl className="mt-10 grid gap-3 sm:grid-cols-3">
          <div className="card p-4">
            <dt className="text-sm text-ink-2">Recovers</dt>
            <dd className="mt-1 font-display text-xl font-bold">Jobs from calls you couldn&apos;t answer</dd>
          </div>
          <div className="card p-4">
            <dt className="text-sm text-ink-2">{MEASURED ? "Reply time on the live demo" : "Replies"}</dt>
            <dd className="mt-1 font-display text-xl font-bold">{MEASURED ? `${(MEASURED.medianMs / 1000).toFixed(2)} s median` : "In seconds, any hour"}</dd>
            {MEASURED && <dd className="mt-1 text-xs leading-snug text-ink-2">{MEASURED.runs} missed calls sent to this site&apos;s demo on {MEASURED.date} (UTC), timed from the request to the reply arriving back ({MEASURED.from}). p90 {(MEASURED.p90Ms / 1000).toFixed(2)} s; server time {MEASURED.medianServerMs} ms. Real texts add carrier delivery time.</dd>}
          </div>
          <div className="card p-4">
            <dt className="text-sm text-ink-2">Sample business</dt>
            <dd className="mt-1 font-display text-xl font-bold">Dry Wash Plumbing &amp; Air, Phoenix</dd>
            <dd className="mt-1 text-xs text-ink-2">Fictional. Numbers are in the reserved 555-01xx range.</dd>
          </div>
        </dl>
      </section>

      <section id="demo" className="scroll-mt-4 border-y border-dune bg-[#f1e7d8]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="eyebrow">Live demo</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Be the customer</h2>
          <p className="mt-3 max-w-2xl text-ink-2">This runs the real engine on the server: the same price book, service-area check, diary and rules a live install uses. The only difference is that replies show on this screen instead of going out by text.</p>
          <div className="mt-8"><Demo assistantLabel={assistantLabel} /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">From missed call to booked job</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="card p-5">
              <span className="font-mono text-sm font-medium text-copper">{s.n.padStart(2, "0")}</span>
              <h3 className="mt-2 font-display text-lg font-bold leading-snug">{s.t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <p className="eyebrow">Guardrails</p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Fast, but it won&apos;t do anything silly</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GUARDS.map((g) => (
            <li key={g.t} className="card p-5">
              <h3 className="font-display text-lg font-bold leading-snug">{g.t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{g.d}</p>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-ink-2">The texting rules, with sources, are on the <Link href="/setup#texting-rules" className="link">setup page</Link>.</p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="card grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="eyebrow">What&apos;s real here</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">Live parts, and the parts waiting for an account</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-2">The engine, price book, map check, diary and rules all run for real in the demo. Texting needs a Twilio account and a registered number, and the AI assistant needs an Anthropic API key. Both are built and covered by tests with mocked responses, but they haven&apos;t been run against the real services yet, so they&apos;re marked unverified.</p>
          </div>
          <ul className="space-y-2.5 text-[15px]">
            <li className="flex gap-2.5"><span className="mt-0.5 rounded-full bg-sage-soft px-2 py-0.5 text-xs font-bold text-sage">Live</span>Engine, templates, STOP handling, quiet hours</li>
            <li className="flex gap-2.5"><span className="mt-0.5 rounded-full bg-sage-soft px-2 py-0.5 text-xs font-bold text-sage">Live</span>US Census geocoder (free, no key)</li>
            <li className="flex gap-2.5"><span className="mt-0.5 rounded-full bg-ochre-soft px-2 py-0.5 text-xs font-bold text-ochre">Unverified</span>Twilio texts and missed-call forwarding</li>
            <li className="flex gap-2.5"><span className="mt-0.5 rounded-full bg-ochre-soft px-2 py-0.5 text-xs font-bold text-ochre">Unverified</span>Claude as the assistant (off: no key)</li>
            <li className="flex gap-2.5"><span className="mt-0.5 rounded-full bg-ochre-soft px-2 py-0.5 text-xs font-bold text-ochre">Unverified</span>Upstash Redis storage</li>
            <li className="pt-1"><a href={REPO} className="link">Read the code and the README</a></li>
          </ul>
        </div>
      </section>
    </>
  )
}
