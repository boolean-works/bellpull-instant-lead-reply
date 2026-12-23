# Bellpull

**Missed-call text-back and instant lead reply for trade businesses.** When nobody can pick up, Bellpull texts the caller back in seconds. It works out the job from what they write, quotes the usual range from the owner's price book, checks the address is inside the service area, and books a real two-hour window with a tech who is free and does that trade. Gas leaks, carbon monoxide, flooding and sewage go straight to a person, never to an assistant.

- Live demo: https://bellpull-instant-lead-reply.vercel.app (sandbox: no real text is sent)
- Lead dashboard: https://bellpull-instant-lead-reply.vercel.app/dashboard
- Rules and setup: https://bellpull-instant-lead-reply.vercel.app/setup

![Bellpull cover](screenshots/cover.png)

## Who it's for, and the outcome

Plumbers, HVAC, electricians, locksmiths, garage doors: any business where the phone rings while everyone is on a job. A missed call usually goes to whoever answers next, and that's a lost job. Bellpull **recovers that money**: it answers every missed call, text and web-form lead right away, and turns it into a booked window or a clear hand-off to a person.

The sample business is **Dry Wash Plumbing & Air, Phoenix, Arizona**. It's fictional. All its numbers and the demo customers' numbers are in the reserved 555-01xx range.

**Measured:** 20 missed calls sent to the live demo on 23 Dec 2026 (UTC) got their reply back in a median of **0.33 s** (p90 0.60 s), timed from the request to the reply arriving, from a laptop on a home connection outside the US. The engine's own time on the server was a median of 0.5 ms. Real texts add carrier delivery time. `scripts/measure.ts` produced these figures and wrote them into `src/content/measured.ts`. That file is the only place the home page reads them from.

## What it does

- **Missed call:** text-back right away: "Sorry we missed your call! What's going on, and what's the address or ZIP?"
- **Text or web form:** first reply in the same breath, with the next question or a quote.
- **Job:** matches the customer's words to the price book ("AC blowing warm" means AC repair; the longest keyword match wins; plurals handled). It says "usually $99-$950, the tech confirms the price on site".
- **Address:** a street address goes to the free, keyless **US Census Bureau geocoder** and the point is tested against the service-area polygon (ray casting). A ZIP alone, or a geocoder that doesn't answer within 3.5 s, falls back to the ZIP's centre from the Census 2024 ZCTA gazetteer. The lead records which method decided.
- **Booking:** three 2-hour windows from techs with the right trade, at most two per day, at least 1 hour out for urgent jobs and 2 hours for standard ones. "None of those work" offers later windows. A second refusal hands the lead to a person. A booking is re-checked before it's confirmed, so two customers can't get the same slot.
- **Closes politely:** outside the area, or work the business doesn't do (pool, solar, roofing…).
- **Follow-up:** one nudge two hours after an unanswered question, then nothing.
- **Dashboard:** leads, booked, handed over, lost and why, and first-reply time. It's built from 12 scripted conversations run through the real engine on each page load, plus anything you did in the demo.
- **Trace:** every step (keyword check, emergency rules, each tool call with its input and output and timing, the send decision) is logged on the thread.

## Guardrails

| Rule | How |
|---|---|
| Emergencies go to a person | Plain pattern rules (gas, CO, flooding or burst pipe, sewage, and no cooling with an elderly person, baby, pregnancy or medical condition mentioned) run **before** any assistant. A match sends a safety text, alerts the on-call number and marks the lead as with a person. They lean towards handing off. |
| STOP means stop | STOP, STOPALL, QUIT, END, REVOKE, OPT OUT, CANCEL and UNSUBSCRIBE in a short message opt the number out at once, with one confirmation. After that the number gets no automatic text until START. A longer message containing one of those words pauses automation for a person to read. |
| Only approved words go out | Every text is one of 21 owner-approved templates (`src/engine/templates.ts`, each with approver and date), filled only with values from tool results. The AI never writes customer-facing text. It can only pick a template, and its pick is checked against its own tool results. |
| No texts at night | Follow-ups and anything that isn't an answer wait until 8am-9pm in the **customer's** time zone, taken from their area code. An answer to a message they sent in the last 10 minutes goes straight away. |
| Texting needs a reason | Only people who called, texted, or ticked the form's consent box get a text. A form without the tick is saved for a person to call. Each lead records why texting was allowed. |
| Cheap, readable texts | Templates use plain hyphens and straight quotes so they stay in GSM-7 (160 characters a segment instead of 70). Each message shows its encoding and segment count. |
| The demo can't text anyone | `/api/demo/event` accepts only reserved (xxx) 555-01xx numbers, stores nothing (the browser holds the thread), and is rate-limited per IP. |

### US texting rules (checked 24 December 2026)

