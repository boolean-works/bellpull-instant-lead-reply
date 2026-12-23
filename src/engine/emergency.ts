/**
 * Runs before any AI. A match always hands the conversation to the on-call
 * person. The rules err on the side of handing off: a false alarm costs a
 * phone call, a missed gas leak costs far more.
 */
export type EmergencyKind = "gas" | "carbon-monoxide" | "flooding" | "sewage" | "no-cooling-at-risk"

export const EMERGENCY_RULES: { kind: EmergencyKind; label: string; patterns: RegExp[] }[] = [
  { kind: "gas", label: "Possible gas leak", patterns: [/\bsmell(s|ing)? (of )?gas\b/, /\bgas (smell|leak|leaking|odou?r)\b/, /\brotten eggs?\b/, /\bhiss(ing)?\b.*\bgas\b/, /\bgas\b.*\bhiss(ing)?\b/, /\bleaking gas\b/] },
  { kind: "carbon-monoxide", label: "Carbon monoxide alarm", patterns: [/\bcarbon monoxide\b/, /\bco (alarm|detector)\b/, /\bco2? alarm\b/] },
  { kind: "flooding", label: "Flooding or burst pipe", patterns: [/\bflood(ing|ed)?\b/, /\bwater everywhere\b/, /\bburst\b/, /\bpipe (burst|broke|exploded)\b/, /\bwater (is )?(pouring|gushing|spraying)\b/, /\bceiling (is )?(leaking|dripping|caving)\b/, /\bcan'?t (turn|shut) (off )?the water\b/] },
  { kind: "sewage", label: "Sewage backing up", patterns: [/\bsewage\b/, /\bsewer (is )?back(ing|ed)? up\b/, /\bsewer backup\b/] },
]

const HEAT_RISK = /\b(elderly|senior|grandma|grandmother|grandpa|grandfather|baby|infant|newborn|toddler|pregnant|oxygen|medical|disabled|heart condition|dialysis)\b/
const NO_COOLING = /\b(ac|a\/c|air( conditioning| conditioner)?|cooling)\b.*\b(not|no|isn'?t|stopped|broke|out|dead|won'?t)\b|\b(no|not) (cold air|cooling|ac|a\/c)\b|\bhouse is (over )?(9\d|1\d\d)\b/

export interface EmergencyResult { kind: EmergencyKind; label: string; matched: string }

export function checkEmergency(text: string): EmergencyResult | null {
  const t = text.toLowerCase().replace(/[’']/g, "'")
  for (const r of EMERGENCY_RULES) {
    for (const p of r.patterns) {
      const m = t.match(p)
      if (m) return { kind: r.kind, label: r.label, matched: m[0] }
    }
  }
  // In Phoenix heat, no cooling with a vulnerable person in the house is treated as an emergency.
  const risk = t.match(HEAT_RISK)
  if (risk && NO_COOLING.test(t)) return { kind: "no-cooling-at-risk", label: "No cooling with someone at risk", matched: risk[0] }
  return null
}
