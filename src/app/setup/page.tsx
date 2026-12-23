import type { Metadata } from "next"
import { BUSINESS, TECHS } from "@/engine/business"
import { STOP_WORDS } from "@/engine/compliance"
import { ZIP_CENTROIDS } from "@/engine/data/zip-centroids"
import { EMERGENCY_RULES } from "@/engine/emergency"
import { pointInPolygon, SERVICE_AREA, type LngLat } from "@/engine/geo"
import { NOT_OFFERED, PRICE_BOOK, rangeLabel } from "@/engine/pricebook"
import { segments, TEMPLATES } from "@/engine/templates"
import { hour12 } from "@/engine/time"

export const metadata: Metadata = {
  title: "Setup and rules",
  description: "The approved reply templates, price book, service-area map, hours, emergency rules and US texting rules Bellpull follows, with sources.",
}

const CHECKED = "24 December 2026"
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const days = (d: number[]) => (d.length === 5 && d[0] === 1 && d[4] === 5 ? "Mon-Fri" : d.length === 5 && d[0] === 2 ? "Tue-Sat" : d.map((x) => DAYS[x]).join(", "))

const SECTIONS = [
  ["templates", "Approved replies"], ["price-book", "Price book"], ["service-area", "Service area"], ["hours", "Hours and techs"],
  ["emergencies", "Emergency rules"], ["texting-rules", "Texting rules"], ["connect", "Connect a real number"],
] as const

function AreaMap() {
  const view = { w: -112.42, e: -111.7, s: 33.24, n: 33.76 }
  const k = Math.cos((33.5 * Math.PI) / 180)
  const W = 640
  const H = Math.round((W * (view.n - view.s)) / ((view.e - view.w) * k))
  const xy = ([lng, lat]: LngLat) => [((lng - view.w) / (view.e - view.w)) * W, ((view.n - lat) / (view.n - view.s)) * H] as const
  const zips = Object.entries(ZIP_CENTROIDS).filter(([, [lng, lat]]) => lng > view.w && lng < view.e && lat > view.s && lat < view.n)
  const inside = zips.filter(([, p]) => pointInPolygon(p))
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-2xl border border-dune bg-[#f1e7d8]" role="img" aria-label={`Service area map. ${inside.length} of the ${zips.length} ZIP codes shown have their centre inside the area.`}>
        <polygon points={SERVICE_AREA.map((p) => xy(p).join(",")).join(" ")} fill="#9e4421" fillOpacity="0.14" stroke="#9e4421" strokeWidth="2.5" strokeLinejoin="round" />
        {zips.map(([z, p]) => { const [x, y] = xy(p); const on = pointInPolygon(p); return <circle key={z} cx={x} cy={y} r={on ? 4.5 : 3.5} fill={on ? "#3f6b4f" : "#5a4636"} fillOpacity={on ? 1 : 0.45}><title>{`${z}: ${on ? "inside" : "outside"}`}</title></circle> })}
        <text x={xy([-112.074, 33.448])[0] + 8} y={xy([-112.074, 33.448])[1] + 4} fontSize="13" fontWeight="700" fill="#2b1d14">Downtown Phoenix</text>
        <text x={xy([-111.94, 33.425])[0] + 8} y={xy([-111.94, 33.425])[1] + 4} fontSize="13" fontWeight="700" fill="#2b1d14">Tempe</text>
        <text x={xy([-111.926, 33.494])[0] + 8} y={xy([-111.926, 33.494])[1] + 4} fontSize="13" fontWeight="700" fill="#2b1d14">Scottsdale</text>
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <span><span className="mr-1.5 inline-block h-3 w-3 rounded-full bg-sage align-middle" />ZIP centre inside ({inside.length})</span>
        <span><span className="mr-1.5 inline-block h-3 w-3 rounded-full bg-ink-2/50 align-middle" />Outside ({zips.length - inside.length})</span>
        <span>ZIP centres: US Census Bureau 2024 Gazetteer (ZCTA). Area outline drawn for the sample business.</span>
      </figcaption>
    </figure>
  )
}

