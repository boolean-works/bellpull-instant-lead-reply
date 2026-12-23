/**
 * The fictional sample business. Phone numbers use the reserved 555-01xx range,
 * so nothing here can reach a real person.
 */
export const BUSINESS = {
  name: "Dry Wash Plumbing & Air",
  short: "Dry Wash",
  city: "Phoenix, Arizona",
  timeZone: "America/Phoenix", // MST all year, no daylight saving
  utcOffsetMinutes: -7 * 60,
  officeNumber: "(602) 555-0142",
  onCallNumber: "(602) 555-0199",
  smsNumber: "(602) 555-0167",
  currency: "USD",
  hours: [
    { days: [1, 2, 3, 4, 5], open: 7, close: 18 },
    { days: [6], open: 8, close: 14 },
  ] as { days: number[]; open: number; close: number }[],
  /** No follow-up texts between these local hours of the recipient. */
  quietHours: { start: 21, end: 8 },
  /** Replies within this many minutes of the customer's own message count as conversation, not a new text. */
  conversationWindowMinutes: 10,
} as const

export interface Tech { id: string; name: string; skills: ("plumbing" | "hvac")[]; days: number[]; start: number; end: number }

export const TECHS: Tech[] = [
  { id: "marco", name: "Marco", skills: ["plumbing"], days: [1, 2, 3, 4, 5], start: 7, end: 17 },
  { id: "dana", name: "Dana", skills: ["plumbing", "hvac"], days: [2, 3, 4, 5, 6], start: 8, end: 18 },
  { id: "eli", name: "Eli", skills: ["hvac"], days: [1, 2, 3, 4, 5], start: 8, end: 18 },
]