- Opt-out words "stop," "quit," "end," "revoke," "opt out," "cancel," "unsubscribe", revocation by any reasonable means, honoured within a reasonable time of no more than ten business days. One confirmation text within five minutes is allowed. 47 CFR 64.1200(a)(10)-(12), [LII copy](https://www.law.cornell.edu/cfr/text/47/64.1200).
- No telephone solicitation before 8am or after 9pm at the called party's location: 47 CFR 64.1200(c)(1), same source.
- The opt-out word and reasonable-means rules took effect April 11, 2025: [Federal Register 2024-23605](https://www.federalregister.gov/d/2024-23605).
- Business texting from US 10-digit numbers needs A2P 10DLC brand and campaign registration: [Twilio A2P 10DLC](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc), [business information](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/collect-business-info). Twilio lists the fees on those pages.

This is how the product is built, not legal advice. State laws can add rules.

## Adapters

Everything outside the engine sits behind an adapter that turns on only when its env vars are set. The live demo runs with no keys.

| Adapter | Env vars | State |
|---|---|---|
| US Census geocoder | none (set `BELLPULL_GEOCODER=off` to skip) | **Live**, used by the demo |
| Claude as the assistant (`src/engine/claude.ts`) | `ANTHROPIC_API_KEY`, `BELLPULL_MODEL` (default `claude-opus-5-5`) | **Unverified**: no key. Covered by tests with a scripted client |
| Twilio SMS and missed-call forwarding (`src/lib/twilio.ts`, `src/app/api/twilio/*`) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `BELLPULL_PUBLIC_URL`, `BELLPULL_FORWARD_TO`, `BELLPULL_ONCALL_NUMBER` | **Unverified**: no Twilio account. Signature check tested against Twilio's own library |
| Real web form texting (`/api/lead-form`) | Twilio vars plus `BELLPULL_FORM_SMS=1` | **Unverified**, off by default (public forms that text any number can be abused) |
| Follow-up and quiet-hours sender (`/api/cron/follow-ups`) | `CRON_SECRET` plus Twilio vars | **Unverified** |
| Upstash Redis storage (`src/lib/store.ts`) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | **Unverified**: no account. Without it, memory per server instance |

**Claude path.** It is a tool loop over the same four tools as the rules (`lookup_price`, `check_service_area`, `find_slots`, `book_slot`) plus a final `send_reply` tool whose input is an enum of approved templates. Requests use `tool_choice: any`, `output_config.effort: "low"` and server-side fallback (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). If Claude errors, declines, runs past 6 steps, or picks a reply its tool results don't support, the engine logs it and the rule-based assistant answers instead. `/api/health` shows which assistant is running.

**Twilio path.** Voice webhook rings `BELLPULL_FORWARD_TO` for 20 s, then `call-status` texts the caller back on no-answer or busy. The SMS webhook replies with TwiML, so replies are always answers to the customer's own message. Every webhook checks `X-Twilio-Signature` (HMAC-SHA1 over URL and sorted params) and is rate-limited. Emergencies and booking changes text `BELLPULL_ONCALL_NUMBER`.

## Run it

```bash
pnpm install
pnpm dev                      # http://localhost:3000
pnpm build && pnpm start      # production
```

Requires Node 22+ and pnpm 12. No env vars are needed for the demo. To try the real paths, copy the vars above into `.env.local` (never commit it).

## Testing

```bash
pnpm test:unit                # 28 tests: area check, keywords, quiet hours, segments, slots, emergencies,
                              # engine scenarios, Claude adapter (scripted), Twilio signatures, demo route
pnpm test:e2e                 # Playwright against a local production server
BASE_URL=https://bellpull-instant-lead-reply.vercel.app pnpm test:e2e   # same tests, live
BASE_URL=https://bellpull-instant-lead-reply.vercel.app WRITE=1 pnpm measure   # re-measure reply time
pnpm shots                    # screenshots and cover images (needs a running server)
```

Results on 24 Dec 2026: unit **28/28**. Playwright local **25/25** (desktop 9, mobile 16) and live **25/25**. The mobile tests check no sideways scroll and 44px tap targets at 360 and 390px.

Lighthouse (mobile, live site):

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| / | 100 | 100 | 100 | 100 |
| /dashboard | 100 | 100 | 100 | 100 |
| /setup | 100 | 100 | 100 | 100 |

## Limits

- No real texts have been sent: Twilio and Claude are built and tested with mocks, not against live accounts.
- Memory storage is per server instance. Use Upstash (or any Redis) for a real install.
- The emergency rules are English regexes with no negation handling: "no gas smell" still hands off (on purpose).
- Area codes are mapped to time zones from a table. A number ported from another state gets the zone of its area code.
- The price book, techs, hours and service-area outline are sample data for the fictional business. The pre-filled diary is generated (about half of windows taken).
- Rate limiting is in memory per instance.

## Stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript strict, Tailwind CSS v4, **PrimeReact 10.9.9 (MIT) in unstyled mode** with Bellpull's own pass-through classes, Zod, `@anthropic-ai/sdk`. Fonts: Bricolage Grotesque, Atkinson Hyperlegible Next, Red Hat Mono. Tests: Node's test runner via tsx, Playwright.

PrimeReact 11 was checked first. It requires a licence key from a PrimeUI account, so the MIT-licensed 10.x line is used instead. PrimeReact's TabView scrolls the page to itself when it mounts, so the demo uses a SelectButton to switch panels.

ZIP centres: US Census Bureau 2024 Gazetteer Files (ZCTA), public domain.

## Project layout

```
src/engine/        business, price book, geo + ZIP centroids, availability, templates, compliance,
                   emergency rules, tools, rule-based assistant, Claude adapter, engine, seed, stats
src/lib/           Twilio adapter + webhook flow, store, rate limit, formatting
src/app/           / (demo), /dashboard, /setup, api/demo/event, api/health, api/twilio/*, api/lead-form, api/cron/follow-ups
src/components/    PrimeReact provider (pass-through), phone transcript, trace, lead card, demo
tests/             Playwright (desktop + mobile)
scripts/           measure.ts, shots.ts, cover.html
```

---

Bellpull is a Boolean Works product · [booleanworks.com](https://booleanworks.com). Business details shown are sample content. Dry Wash Plumbing & Air is fictional.