const ENV: [string, string, string][] = [
  ["ANTHROPIC_API_KEY", "Turns on Claude as the assistant. It calls the same tools and only picks an approved reply.", "Unverified"],
  ["BELLPULL_MODEL", "Claude model. Default claude-opus-5-5, with server-side fallback.", "Optional"],
  ["TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER", "Turns on real texting and missed-call text-back.", "Unverified"],
  ["BELLPULL_PUBLIC_URL", "The public URL Twilio calls, used to check Twilio's signature behind a proxy.", "With Twilio"],
  ["BELLPULL_FORWARD_TO", "The office line the Twilio number rings first, for 20 seconds.", "With Twilio"],
  ["BELLPULL_ONCALL_NUMBER", "Gets a text for every emergency and booking-change request.", "With Twilio"],
  ["BELLPULL_FORM_SMS=1", "Lets the real web form trigger texts. Off by default (public forms can be abused).", "Optional"],
  ["CRON_SECRET", "Protects /api/cron/follow-ups, which sends follow-ups and quiet-hours queue.", "With Twilio"],
  ["UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN", "Keeps conversations across server restarts. Without it, memory per instance.", "Unverified"],
  ["BELLPULL_GEOCODER=off", "Skip the Census geocoder and use ZIP centres only.", "Optional"],
]

export default function SetupPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="eyebrow">Dry Wash Plumbing &amp; Air · sample setup</p>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Setup and rules</h1>
      <p className="mt-3 max-w-3xl text-ink-2">Everything Bellpull is allowed to say and do. The owner approves the reply templates and the price book; the engine only fills them with facts from the price book, the map and the diary.</p>
      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="flex min-h-11 items-center rounded-full border border-ink/15 bg-paper px-4 text-sm font-semibold text-ink hover:border-copper hover:text-copper">{label}</a>)}
      </nav>

      <section id="templates" className="mt-14 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Approved replies</h2>
        <p className="mt-2 max-w-3xl text-ink-2">{TEMPLATES.length} templates, all approved by the owner on 24 Dec 2026 (sample). Words in braces are filled from tool results. Plain hyphens and straight quotes keep texts in GSM-7, where one segment holds 160 characters instead of 70.</p>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {TEMPLATES.map((t) => { const s = segments(t.text); return (
            <li key={t.id} className="card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">{t.purpose}</h3>
                <code className="font-mono text-xs text-ink-2">{t.id}</code>
              </div>
              <p className="mt-2 whitespace-pre-line rounded-xl bg-sand p-3 text-[15px] leading-relaxed">{t.text}</p>
              <p className="mt-2 font-mono text-xs text-ink-2">{s.encoding} · {s.units} chars before filling · approved by {t.approvedBy}, {t.approvedAt}</p>
            </li>
          ) })}
        </ul>
      </section>

      <section id="price-book" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Price book</h2>
        <p className="mt-2 max-w-3xl text-ink-2">Usual ranges the owner is happy to quote by text. The customer is always told the tech confirms the price on site before starting. Sample figures, not a price survey.</p>
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead><tr className="border-b-2 border-ink/15 font-mono text-xs uppercase tracking-wider text-ink-2"><th className="px-4 py-3">Job</th><th className="px-4 py-3">Usual range</th><th className="px-4 py-3">Urgency</th><th className="px-4 py-3 max-md:hidden">Words that match it</th></tr></thead>
            <tbody>
              {PRICE_BOOK.map((j) => (
                <tr key={j.id} className="border-b border-dune align-top">
                  <td className="px-4 py-3 font-semibold">{j.label}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-sm">{rangeLabel(j)}</td>
                  <td className="px-4 py-3">{j.urgency}</td>
                  <td className="px-4 py-3 text-sm text-ink-2 max-md:hidden">{j.keywords.slice(0, 6).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink-2"><strong className="text-ink">Not offered</strong> (politely declined): {NOT_OFFERED.join(", ")}.</p>
      </section>

      <section id="service-area" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Service area</h2>
        <p className="mt-2 max-w-3xl text-ink-2">A full street address goes to the free US Census Bureau geocoder, and the point it returns is tested against this outline. If the geocoder doesn&apos;t answer within 3.5 seconds, or the customer only gives a ZIP, the ZIP&apos;s centre point is used instead, and the lead shows which method decided.</p>
        <div className="mt-6 max-w-3xl"><AreaMap /></div>
      </section>

      <section id="hours" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Hours and techs</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-semibold">Office</h3>
            <ul className="mt-2 space-y-1 text-[15px]">{BUSINESS.hours.map((h, i) => <li key={i}>{days(h.days)}: {hour12(h.open)} to {hour12(h.close)}</li>)}</ul>
            <p className="mt-3 text-sm text-ink-2">Arizona time (no daylight saving). Office {BUSINESS.officeNumber}, on-call {BUSINESS.onCallNumber}. Urgent jobs can be booked from one hour out, standard jobs from two hours out, in 2-hour windows from 8am.</p>
          </div>
          <div className="card p-5">
            <h3 className="font-semibold">Techs</h3>
            <ul className="mt-2 space-y-1.5 text-[15px]">{TECHS.map((t) => <li key={t.id}><strong>{t.name}</strong>: {t.skills.map((s) => (s === "hvac" ? "AC and heating" : "plumbing")).join(" and ")}, {days(t.days)} {hour12(t.start)}-{hour12(t.end)}</li>)}</ul>
            <p className="mt-3 text-sm text-ink-2">The sample diary is pre-filled so about half the windows are already taken, the way a real week looks.</p>
          </div>
        </div>
      </section>

      <section id="emergencies" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Emergency rules</h2>
        <p className="mt-2 max-w-3xl text-ink-2">Plain pattern rules, checked on every message before any assistant sees it. They lean towards handing off: a false alarm costs one phone call. A match sends one of the emergency texts from the approved replies above and alerts the on-call tech.</p>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {EMERGENCY_RULES.map((r) => <li key={r.kind} className="card p-4"><h3 className="font-semibold">{r.label}</h3><p className="mt-1 text-sm text-ink-2">{r.patterns.length} patterns, e.g. <code className="font-mono text-xs">{r.patterns[0].source.replace(/\\b/g, "")}</code></p></li>)}
          <li className="card p-4"><h3 className="font-semibold">No cooling with someone at risk</h3><p className="mt-1 text-sm text-ink-2">AC not working <em>and</em> an elderly person, baby, pregnancy, oxygen or a medical condition is mentioned. Phoenix summers make this an emergency.</p></li>
        </ul>
      </section>

      <section id="texting-rules" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Texting rules</h2>
        <p className="mt-2 max-w-3xl text-ink-2">What US rules say and what Bellpull does about each. Checked against the sources below on {CHECKED}. This is how the product is built, not legal advice; state laws can add their own rules.</p>
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead><tr className="border-b-2 border-ink/15 font-mono text-xs uppercase tracking-wider text-ink-2"><th className="px-4 py-3">Rule</th><th className="px-4 py-3">What Bellpull does</th></tr></thead>
            <tbody className="align-top">
              <tr className="border-b border-dune"><td className="px-4 py-3">Replying &ldquo;stop,&rdquo; &ldquo;quit,&rdquo; &ldquo;end,&rdquo; &ldquo;revoke,&rdquo; &ldquo;opt out,&rdquo; &ldquo;cancel&rdquo; or &ldquo;unsubscribe&rdquo; revokes consent, and revocation by any reasonable means must be honoured within a reasonable time, no more than ten business days. <Cite n={1} /></td><td className="px-4 py-3">Opts out at once on {STOP_WORDS.map((w) => w.toUpperCase()).join(", ")} (a short message containing one). A longer message containing one pauses all automation for a person to read. START opts back in.</td></tr>
              <tr className="border-b border-dune"><td className="px-4 py-3">One text confirming the opt-out is allowed if it only confirms, and is sent within five minutes. <Cite n={1} /></td><td className="px-4 py-3">One confirmation, sent straight away, no marketing in it.</td></tr>
              <tr className="border-b border-dune"><td className="px-4 py-3">No telephone solicitation before 8am or after 9pm, local time where the person is. <Cite n={1} /></td><td className="px-4 py-3">Follow-ups and anything not answering the customer wait for 8am-9pm in the customer&apos;s time zone, worked out from their area code. An answer to a message they sent in the last {BUSINESS.conversationWindowMinutes} minutes goes straight away.</td></tr>
              <tr className="border-b border-dune"><td className="px-4 py-3">The opt-out word and reasonable-means rules took effect on April 11, 2025. <Cite n={2} /></td><td className="px-4 py-3">Built in from the start.</td></tr>
              <tr className="border-b border-dune"><td className="px-4 py-3">Business texting from a US 10-digit number needs A2P 10DLC brand and campaign registration, done through Twilio with The Campaign Registry. Twilio lists the fees on its pages. <Cite n={3} /> <Cite n={4} /></td><td className="px-4 py-3">Not done for the sample: there&apos;s no real number. The setup steps below include it.</td></tr>
              <tr><td className="px-4 py-3">Texting someone needs a reason to.</td><td className="px-4 py-3">Only people who called, texted, or ticked the form&apos;s consent box get a text. Each lead records why it was allowed.</td></tr>
            </tbody>
          </table>
        </div>
        <ol className="mt-4 space-y-1.5 text-sm text-ink-2">
          <li id="src-1">[1] 47 CFR 64.1200(a)(10), (a)(12) and (c)(1), Legal Information Institute copy: <a className="link" href="https://www.law.cornell.edu/cfr/text/47/64.1200">law.cornell.edu/cfr/text/47/64.1200</a>. Checked {CHECKED}.</li>
          <li id="src-2">[2] FCC, Strengthening the Ability of Consumers To Stop Robocalls, Federal Register document 2024-23605: <a className="link" href="https://www.federalregister.gov/d/2024-23605">federalregister.gov/d/2024-23605</a>. Checked {CHECKED}.</li>
          <li id="src-3">[3] Twilio, What is A2P 10DLC: <a className="link" href="https://www.twilio.com/docs/messaging/compliance/a2p-10dlc">twilio.com/docs/messaging/compliance/a2p-10dlc</a>. Checked {CHECKED}.</li>
          <li id="src-4">[4] Twilio, Gather business information for A2P 10DLC: <a className="link" href="https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/collect-business-info">twilio.com/docs/messaging/compliance/a2p-10dlc/collect-business-info</a>. Checked {CHECKED}.</li>
        </ol>
      </section>

      <section id="connect" className="mt-16 scroll-mt-4">
        <h2 className="font-display text-3xl font-bold tracking-tight">Connect a real number</h2>
        <p className="mt-2 max-w-3xl text-ink-2">The demo never texts anyone. A live install takes a Twilio account and a registered number. This path is built and covered by tests with mocked requests, but hasn&apos;t been run on a real Twilio account yet.</p>
        <ol className="mt-6 grid gap-3 md:grid-cols-2">
          {[
            ["Get a Twilio number", "A local number in the business's area. A trial account can only text numbers you've verified."],
            ["Register for A2P 10DLC", "Brand and campaign registration in the Twilio console. Required before US business texting at volume."],
            ["Point the webhooks here", "Messaging: POST /api/twilio/sms. Voice: POST /api/twilio/voice. Every request's X-Twilio-Signature is checked."],
            ["Route missed calls", "Either publish the Twilio number, or forward the main line to it when nobody answers. It rings the office for 20 seconds, then texts the caller."],
            ["Set the env vars and redeploy", "See the table below. /api/health shows which parts are on."],
            ["Schedule follow-ups", "Call /api/cron/follow-ups every 15 minutes with the CRON_SECRET."],
          ].map(([t, d], i) => <li key={t} className="card p-4"><p className="font-mono text-sm text-copper">{String(i + 1).padStart(2, "0")}</p><h3 className="mt-1 font-semibold">{t}</h3><p className="mt-1 text-sm text-ink-2">{d}</p></li>)}
        </ol>
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead><tr className="border-b-2 border-ink/15 font-mono text-xs uppercase tracking-wider text-ink-2"><th className="px-4 py-3">Env var</th><th className="px-4 py-3">What it does</th><th className="px-4 py-3">State</th></tr></thead>
            <tbody className="align-top">{ENV.map(([k, d, s]) => <tr key={k} className="border-b border-dune"><td className="px-4 py-3 font-mono text-sm break-all">{k}</td><td className="px-4 py-3">{d}</td><td className="px-4 py-3 whitespace-nowrap text-sm">{s}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function Cite({ n }: { n: number }) {
  return <a href={`#src-${n}`} className="link text-sm" aria-label={`Source ${n}`}>[{n}]</a>
}
